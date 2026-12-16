// ============================================
// sheetFactory.js - Motor genérico do "mini Excel"
// Reaproveitado por fazenda.js e lacerda.js (evita duplicação de código)
// ============================================

import { escutarColecao, adicionarRegistro, atualizarRegistro, excluirRegistro, registrarAuditoria } from "../firebase/firestore.js";
import { calcularTotal, filtrarRegistros, ordenarRegistros, paginar, totalPaginas } from "./calculations.js";
import { formatarMoeda, formatarData, hojeISO, parseValorMoeda } from "../utils/format.js";
import { validarRegistro } from "../utils/validation.js";
import { toast, confirmar, loading, abrirModal, fecharModal } from "./ui.js";
import { importarArquivo } from "../modules/import.js";
import { exportarRegistrosExcel, exportarRegistrosCSV, exportarRegistrosPDF } from "../modules/export.js";

// Ícones SVG (substituem os emojis nos botões de ação)
const ICONE_FOTO = `<svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14"><path fill-rule="evenodd" d="M4 5a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-1.586a1 1 0 01-.707-.293l-.828-.828A2 2 0 0011.465 3H8.535a2 2 0 00-1.414.586l-.828.828A1 1 0 015.586 5H4zm6 3a3.25 3.25 0 110 6.5A3.25 3.25 0 0110 8z" clip-rule="evenodd"/></svg>`;
const ICONE_LIXEIRA = `<svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>`;
const ICONE_EDITAR = `<svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>`;
const ICONE_SALVAR = `<svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14"><path fill-rule="evenodd" d="M16.704 5.29a1 1 0 010 1.415l-7.5 7.5a1 1 0 01-1.414 0l-3.5-3.5a1 1 0 111.414-1.415L8.5 12.086l6.79-6.795a1 1 0 011.414 0z" clip-rule="evenodd"/></svg>`;
const ICONE_CANCELAR = `<svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>`;
const ICONE_HISTORICO = `<svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14"><path fill-rule="evenodd" d="M10 2a8 8 0 100 16 8 8 0 000-16zM8.75 5.75a.75.75 0 011.5 0v3.9l3.02 1.744a.75.75 0 11-.75 1.299l-3.4-1.963a.75.75 0 01-.37-.649v-4.33z" clip-rule="evenodd"/></svg>`;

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
 * @param {string} [config.tituloPlanilha] - nome amigável usado no log de auditoria
 */
export function criarPlanilha(config) {
  const {
    colecao,
    campoDescricao,
    rotuloDescricao,
    containerId,
    usuario,
    itensPorPagina = 10,
    tituloPlanilha = colecao,
  } = config;

  const estado = {
    registros: [],
    filtros: { texto: "", data: "", valor: "" },
    ordenacao: { campo: "data", direcao: "desc" },
    paginaAtual: 1,
    carregando: true,
    linhaNova: null, // { data, [campoDescricao], valor } enquanto ainda não foi salva
    salvando: new Set(), // ids (ou "nova") em processo de salvamento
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
            <button class="btn btn-secondary btn-sm" id="${containerId}-btn-export-pdf">Baixar PDF</button>
            <button class="btn btn-secondary btn-sm" id="${containerId}-btn-export-csv">📄 Exportar CSV</button>
            <button class="btn btn-primary btn-sm" id="${containerId}-btn-add">+ Adicionar</button>
          </div>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>${rotuloDescricao}</th>
                <th class="col-valor">Valor</th>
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

    // Ordenação fixa por data (mais recente primeiro) — sem clique nos headers.

    $(`${containerId}-btn-add`).addEventListener("click", () => adicionarLinhaNova());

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

    $(`${containerId}-btn-export-pdf`).addEventListener("click", (e) => {
      exportarRegistrosPDF(e.currentTarget, getRegistrosProcessados(), tituloPlanilha, campoDescricao, rotuloDescricao, colecao);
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

    if (processados.length === 0 && !estado.linhaNova) {
      tbody.innerHTML = `<tr><td colspan="4"><div class="empty-state">Nenhum registro encontrado.</div></td></tr>`;
      paginacaoEl.innerHTML = "";
      return;
    }

    const paginas = totalPaginas(processados, itensPorPagina);
    if (estado.paginaAtual > paginas) estado.paginaAtual = paginas;
    const pagina = paginar(processados, estado.paginaAtual, itensPorPagina);

    const podeEditarTudo = usuario.perfil?.cargo === "adm";

    const linhaNovaHtml = estado.linhaNova
      ? `
        <tr class="linha-nova" data-nova="1">
          <td data-label="Data"><input type="date" class="cell-input" data-campo="data" value="${estado.linhaNova.data || hojeISO()}" /></td>
          <td data-label="${rotuloDescricao}"><input type="text" class="cell-input" data-campo="${campoDescricao}" placeholder="Digite aqui..." value="${escapeHtml(estado.linhaNova[campoDescricao] || "")}" /></td>
          <td data-label="Valor" class="col-valor"><input type="text" class="cell-input cell-input-valor" data-campo="valor" placeholder="0,00" value="${estado.linhaNova.valor || ""}" /></td>
          <td data-label="Ações" class="col-acoes">
            <div class="row-actions">
              <button class="btn-foto-row" type="button" title="Anexar fotos do comprovante" data-fotos-nova>
                ${ICONE_FOTO}<span class="foto-badge" hidden>0</span>
              </button>
              <button class="btn-icon btn-icon-save" title="Salvar" data-salvar-nova>${ICONE_SALVAR}</button>
              <button class="btn-icon" title="Cancelar" data-cancelar-nova>${ICONE_CANCELAR}</button>
            </div>
          </td>
        </tr>`
      : "";

    tbody.innerHTML = linhaNovaHtml + pagina
      .map((r) => {
        const podeEditar = podeEditarTudo || r.criadoPor === usuario.uid;
        if (!podeEditar) {
          return `
          <tr data-id="${r.id}">
            <td data-label="Data">${formatarData(r.data)}</td>
            <td data-label="${rotuloDescricao}">${escapeHtml(r[campoDescricao] || "")}</td>
            <td data-label="Valor" class="col-valor">${formatarMoeda(r.valor)}</td>
            <td data-label="Ações" class="col-acoes">
              <div class="row-actions">
                ${r.comprovantes?.length
                  ? `<button class="btn-ver-comprovantes" type="button" data-ver-comprovantes="${r.id}" title="Ver comprovante(s)">${ICONE_FOTO} ${r.comprovantes.length}</button>`
                  : ""}
                ${r.historico?.length
                  ? `<button class="btn-icon" type="button" data-ver-historico="${r.id}" title="Ver histórico de alterações">${ICONE_HISTORICO}</button>`
                  : ""}
                <button class="btn-icon" disabled title="Editar">${ICONE_EDITAR}</button>
                <button class="btn-icon" disabled title="Excluir">${ICONE_LIXEIRA}</button>
              </div>
            </td>
          </tr>`;
        }
        return `
        <tr data-id="${r.id}">
          <td data-label="Data"><input type="date" class="cell-input" data-campo="data" value="${r.data || ""}" /></td>
          <td data-label="${rotuloDescricao}"><input type="text" class="cell-input" data-campo="${campoDescricao}" value="${escapeHtml(r[campoDescricao] || "")}" /></td>
          <td data-label="Valor" class="col-valor"><input type="text" class="cell-input cell-input-valor" data-campo="valor" value="${formatarValorEdicao(r.valor)}" /></td>
          <td data-label="Ações" class="col-acoes">
            <div class="row-actions">
              <button class="btn-foto-row" type="button" title="Anexar comprovante" data-fotos="${r.id}">
                ${ICONE_FOTO}<span class="foto-badge" ${r.comprovantes?.length ? "" : "hidden"}>${r.comprovantes?.length || 0}</span>
              </button>
              ${r.historico?.length
                ? `<button class="btn-icon" type="button" data-ver-historico="${r.id}" title="Ver histórico de alterações">${ICONE_HISTORICO}</button>`
                : ""}
              <button class="btn-icon" title="Excluir" data-excluir="${r.id}">${ICONE_LIXEIRA}</button>
            </div>
          </td>
        </tr>`;
      })
      .join("");

    // Linha nova: salvar / cancelar / comprovante
    const linhaNovaTr = tbody.querySelector('tr[data-nova="1"]');
    if (linhaNovaTr) {
      linhaNovaTr.querySelectorAll(".cell-input").forEach((input) => {
        input.addEventListener("change", () => {
          estado.linhaNova = estado.linhaNova || {};
          estado.linhaNova[input.dataset.campo] = input.value;
        });
      });
      linhaNovaTr.querySelector("[data-salvar-nova]").addEventListener("click", () => salvarLinhaNova(linhaNovaTr));
      linhaNovaTr.querySelector("[data-cancelar-nova]").addEventListener("click", () => {
        estado.linhaNova = null;
        renderizarTabela();
      });
      linhaNovaTr.querySelectorAll(".cell-input").forEach((input) => {
        input.addEventListener("keydown", (e) => {
          if (e.key === "Enter") salvarLinhaNova(linhaNovaTr);
        });
      });
      linhaNovaTr.querySelector("[data-fotos-nova]").addEventListener("click", () => abrirModalComprovantes(null, linhaNovaTr));
      atualizarBadgeComprovante(linhaNovaTr, estado.linhaNova.comprovantes || []);
    }

    // Linhas existentes: auto-save por linha ao sair do campo
    tbody.querySelectorAll("tr[data-id]").forEach((tr) => {
      const id = tr.dataset.id;
      tr.querySelectorAll(".cell-input").forEach((input) => {
        input.addEventListener("change", () => salvarCelula(id, input));
        input.addEventListener("keydown", (e) => {
          if (e.key === "Enter") input.blur();
        });
      });
      tr.querySelector(`[data-fotos="${id}"]`)?.addEventListener("click", () => abrirModalComprovantes(id, tr));
      tr.querySelector(`[data-ver-comprovantes="${id}"]`)?.addEventListener("click", () => {
        const registro = estado.registros.find((r) => r.id === id);
        visualizarComprovantes(registro?.comprovantes || []);
      });
      tr.querySelector(`[data-ver-historico="${id}"]`)?.addEventListener("click", () => {
        const registro = estado.registros.find((r) => r.id === id);
        abrirModalHistorico(registro);
      });
    });
    tbody.querySelectorAll("[data-excluir]").forEach((btn) => {
      btn.addEventListener("click", () => excluirComConfirmacao(btn.dataset.excluir));
    });

    renderizarPaginacao(paginacaoEl, paginas);
  }

  function formatarValorEdicao(valor) {
    const numero = Number(valor) || 0;
    return numero.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function adicionarLinhaNova() {
    if (estado.linhaNova) return;
    estado.linhaNova = { data: hojeISO(), [campoDescricao]: "", valor: "", comprovantes: [] };
    estado.paginaAtual = 1;
    renderizarTabela();
    const tbody = document.getElementById(`${containerId}-tbody`);
    tbody.querySelector('tr[data-nova="1"] .cell-input[data-campo="data"]')?.focus();
  }

  async function salvarLinhaNova(linhaNovaTr) {
    if (estado.salvando.has("nova")) return;

    const data = linhaNovaTr.querySelector('[data-campo="data"]').value;
    const descricao = linhaNovaTr.querySelector(`[data-campo="${campoDescricao}"]`).value.trim();
    const valor = parseValorMoeda(linhaNovaTr.querySelector('[data-campo="valor"]').value);

    const { valido, erros } = validarRegistro({ data, descricao, valor });
    if (!valido) {
      toast(Object.values(erros)[0], "error");
      return;
    }

    const dados = { data, [campoDescricao]: descricao, valor, comprovantes: estado.linhaNova?.comprovantes || [] };

    try {
      estado.salvando.add("nova");
      const ref = await adicionarRegistro(colecao, dados, usuario.uid);
      registrarAuditoria({
        colecao,
        docId: ref.id,
        planilha: tituloPlanilha,
        acao: "criar",
        uidUsuario: usuario.uid,
        nomeUsuario: usuario.perfil?.nome || "Usuário",
        depois: dados,
      }).catch((e) => console.error("Falha ao registrar auditoria:", e));
      toast("Registro adicionado com sucesso!", "success");
      estado.linhaNova = null;
    } catch (erro) {
      console.error(erro);
      toast("Erro ao salvar o registro.", "error");
    } finally {
      estado.salvando.delete("nova");
      renderizarTabela();
    }
  }

  async function salvarCelula(id, input) {
    if (estado.salvando.has(id)) return;
    const registro = estado.registros.find((r) => r.id === id);
    if (!registro) return;

    const tr = input.closest("tr");
    const data = tr.querySelector('[data-campo="data"]').value;
    const descricao = tr.querySelector(`[data-campo="${campoDescricao}"]`).value.trim();
    const valor = parseValorMoeda(tr.querySelector('[data-campo="valor"]').value);

    if (data === registro.data && descricao === (registro[campoDescricao] || "") && valor === Number(registro.valor)) {
      return;
    }

    const { valido, erros } = validarRegistro({ data, descricao, valor });
    if (!valido) {
      toast(Object.values(erros)[0], "error");
      input.focus();
      return;
    }

    const dados = { data, [campoDescricao]: descricao, valor };
    const antes = { data: registro.data, [campoDescricao]: registro[campoDescricao] || "", valor: Number(registro.valor) || 0 };

    try {
      estado.salvando.add(id);
      const versaoAnterior = {
        ...antes,
        editadoPor: usuario.perfil?.nome || "Usuário",
        editadoEm: new Date().toISOString(),
      };
      const historico = [...(registro.historico || []), versaoAnterior];
      await atualizarRegistro(colecao, id, { ...dados, historico });
      registro.historico = historico;
      registrarAuditoria({
        colecao,
        docId: id,
        planilha: tituloPlanilha,
        acao: "editar",
        uidUsuario: usuario.uid,
        nomeUsuario: usuario.perfil?.nome || "Usuário",
        antes,
        depois: dados,
      }).catch((e) => console.error("Falha ao registrar auditoria:", e));
      toast("Registro atualizado com sucesso!", "success");
    } catch (erro) {
      console.error(erro);
      toast("Erro ao salvar o registro.", "error");
    } finally {
      estado.salvando.delete(id);
    }
  }

  // ============================================
  // Comprovantes (fotos anexadas por registro)
  // Só imagens, comprimidas em base64 — sem PDF/Storage pago.
  // ============================================
  function atualizarBadgeComprovante(tr, comprovantes) {
    const badge = tr.querySelector(".foto-badge");
    if (!badge) return;
    const n = comprovantes.length;
    badge.textContent = n;
    badge.hidden = n === 0;
  }

  function comprimirImagem(file, maxDim = 1000, qualidade = 0.72) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Falha ao ler arquivo."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Falha ao carregar imagem."));
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const escala = maxDim / Math.max(width, height);
            width = Math.round(width * escala);
            height = Math.round(height * escala);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          canvas.getContext("2d").drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", qualidade));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function abrirModalComprovantes(id, tr) {
    const ehNova = !id;
    let comprovantes = ehNova ? (estado.linhaNova?.comprovantes || []) : [...(estado.registros.find((r) => r.id === id)?.comprovantes || [])];

    const render = () => `
      <div class="modal-header">
        <h3>Comprovante</h3>
        <button class="modal-close-btn" data-fechar>✕</button>
      </div>
      <div class="modal-body">
        <div class="comissao-fotos-grid">
          ${comprovantes
            .map(
              (f, i) => `
            <div class="comissao-foto-item">
              <img src="${f}" alt="Comprovante ${i + 1}" class="comissao-foto-clicavel" data-src="${f}" />
              <button class="btn-remove-foto" data-i="${i}" title="Remover">${ICONE_CANCELAR}</button>
            </div>`
            )
            .join("") || `<p class="empty-state">Nenhum comprovante anexado.</p>`}
        </div>
        <label class="btn btn-secondary comissao-foto-add" for="input-comprovante-${containerId}">Adicionar foto(s)</label>
        <input type="file" id="input-comprovante-${containerId}" accept="image/*" multiple hidden />
        <p class="comissao-foto-dica">Só imagens (jpg/png). Fotos são comprimidas automaticamente.</p>
      </div>
      <div class="modal-footer">
        <button class="btn btn-primary" data-concluir>Concluir</button>
      </div>`;

    const backdrop = abrirModal(render());

    const religar = () => {
      const box = backdrop.querySelector(".modal-box");
      box.innerHTML = render();
      ligar();
    };

    const ligar = () => {
      backdrop.querySelectorAll("[data-fechar],[data-concluir]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          if (ehNova) {
            estado.linhaNova = estado.linhaNova || {};
            estado.linhaNova.comprovantes = comprovantes;
          } else {
            await salvarComprovantes(id, comprovantes);
          }
          atualizarBadgeComprovante(tr, comprovantes);
          fecharModal(backdrop);
        })
      );
      backdrop.querySelector(`#input-comprovante-${containerId}`)?.addEventListener("change", async (e) => {
        const arquivos = Array.from(e.target.files || []);
        for (const file of arquivos) {
          try {
            comprovantes.push(await comprimirImagem(file));
          } catch {
            toast("Erro ao processar uma das imagens.", "error");
          }
        }
        religar();
      });
      backdrop.querySelectorAll("[data-i]").forEach((btn) => {
        btn.addEventListener("click", () => {
          comprovantes.splice(Number(btn.dataset.i), 1);
          religar();
        });
      });
    };

    ligar();
  }

  async function salvarComprovantes(id, comprovantes) {
    try {
      await atualizarRegistro(colecao, id, { comprovantes });
      const registro = estado.registros.find((r) => r.id === id);
      if (registro) registro.comprovantes = comprovantes;
      toast("Comprovante atualizado.", "success");
    } catch (erro) {
      console.error(erro);
      toast("Erro ao salvar comprovante.", "error");
    }
  }

  function visualizarComprovantes(comprovantes) {
    const backdrop = abrirModal(`
      <div class="modal-header">
        <h3>Comprovante</h3>
        <button class="modal-close-btn" data-fechar>✕</button>
      </div>
      <div class="modal-body">
        <div class="comissao-fotos-grid">
          ${comprovantes
            .map((f, i) => `<div class="comissao-foto-item"><img src="${f}" alt="Comprovante ${i + 1}" class="comissao-foto-clicavel" data-src="${f}" /></div>`)
            .join("")}
        </div>
      </div>`);
    backdrop.querySelector("[data-fechar]")?.addEventListener("click", () => fecharModal(backdrop));
  }

  // Lightbox: clique em qualquer foto do comprovante amplia (delegado 1x no documento)
  if (!window.__comprovanteLightboxLigado) {
    window.__comprovanteLightboxLigado = true;
    document.addEventListener("click", (e) => {
      const img = e.target.closest(".comissao-foto-clicavel");
      if (!img?.dataset.src) return;
      const overlay = document.createElement("div");
      overlay.className = "comissao-lightbox-overlay";
      overlay.innerHTML = `<button class="comissao-lightbox-fechar" title="Fechar">✕</button><img src="${img.dataset.src}" alt="Comprovante ampliado" />`;
      overlay.addEventListener("click", (ev) => {
        if (ev.target === overlay || ev.target.classList.contains("comissao-lightbox-fechar")) overlay.remove();
      });
      document.body.appendChild(overlay);
    });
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

  function abrirModalHistorico(registro) {
    if (!registro) return;
    const historico = [...(registro.historico || [])].reverse(); // mais recente primeiro
    const backdrop = abrirModal(`
      <div class="modal-header">
        <h3>Histórico de alterações</h3>
        <button class="modal-close-btn" data-fechar>✕</button>
      </div>
      <div class="modal-body">
        ${historico.length
          ? `<div class="historico-lista">
              ${historico
                .map(
                  (v) => `
                <div class="historico-item">
                  <div class="historico-item-topo">
                    <span class="badge badge-warning">Versão anterior</span>
                    <span class="text-muted" style="font-size:12px;">${new Date(v.editadoEm).toLocaleString("pt-BR")} · ${escapeHtml(v.editadoPor || "Usuário")}</span>
                  </div>
                  <div class="historico-item-dados">
                    <span><strong>Data:</strong> ${formatarData(v.data)}</span>
                    <span><strong>${rotuloDescricao}:</strong> ${escapeHtml(v[campoDescricao] || "-")}</span>
                    <span><strong>Valor:</strong> ${formatarMoeda(v.valor)}</span>
                  </div>
                </div>`
                )
                .join("")}
            </div>`
          : `<p class="empty-state">Nenhuma alteração registrada ainda.</p>`}
      </div>
      <div class="modal-footer">
        <button class="btn btn-primary" data-fechar>Fechar</button>
      </div>`);
    backdrop.querySelectorAll("[data-fechar]").forEach((btn) => btn.addEventListener("click", () => fecharModal(backdrop)));
  }

  async function excluirComConfirmacao(id) {
    const ok = await confirmar({
      titulo: "Excluir registro",
      mensagem: "Essa ação não pode ser desfeita. Deseja continuar?",
      textoConfirmar: "Excluir",
    });
    if (!ok) return;
    const registro = estado.registros.find((r) => r.id === id);
    try {
      loading(true);
      await excluirRegistro(colecao, id);
      loading(false);
      if (registro) {
        registrarAuditoria({
          colecao,
          docId: id,
          planilha: tituloPlanilha,
          acao: "excluir",
          uidUsuario: usuario.uid,
          nomeUsuario: usuario.perfil?.nome || "Usuário",
          antes: { data: registro.data, [campoDescricao]: registro[campoDescricao] || "", valor: Number(registro.valor) || 0 },
        }).catch((e) => console.error("Falha ao registrar auditoria:", e));
      }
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
