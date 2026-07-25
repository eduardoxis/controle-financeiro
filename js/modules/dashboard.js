// ============================================
// dashboard.js - Página inicial (visão geral)
// ============================================

import { escutarColecao } from "../firebase/firestore.js";
import { calcularTotal } from "../services/calculations.js";
import { formatarMoeda, formatarData } from "../utils/format.js";

let unsubFazenda = null;
let unsubLacerda = null;

export function iniciarDashboard(usuario) {
  const container = document.getElementById("dashboard-container");
  container.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-icon blue">🌾</div>
        <div>
          <div class="stat-label">Fazenda Boa Vista</div>
          <div class="stat-value" id="stat-fazenda">R$ 0,00</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon green">📋</div>
        <div>
          <div class="stat-label">Lacerda</div>
          <div class="stat-value" id="stat-lacerda">R$ 0,00</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon orange">💰</div>
        <div>
          <div class="stat-label">Total geral</div>
          <div class="stat-value" id="stat-geral">R$ 0,00</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">🧾</div>
        <div>
          <div class="stat-label">Registros lançados</div>
          <div class="stat-value" id="stat-qtd">0</div>
        </div>
      </div>
    </div>

    <div class="table-card">
      <div class="table-card-header"><h3>Últimos lançamentos</h3></div>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr><th>Origem</th><th>Data</th><th>Descrição</th><th class="col-valor">Valor</th></tr>
          </thead>
          <tbody id="dashboard-recentes">
            <tr><td colspan="4"><div class="skeleton" style="height:30px;"></div></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  let fazenda = [];
  let lacerda = [];

  function atualizar() {
    const totalFazenda = calcularTotal(fazenda);
    const totalLacerda = calcularTotal(lacerda);
    document.getElementById("stat-fazenda").textContent = formatarMoeda(totalFazenda);
    document.getElementById("stat-lacerda").textContent = formatarMoeda(totalLacerda);
    document.getElementById("stat-geral").textContent = formatarMoeda(totalFazenda + totalLacerda);
    document.getElementById("stat-qtd").textContent = fazenda.length + lacerda.length;

    const recentes = [
      ...fazenda.map((r) => ({ ...r, origem: "Fazenda Boa Vista", desc: r.produto })),
      ...lacerda.map((r) => ({ ...r, origem: "Lacerda", desc: r.descricao })),
    ]
      .sort((a, b) => (a.data < b.data ? 1 : -1))
      .slice(0, 8);

    const tbody = document.getElementById("dashboard-recentes");
    if (!tbody) return;
    tbody.innerHTML = recentes.length
      ? recentes
          .map(
            (r) => `
        <tr>
          <td data-label="Origem"><span class="badge badge-info">${r.origem}</span></td>
          <td data-label="Data">${formatarData(r.data)}</td>
          <td data-label="Descrição">${r.desc || "-"}</td>
          <td data-label="Valor" class="col-valor">${formatarMoeda(r.valor)}</td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="4"><div class="empty-state">Nenhum lançamento ainda.</div></td></tr>`;
  }

  unsubFazenda = escutarColecao("fazendaBoaVista", (registros) => {
    fazenda = registros;
    atualizar();
  });
  unsubLacerda = escutarColecao("lacerda", (registros) => {
    lacerda = registros;
    atualizar();
  });

  return {
    destruir: () => {
      unsubFazenda && unsubFazenda();
      unsubLacerda && unsubLacerda();
    },
  };
}
