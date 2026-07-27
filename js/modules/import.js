// ============================================
// import.js - Importação de Excel/CSV para o Firestore
// ============================================

import { lerArquivoExcel } from "./excel.js";
import { paraDataISO } from "../utils/format.js";
import { inserirEmLote, excluirRegistro } from "../firebase/firestore.js";
import { toast, confirmar, loading } from "../services/ui.js";

/**
 * Converte as linhas cruas do Excel para o formato do registro da coleção.
 * camposMap define como mapear as colunas da planilha (ex.: { "Data": "data", "Produto": "produto", "Valor": "valor" })
 */
function normalizarNomeColuna(nome) {
  return String(nome)
    .trim()
    .toLowerCase()
    .replace(/\s*\/\s*/g, "/") // "Produto / Serviço" -> "produto/serviço"
    .replace(/\s+/g, " ");
}

function encontrarColuna(linha, colunaOrigem) {
  if (linha[colunaOrigem] !== undefined) return linha[colunaOrigem];

  const alvo = normalizarNomeColuna(colunaOrigem);
  for (const chave of Object.keys(linha)) {
    if (normalizarNomeColuna(chave) === alvo) return linha[chave];
  }

  // fallback extra: aceita "Produto/Serviço" <-> "Serviço" isoladamente
  if (alvo === "produto/serviço") {
    for (const chave of Object.keys(linha)) {
      if (normalizarNomeColuna(chave) === "serviço" || normalizarNomeColuna(chave) === "produto") return linha[chave];
    }
  }
  if (alvo === "serviço") {
    for (const chave of Object.keys(linha)) {
      if (normalizarNomeColuna(chave) === "produto/serviço") return linha[chave];
    }
  }

  return undefined;
}

function mapearLinhas(linhas, camposMap) {
  return linhas
    .map((linha) => {
      const registro = {};
      for (const [colunaOrigem, campoDestino] of Object.entries(camposMap)) {
        let valor = encontrarColuna(linha, colunaOrigem);
        if (campoDestino === "data") valor = paraDataISO(valor);
        if (campoDestino === "valor") valor = Number(String(valor).replace(",", ".")) || 0;
        registro[campoDestino] = valor ?? "";
      }
      return registro;
    })
    .filter((r) => r.data && r.valor >= 0);
}

/**
 * Verifica se um registro importado já existe na lista atual (mesma data + mesmo valor + mesma descrição).
 */
function encontrarDuplicados(novosRegistros, existentes, campoDescricao) {
  return novosRegistros.filter((novo) =>
    existentes.some(
      (ex) =>
        ex.data === novo.data &&
        Number(ex.valor) === Number(novo.valor) &&
        (ex[campoDescricao] || "").trim().toLowerCase() === (novo[campoDescricao] || "").trim().toLowerCase()
    )
  );
}

/**
 * Fluxo completo de importação: lê arquivo, mapeia colunas, checa duplicados
 * (perguntando se deseja substituir ou adicionar), e grava no Firestore em lote.
 *
 * @param {File} arquivo
 * @param {string} nomeColecao - "fazendaBoaVista" | "lacerda"
 * @param {object} camposMap - mapeamento coluna da planilha -> campo do Firestore
 * @param {array} registrosExistentes - registros já carregados na tela (para checar duplicados)
 * @param {string} uid - uid do usuário logado
 * @param {string} campoDescricao - "produto" ou "descricao"
 */
export async function importarArquivo(arquivo, nomeColecao, camposMap, registrosExistentes, uid, campoDescricao) {
  try {
    loading(true);
    const linhasCruas = await lerArquivoExcel(arquivo);
    const registros = mapearLinhas(linhasCruas, camposMap);
    loading(false);

    if (registros.length === 0) {
      toast("Nenhum registro válido encontrado no arquivo.", "warning");
      return;
    }

    const duplicados = encontrarDuplicados(registros, registrosExistentes, campoDescricao);
    let registrosParaInserir = registros;

    if (duplicados.length > 0) {
      const substituir = await confirmar({
        titulo: "Registros duplicados encontrados",
        mensagem: `${duplicados.length} registro(s) parecem já existir. Deseja SUBSTITUIR os existentes? Clique em "Cancelar" para apenas ADICIONAR todos como novos.`,
        textoConfirmar: "Substituir",
        textoCancelar: "Adicionar novos",
        perigo: false,
      });

      if (substituir) {
        loading(true);
        for (const dup of duplicados) {
          const existente = registrosExistentes.find(
            (ex) =>
              ex.data === dup.data &&
              Number(ex.valor) === Number(dup.valor) &&
              (ex[campoDescricao] || "").trim().toLowerCase() === (dup[campoDescricao] || "").trim().toLowerCase()
          );
          if (existente) await excluirRegistro(nomeColecao, existente.id);
        }
      }
    }

    loading(true);
    await inserirEmLote(nomeColecao, registrosParaInserir, uid);
    loading(false);
    toast(`${registrosParaInserir.length} registro(s) importado(s) com sucesso!`, "success");
  } catch (erro) {
    loading(false);
    console.error("Erro ao importar arquivo:", erro);
    toast("Erro ao importar o arquivo. Verifique o formato da planilha.", "error");
  }
}
