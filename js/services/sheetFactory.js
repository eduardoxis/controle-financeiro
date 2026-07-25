// ============================================
// sheetFactory.js - Motor genérico do "mini Excel"
// Reaproveitado por fazenda.js e lacerda.js (evita duplicação de código)
// ============================================

import { escutarColecao, adicionarRegistro, atualizarRegistro, excluirRegistro } from "../firebase/firestore.js";
import { calcularTotal, filtrarRegistros, ordenarRegistros, paginar, totalPaginas } from "./calculations.js";
import { formatarMoeda, formatarData, hojeISO, parseValorMoeda } from "../utils/format.js";
import { validarRegistro } from "../utils/validation.js";
import { toast, confirmar, abrirModal, fecharModal, loading } from "./ui.js";
import { importarArquivo } from "../modules/import.js";
import { exportarRegistrosExcel, exportarRegistrosCSV } from "../modules/export.js";

/**
 * Cria um controlador completo de planilha (mini Excel).
 *
 * @param {object} config
 * @param {string} config.colecao - nome da coleção no Firestore
 * @param {string} config.campoDescricao - "produto" (Fazenda) ou "descricao" (Lacerda)
 * @param {string} config.rotuloDescricao - rótulo exibido na coluna ("Produto / Serviço" ou "Descrição")
 * @param {string} config.containerId - id do elemento onde a planilha será renderizada
 * @param {object} config.usuario - { uid, perfil } usuário logado
 * @param {number} [config.itensPorPagina]
 */
export function criarPlanilha(config) {
  const {
    colecao,
    campoDescricao,
    rotuloDescricao,
    containerId,
    usuario,
    itensPorPagina = 10,
  } = config;

  const estado = {
    registros: [],
    filtros: { texto: "", data: "", valor: "" },
    ordenacao: { campo: "data", direcao: "desc" },
    paginaAtual: 1,
    carregando: true,
  };

  const container = document.getElementById(containerId);
  let unsubscribe = null;

  function iniciar() {
    renderizarEsqueleto();
    unsubscribe = escutarColecao(colecao, (registros) => {
      estado.registros = registros;
      estado.carregando = false;
      renderizarTabela();
    });
  }

  function destruir() {
    if (unsubscribe) unsubscribe();
  }

  function getRegistrosProcessados() {
    let lista = filtrarRegistros(estado.registros, estado.filtros);
    lista = ordenarRegistros(lista, estado.ordenacao.campo, estado.ordenacao.direcao);
    return lista;
  }

  function renderizarEsqueleto() {
    container.innerHTML = `
      <div class="toolbar-card">
        <div class="toolbar-row">
          <div class="field search-field" style="margin-bottom:0;">
            <label>Pesquisar</label>
            <input type="text" class="input" id="${containerId}-busca-texto" placeholder="Buscar por ${rotuloDescricao.toLowerCase()}..." />
          </div>
          <div class="field date-field" style="margin-bottom:0;">
            <label>Data</label>
            <input type="date" class="input" id="${containerId}-busca-data" />
          </div>
          <div class="field date-field" style="margin-bottom:0;">
            <label>Valor</label>
            <input type="number" step="0.01" class="input" id="${containerId}-busca-valor" placeholder="R$ 0,00" />
          </div>
          <button class="btn btn-secondary" id="${containerId}-limpar-filtros">Limpar</button>
        </div>
      </div>

      <div class="table-card">
        <div class="table-card-header">
          <h3>Registros</h3>
          <div class="flex gap-8">
            <input type="file" id="${containerId}-input-import" accept=".xlsx,.xls,.csv" class="hidden" />
            <button class="btn btn-secondary btn-sm" id="${containerId}-btn-import">📥 Importar Excel</button>
            <button class="btn btn-secondary btn-sm" id="${containerId}-btn-export-xlsx">📤 Exportar Excel</button>
            <button class="btn btn-secondary btn-sm" id="${containerId}-btn-export-csv">📄 Exportar CSV</button>
            <button class="btn btn-primary btn-sm" id="${containerId}-btn-add">+ Adicionar</button>
          </div>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th data-sort="data">Data <span class="sort-icon">⇅</span></th>
                <th>${rotuloDescricao}</th>
                <th class="col-valor" data-sort="valor">Valor <span class="sort-icon">⇅</span></th>
                <th class="col-acoes">Ações</th>
              </tr>
            </thead>
            <tbody id="${containerId}-tbody">
              <tr><td colspan="4"><div class="skeleton" style="height:40px;"></div></td></tr>
            </tbody>
            <tfoot>
              <tr>
                <td colspan="2">TOTAL GERAL</td>
                <td class="col-valor total-value" id="${containerId}-total">R$ 0,00</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div class="table-footer-bar">
          <span class="text-muted" id="${containerId}-contagem">0 registros</span>
          <div class="pagination" id="${containerId}-paginacao"></div>
        </div>
      </div>
    `;

    ligarEventosEsqueleto();
  }

  function ligarEventosEsqueleto() {
    const $ = (id) => document.getElementById(id);

    $(`${containerId}-busca-texto`).addEventListener("input", (e) => {
      estado.filtros.texto = e.target.value;
      estado.paginaAtual = 1;
      renderizarTabela();
    });
    $(`${containerId}-busca-data`).addEventListener("change", (e) => {
      estado.filtros.data = e.target.value;
      estado.paginaAtual = 1;
      renderizarTabela();
    });
    $(`${containerId}-busca-valor`).addEventListener("input", (e) => {
      estado.filtros.valor = e.target.value;
      estado.paginaAtual = 1;
      renderizarTabela();
    });
    $(`${containerId}-limpar-filtros`).addEventListener("click", () => {
      estado.filtros = { texto: "", data: "", valor: "" };
      $(`${containerId}-busca-texto`).value = "";
      $(`${containerId}-busca-data`).value = "";
      $(`${containerId}-busca-valor`).value = "";
      renderizarTabela();
    });

    container.querySelectorAll("th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const campo = th.dataset.sort;
        if (estado.ordenacao.campo === campo) {
          estado.ordenacao.direcao = estado.ordenacao.direcao === "asc" ? "desc" : "asc";
        } else {
          estado.ordenacao = { campo, direcao: "asc" };
        }
        renderizarTabela();
      });
    });

    $(`${containerId}-btn-add`).addEventListener("click", () => abrirModalRegistro());

    $(`${containerId}-btn-import`).addEventListener("click", () => $(`${containerId}-input-import`).click());
    $(`${containerId}-input-import`).addEventListener("change", async (e) => {
      const arquivo = e.target.files[0];
      if (!arquivo) return;
      const camposMap =
        campoDescricao === "produto"
          ? { Data: "data", "Produto / Serviço": "produto", Valor: "valor" }
          : { Data: "data", Descrição: "descricao", Valor: "valor" };
      await importarArquivo(arquivo, colecao, camposMap, estado.registros, usuario.uid, campoDescricao);
      e.target.value = "";
    });

    $(`${containerId}-btn-export-xlsx`).addEventListener("click", () => {
      const colunas = { data: "Data", [campoDescricao]: rotuloDescricao, valor: "Valor" };
      exportarRegistrosExcel(getRegistrosProcessados(), colunas, `${colecao}.xlsx`);
    });
    $(`${containerId}-btn-export-csv`).addEventListener("click", () => {
      const colunas = { data: "Data", [campoDescricao]: rotuloDescricao, valor: "Valor" };
      exportarRegistrosCSV(getRegistrosProcessados(), colunas, `${colecao}.csv`);
    });
  }

  function renderizarTabela() {
    const tbody = document.getElementById(`${containerId}-tbody`);
    const totalEl = document.getElementById(`${containerId}-total`);
    const contagemEl = document.getElementById(`${containerId}-contagem`);
    const paginacaoEl = document.getElementById(`${containerId}-paginacao`);

    if (estado.carregando) {
      tbody.innerHTML = Array(4)
        .fill('<tr><td colspan="4"><div class="skeleton" style="height:20px;"></div></td></tr>')
        .join("");
      return;
    }

    const processados = getRegistrosProcessados();
    const total = calcularTotal(processados);
    totalEl.textContent = formatarMoeda(total);
    contagemEl.textContent = `${processados.length} registro(s)`;

    if (processados.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4"><div class="empty-state">Nenhum registro encontrado.</div></td></tr>`;
      paginacaoEl.innerHTML = "";
      return;
    }

    const paginas = totalPaginas(processados, itensPorPagina);
    if (estado.paginaAtual > paginas) estado.paginaAtual = paginas;
    const pagina = paginar(processados, estado.paginaAtual, itensPorPagina);

    const podeEditarTudo = usuario.perfil?.cargo === "adm";

    tbody.innerHTML = pagina
      .map((r) => {
        const podeEditar = podeEditarTudo || r.criadoPor === usuario.uid;
        return `
        <tr>
          <td data-label="Data">${formatarData(r.data)}</td>
          <td data-label="${rotuloDescricao}">${escapeHtml(r[campoDescricao] || "")}</td>
          <td data-label="Valor" class="col-valor">${formatarMoeda(r.valor)}</td>
          <td data-label="Ações" class="col-acoes">
            <div class="row-actions">
              <button class="btn-icon" title="Editar" data-editar="${r.id}" ${podeEditar ? "" : "disabled"}>✏️</button>
              <button class="btn-icon" title="Excluir" data-excluir="${r.id}" ${podeEditar ? "" : "disabled"}>🗑️</button>
            </div>
          </td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-editar]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const registro = estado.registros.find((r) => r.id === btn.dataset.editar);
        abrirModalRegistro(registro);
      });
    });
    tbody.querySelectorAll("[data-excluir]").forEach((btn) => {
      btn.addEventListener("click", () => excluirComConfirmacao(btn.dataset.excluir));
    });

    renderizarPaginacao(paginacaoEl, paginas);
  }

  function renderizarPaginacao(paginacaoEl, paginas) {
    let html = `<button ${estado.paginaAtual === 1 ? "disabled" : ""} data-pg="prev">‹</button>`;
    for (let i = 1; i <= paginas; i++) {
      html += `<button class="${i === estado.paginaAtual ? "active" : ""}" data-pg="${i}">${i}</button>`;
    }
    html += `<button ${estado.paginaAtual === paginas ? "disabled" : ""} data-pg="next">›</button>`;
    paginacaoEl.innerHTML = html;

    paginacaoEl.querySelectorAll("[data-pg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.pg === "prev") estado.paginaAtual--;
        else if (btn.dataset.pg === "next") estado.paginaAtual++;
        else estado.paginaAtual = Number(btn.dataset.pg);
        renderizarTabela();
      });
    });
  }

  function abrirModalRegistro(registro = null) {
    const editando = !!registro;
    const backdrop = abrirModal(`
      <div class="modal-header">
        <h3>${editando ? "Editar" : "Adicionar"} registro</h3>
        <button class="modal-close-btn" data-fechar>✕</button>
      </div>
      <div class="modal-body">
        <div class="field">
          <label>Data</label>
          <input type="date" class="input" id="modal-data" value="${registro?.data || hojeISO()}" />
        </div>
        <div class="field">
          <label>${rotuloDescricao}</label>
          <input type="text" class="input" id="modal-descricao" value="${escapeHtml(registro?.[campoDescricao] || "")}" placeholder="Digite aqui..." />
        </div>
        <div class="field">
          <label>Valor (R$)</label>
          <input type="text" class="input" id="modal-valor" value="${registro ? String(registro.valor).replace(".", ",") : ""}" placeholder="0,00" />
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" data-fechar>Cancelar</button>
        <button class="btn btn-primary" id="modal-salvar">Salvar</button>
      </div>
    `, { tamanho: "" });

    backdrop.querySelectorAll("[data-fechar]").forEach((btn) => btn.addEventListener("click", () => fecharModal(backdrop)));

    backdrop.querySelector("#modal-salvar").addEventListener("click", async () => {
      const data = backdrop.querySelector("#modal-data").value;
      const descricao = backdrop.querySelector("#modal-descricao").value.trim();
      const valor = parseValorMoeda(backdrop.querySelector("#modal-valor").value);

      const { valido, erros } = validarRegistro({ data, descricao, valor });
      if (!valido) {
        toast(Object.values(erros)[0], "error");
        return;
      }

      const dados = { data, [campoDescricao]: descricao, valor };

      try {
        loading(true);
        if (editando) {
          await atualizarRegistro(colecao, registro.id, dados);
          toast("Registro atualizado com sucesso!", "success");
        } else {
          await adicionarRegistro(colecao, dados, usuario.uid);
          toast("Registro adicionado com sucesso!", "success");
        }
        loading(false);
        fecharModal(backdrop);
      } catch (erro) {
        loading(false);
        console.error(erro);
        toast("Erro ao salvar o registro.", "error");
      }
    });
  }

  async function excluirComConfirmacao(id) {
    const ok = await confirmar({
      titulo: "Excluir registro",
      mensagem: "Essa ação não pode ser desfeita. Deseja continuar?",
      textoConfirmar: "Excluir",
    });
    if (!ok) return;
    try {
      loading(true);
      await excluirRegistro(colecao, id);
      loading(false);
      toast("Registro excluído.", "success");
    } catch (erro) {
      loading(false);
      console.error(erro);
      toast("Erro ao excluir o registro.", "error");
    }
  }

  return { iniciar, destruir };
}

function escapeHtml(texto) {
  const div = document.createElement("div");
  div.textContent = texto;
  return div.innerHTML;
}
