// ============================================
// auditoria.js - Página "Auditoria"
// Log imutável de criação/edição/exclusão de lançamentos (somente ADM)
// ============================================

import { escutarAuditoria } from "../firebase/firestore.js";
import { formatarMoeda } from "../utils/format.js";
import { abrirModal, fecharModal } from "../services/ui.js";

const ACAO_LABEL = {
  criar: { texto: "Criação", badge: "badge-success" },
  editar: { texto: "Edição", badge: "badge-warning" },
  excluir: { texto: "Exclusão", badge: "badge-danger" },
};

export function iniciarPaginaAuditoria(usuario) {
  const container = document.getElementById("auditoria-container");
  let unsubscribe = null;
  let registros = [];
  const filtros = { planilha: "", acao: "", texto: "" };

  function renderizarEsqueleto() {
    container.innerHTML = `
      <div class="toolbar-card">
        <div class="toolbar-row">
          <div class="field search-field" style="margin-bottom:0;">
            <label>Pesquisar</label>
            <input type="text" class="input" id="auditoria-busca" placeholder="Buscar por usuário ou descrição..." />
          </div>
          <div class="field date-field" style="margin-bottom:0;">
            <label>Planilha</label>
            <select class="input" id="auditoria-planilha">
              <option value="">Todas</option>
              <option value="Fazenda Boa Vista">Fazenda Boa Vista</option>
              <option value="Lacerda">Lacerda</option>
              <option value="Valentina">Valentina</option>
            </select>
          </div>
          <div class="field date-field" style="margin-bottom:0;">
            <label>Ação</label>
            <select class="input" id="auditoria-acao">
              <option value="">Todas</option>
              <option value="criar">Criação</option>
              <option value="editar">Edição</option>
              <option value="excluir">Exclusão</option>
            </select>
          </div>
          <button class="btn btn-secondary" id="auditoria-limpar">Limpar</button>
        </div>
      </div>

      <div class="table-card">
        <div class="table-card-header">
          <h3>Log de auditoria</h3>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Data/Hora</th>
                <th>Planilha</th>
                <th>Ação</th>
                <th>Usuário</th>
                <th class="col-acoes">Detalhes</th>
              </tr>
            </thead>
            <tbody id="auditoria-tbody">
              <tr><td colspan="5"><div class="skeleton" style="height:40px;"></div></td></tr>
            </tbody>
          </table>
        </div>
        <div class="table-footer-bar">
          <span class="text-muted" id="auditoria-contagem">0 registros</span>
        </div>
      </div>
    `;

    document.getElementById("auditoria-busca").addEventListener("input", (e) => {
      filtros.texto = e.target.value.toLowerCase();
      renderizarTabela();
    });
    document.getElementById("auditoria-planilha").addEventListener("change", (e) => {
      filtros.planilha = e.target.value;
      renderizarTabela();
    });
    document.getElementById("auditoria-acao").addEventListener("change", (e) => {
      filtros.acao = e.target.value;
      renderizarTabela();
    });
    document.getElementById("auditoria-limpar").addEventListener("click", () => {
      filtros.planilha = "";
      filtros.acao = "";
      filtros.texto = "";
      document.getElementById("auditoria-busca").value = "";
      document.getElementById("auditoria-planilha").value = "";
      document.getElementById("auditoria-acao").value = "";
      renderizarTabela();
    });
  }

  function getFiltrados() {
    return registros.filter((r) => {
      if (filtros.planilha && r.planilha !== filtros.planilha) return false;
      if (filtros.acao && r.acao !== filtros.acao) return false;
      if (filtros.texto) {
        const alvo = `${r.nomeUsuario || ""} ${descricaoDoEvento(r)}`.toLowerCase();
        if (!alvo.includes(filtros.texto)) return false;
      }
      return true;
    });
  }

  function descricaoDoEvento(r) {
    const dados = r.depois || r.antes || {};
    return dados.descricao || dados.produto || "";
  }

  function renderizarTabela() {
    const tbody = document.getElementById("auditoria-tbody");
    const contagemEl = document.getElementById("auditoria-contagem");
    if (!tbody) return;

    const filtrados = getFiltrados();
    contagemEl.textContent = `${filtrados.length} registro(s)`;

    if (!filtrados.length) {
      tbody.innerHTML = `<tr><td colspan="5"><div class="empty-state">Nenhum evento encontrado.</div></td></tr>`;
      return;
    }

    tbody.innerHTML = filtrados
      .map((r) => {
        const acao = ACAO_LABEL[r.acao] || { texto: r.acao, badge: "badge-info" };
        const data = r.criadoEm?.toDate ? r.criadoEm.toDate() : new Date();
        return `
        <tr>
          <td data-label="Data/Hora">${data.toLocaleString("pt-BR")}</td>
          <td data-label="Planilha">${escapeHtml(r.planilha || "-")}</td>
          <td data-label="Ação"><span class="badge ${acao.badge}">${acao.texto}</span></td>
          <td data-label="Usuário">${escapeHtml(r.nomeUsuario || "-")}</td>
          <td data-label="Detalhes" class="col-acoes">
            <button class="btn btn-secondary btn-sm" data-detalhes="${r.id}">Ver</button>
          </td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-detalhes]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const registro = registros.find((r) => r.id === btn.dataset.detalhes);
        abrirModalDetalhes(registro);
      });
    });
  }

  function linhaDados(dados) {
    if (!dados) return "<p class=\"empty-state\">-</p>";
    const desc = dados.descricao || dados.produto || "-";
    return `
      <span><strong>Data:</strong> ${dados.data || "-"}</span><br/>
      <span><strong>Descrição/Produto:</strong> ${escapeHtml(desc)}</span><br/>
      <span><strong>Valor:</strong> ${formatarMoeda(dados.valor)}</span>`;
  }

  function abrirModalDetalhes(registro) {
    if (!registro) return;
    const acao = ACAO_LABEL[registro.acao] || { texto: registro.acao, badge: "badge-info" };
    const backdrop = abrirModal(`
      <div class="modal-header">
        <h3>Detalhes do evento</h3>
        <button class="modal-close-btn" data-fechar>✕</button>
      </div>
      <div class="modal-body">
        <p><strong>Planilha:</strong> ${escapeHtml(registro.planilha || "-")}</p>
        <p><strong>Ação:</strong> <span class="badge ${acao.badge}">${acao.texto}</span></p>
        <p><strong>Usuário:</strong> ${escapeHtml(registro.nomeUsuario || "-")}</p>
        <hr style="margin:14px 0; border-color: var(--color-border);" />
        ${registro.acao === "editar"
          ? `<div class="historico-item-dados" style="flex-direction:column; gap:10px;">
              <div><strong>Antes:</strong><br/>${linhaDados(registro.antes)}</div>
              <div><strong>Depois:</strong><br/>${linhaDados(registro.depois)}</div>
            </div>`
          : registro.acao === "excluir"
            ? `<div><strong>Registro excluído:</strong><br/>${linhaDados(registro.antes)}</div>`
            : `<div><strong>Registro criado:</strong><br/>${linhaDados(registro.depois)}</div>`}
      </div>
      <div class="modal-footer">
        <button class="btn btn-primary" data-fechar>Fechar</button>
      </div>`);
    backdrop.querySelectorAll("[data-fechar]").forEach((btn) => btn.addEventListener("click", () => fecharModal(backdrop)));
  }

  renderizarEsqueleto();
  unsubscribe = escutarAuditoria((dados) => {
    registros = dados;
    renderizarTabela();
  });

  return {
    destruir: () => {
      if (unsubscribe) unsubscribe();
    },
  };
}

function escapeHtml(texto) {
  const div = document.createElement("div");
  div.textContent = texto;
  return div.innerHTML;
}
