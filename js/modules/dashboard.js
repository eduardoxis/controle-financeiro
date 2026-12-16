// ============================================
// dashboard.js - Página inicial (visão geral)
// ============================================

import { escutarColecao } from "../firebase/firestore.js";
import { calcularTotal, filtrarPorPeriodo, calcularIntervaloPeriodo } from "../services/calculations.js";
import { formatarMoeda, formatarData, hojeISO } from "../utils/format.js";
import { exportarRegistrosExcel, exportarRegistrosCSV, exportarRegistrosPDF } from "./export.js";
import { toast } from "../services/ui.js";

let unsubFazenda = null;
let unsubLacerda = null;
let unsubValentina = null;
let graficoMensal = null;

const CORES = {
  fazenda: "#0038B8",
  lacerda: "#10B981",
  valentina: "#8B5CF6",
};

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
        <div class="stat-icon purple">💜</div>
        <div>
          <div class="stat-label">Valentina</div>
          <div class="stat-value" id="stat-valentina">R$ 0,00</div>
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
      <div class="table-card-header"><h3>Comparativo mensal (últimos 6 meses)</h3></div>
      <div style="padding:20px;">
        <canvas id="grafico-mensal" height="90"></canvas>
      </div>
    </div>

    <div class="toolbar-card">
      <div class="toolbar-row" style="align-items:center;">
        <div class="field" style="margin-bottom:0;">
          <label>Período do resumo</label>
          <div class="period-buttons" id="periodo-botoes">
            <button type="button" data-periodo="todos" class="active">Todos</button>
            <button type="button" data-periodo="hoje">Hoje</button>
            <button type="button" data-periodo="semana">Semana</button>
            <button type="button" data-periodo="mes">Mês</button>
            <button type="button" data-periodo="personalizado">Personalizado</button>
          </div>
        </div>
        <div class="field date-field hidden" id="periodo-inicio-wrap" style="margin-bottom:0;">
          <label>De</label>
          <input type="date" class="input" id="periodo-inicio" value="${hojeISO()}" />
        </div>
        <div class="field date-field hidden" id="periodo-fim-wrap" style="margin-bottom:0;">
          <label>Até</label>
          <input type="date" class="input" id="periodo-fim" value="${hojeISO()}" />
        </div>
      </div>
    </div>

    <div class="stats-grid" id="stats-periodo">
      <div class="stat-card">
        <div class="stat-icon blue">🌾</div>
        <div>
          <div class="stat-label">Fazenda (período)</div>
          <div class="stat-value" id="stat-periodo-fazenda">R$ 0,00</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon green">📋</div>
        <div>
          <div class="stat-label">Lacerda (período)</div>
          <div class="stat-value" id="stat-periodo-lacerda">R$ 0,00</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon purple">💜</div>
        <div>
          <div class="stat-label">Valentina (período)</div>
          <div class="stat-value" id="stat-periodo-valentina">R$ 0,00</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon orange">💰</div>
        <div>
          <div class="stat-label">Total (período)</div>
          <div class="stat-value" id="stat-periodo-geral">R$ 0,00</div>
        </div>
      </div>
    </div>

    <div class="table-card">
      <div class="table-card-header">
        <h3>Lançamentos do período</h3>
        <div class="flex gap-8">
          <button class="btn btn-secondary btn-sm" id="btn-export-geral-xlsx">📤 Exportar Excel (geral)</button>
          <button class="btn btn-secondary btn-sm" id="btn-export-geral-pdf">Baixar PDF</button>
          <button class="btn btn-secondary btn-sm" id="btn-export-geral-csv">📄 Exportar CSV (geral)</button>
          <button class="btn btn-primary btn-sm" id="btn-imprimir-relatorio">🖨️ Imprimir</button>
        </div>
      </div>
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
  let valentina = [];
  const estado = { periodo: "todos", inicioPersonalizado: hojeISO(), fimPersonalizado: hojeISO() };

  function getRegistrosOrigem() {
    return [
      ...fazenda.map((r) => ({ ...r, origem: "Fazenda Boa Vista", desc: r.produto })),
      ...lacerda.map((r) => ({ ...r, origem: "Lacerda", desc: r.descricao })),
      ...valentina.map((r) => ({ ...r, origem: "Valentina", desc: r.descricao })),
    ];
  }

  function getIntervaloAtual() {
    return calcularIntervaloPeriodo(estado.periodo, {
      inicio: estado.inicioPersonalizado,
      fim: estado.fimPersonalizado,
    });
  }

  function getRegistrosDoPeriodo() {
    const { inicio, fim } = getIntervaloAtual();
    return filtrarPorPeriodo(getRegistrosOrigem(), inicio, fim);
  }

  function atualizar() {
    const totalFazenda = calcularTotal(fazenda);
    const totalLacerda = calcularTotal(lacerda);
    const totalValentina = calcularTotal(valentina);
    document.getElementById("stat-fazenda").textContent = formatarMoeda(totalFazenda);
    document.getElementById("stat-lacerda").textContent = formatarMoeda(totalLacerda);
    document.getElementById("stat-valentina").textContent = formatarMoeda(totalValentina);
    document.getElementById("stat-geral").textContent = formatarMoeda(totalFazenda + totalLacerda + totalValentina);
    document.getElementById("stat-qtd").textContent = fazenda.length + lacerda.length + valentina.length;

    atualizarResumoPeriodo();
    atualizarGraficoMensal();
  }

  function atualizarResumoPeriodo() {
    const doPeriodo = getRegistrosDoPeriodo();
    const tFazenda = calcularTotal(doPeriodo.filter((r) => r.origem === "Fazenda Boa Vista"));
    const tLacerda = calcularTotal(doPeriodo.filter((r) => r.origem === "Lacerda"));
    const tValentina = calcularTotal(doPeriodo.filter((r) => r.origem === "Valentina"));

    document.getElementById("stat-periodo-fazenda").textContent = formatarMoeda(tFazenda);
    document.getElementById("stat-periodo-lacerda").textContent = formatarMoeda(tLacerda);
    document.getElementById("stat-periodo-valentina").textContent = formatarMoeda(tValentina);
    document.getElementById("stat-periodo-geral").textContent = formatarMoeda(tFazenda + tLacerda + tValentina);

    const recentes = [...doPeriodo].sort((a, b) => (a.data < b.data ? 1 : -1)).slice(0, 8);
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
      : `<tr><td colspan="4"><div class="empty-state">Nenhum lançamento no período selecionado.</div></td></tr>`;
  }

  function gerarUltimosMeses(qtd = 6) {
    const arr = [];
    const hoje = new Date();
    for (let i = qtd - 1; i >= 0; i--) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
      const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const rotulo = d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(".", "");
      arr.push({ chave, rotulo });
    }
    return arr;
  }

  function somarPorMes(registros, chave) {
    return registros
      .filter((r) => (r.data || "").startsWith(chave))
      .reduce((soma, r) => soma + (Number(r.valor) || 0), 0);
  }

  function atualizarGraficoMensal() {
    const canvas = document.getElementById("grafico-mensal");
    if (!canvas || typeof Chart === "undefined") return;

    const meses = gerarUltimosMeses(6);
    const dadosFazenda = meses.map((m) => somarPorMes(fazenda, m.chave));
    const dadosLacerda = meses.map((m) => somarPorMes(lacerda, m.chave));
    const dadosValentina = meses.map((m) => somarPorMes(valentina, m.chave));

    if (graficoMensal) {
      graficoMensal.data.labels = meses.map((m) => m.rotulo);
      graficoMensal.data.datasets[0].data = dadosFazenda;
      graficoMensal.data.datasets[1].data = dadosLacerda;
      graficoMensal.data.datasets[2].data = dadosValentina;
      graficoMensal.update();
      return;
    }

    graficoMensal = new Chart(canvas.getContext("2d"), {
      type: "bar",
      data: {
        labels: meses.map((m) => m.rotulo),
        datasets: [
          { label: "Fazenda Boa Vista", data: dadosFazenda, backgroundColor: CORES.fazenda, borderRadius: 4 },
          { label: "Lacerda", data: dadosLacerda, backgroundColor: CORES.lacerda, borderRadius: 4 },
          { label: "Valentina", data: dadosValentina, backgroundColor: CORES.valentina, borderRadius: 4 },
        ],
      },
      options: {
        responsive: true,
        plugins: {
          legend: { position: "bottom" },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${formatarMoeda(ctx.parsed.y)}`,
            },
          },
        },
        scales: {
          y: {
            ticks: { callback: (v) => formatarMoeda(v) },
          },
        },
      },
    });
  }

  function ligarEventosPeriodo() {
    const botoesEl = document.getElementById("periodo-botoes");
    const inicioWrap = document.getElementById("periodo-inicio-wrap");
    const fimWrap = document.getElementById("periodo-fim-wrap");
    const inicioInput = document.getElementById("periodo-inicio");
    const fimInput = document.getElementById("periodo-fim");

    botoesEl.querySelectorAll("[data-periodo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        estado.periodo = btn.dataset.periodo;
        botoesEl.querySelectorAll("[data-periodo]").forEach((b) => b.classList.toggle("active", b === btn));
        const personalizado = estado.periodo === "personalizado";
        inicioWrap.classList.toggle("hidden", !personalizado);
        fimWrap.classList.toggle("hidden", !personalizado);
        atualizarResumoPeriodo();
      });
    });

    inicioInput.addEventListener("change", (e) => {
      estado.inicioPersonalizado = e.target.value;
      if (estado.periodo === "personalizado") atualizarResumoPeriodo();
    });
    fimInput.addEventListener("change", (e) => {
      estado.fimPersonalizado = e.target.value;
      if (estado.periodo === "personalizado") atualizarResumoPeriodo();
    });
  }

  function ligarEventosRelatorio() {
    const colunas = { origem: "Origem", data: "Data", desc: "Descrição", valor: "Valor" };

    document.getElementById("btn-export-geral-pdf").addEventListener("click", (e) => {
      exportarRegistrosPDF(e.currentTarget, getRegistrosDoPeriodo(), "Relatório geral", "desc", "Descrição", "controle-financeiro-geral", rotuloPeriodoAtual());
    });
    document.getElementById("btn-export-geral-xlsx").addEventListener("click", () => {
      exportarRegistrosExcel(getRegistrosDoPeriodo(), colunas, "controle-financeiro-geral.xlsx");
    });
    document.getElementById("btn-export-geral-csv").addEventListener("click", () => {
      exportarRegistrosCSV(getRegistrosDoPeriodo(), colunas, "controle-financeiro-geral.csv");
    });
    document.getElementById("btn-imprimir-relatorio").addEventListener("click", () => imprimirRelatorio());
  }

  function rotuloPeriodoAtual() {
    const labels = { todos: "Todos os lançamentos", hoje: "Hoje", semana: "Últimos 7 dias", mes: "Mês atual", personalizado: "Período personalizado" };
    const { inicio, fim } = getIntervaloAtual();
    if (estado.periodo === "todos") return labels.todos;
    return `${labels[estado.periodo] || "Período"} (${formatarData(inicio)} até ${formatarData(fim)})`;
  }

  function imprimirRelatorio() {
    const doPeriodo = [...getRegistrosDoPeriodo()].sort((a, b) => (a.data < b.data ? -1 : 1));
    if (!doPeriodo.length) {
      toast("Não há registros no período selecionado para imprimir.", "warning");
      return;
    }
    const tFazenda = calcularTotal(doPeriodo.filter((r) => r.origem === "Fazenda Boa Vista"));
    const tLacerda = calcularTotal(doPeriodo.filter((r) => r.origem === "Lacerda"));
    const tValentina = calcularTotal(doPeriodo.filter((r) => r.origem === "Valentina"));

    let area = document.getElementById("relatorio-impressao");
    if (!area) {
      area = document.createElement("div");
      area.id = "relatorio-impressao";
      document.body.appendChild(area);
    }

    area.innerHTML = `
      <h1>Relatório Consolidado - Controle Financeiro</h1>
      <p><strong>Período:</strong> ${rotuloPeriodoAtual()}</p>
      <p><strong>Gerado em:</strong> ${new Date().toLocaleString("pt-BR")}</p>

      <table class="relatorio-resumo">
        <tr><td>Fazenda Boa Vista</td><td>${formatarMoeda(tFazenda)}</td></tr>
        <tr><td>Lacerda</td><td>${formatarMoeda(tLacerda)}</td></tr>
        <tr><td>Valentina</td><td>${formatarMoeda(tValentina)}</td></tr>
        <tr class="relatorio-total"><td>Total geral</td><td>${formatarMoeda(tFazenda + tLacerda + tValentina)}</td></tr>
      </table>

      <table class="relatorio-tabela">
        <thead>
          <tr><th>Origem</th><th>Data</th><th>Descrição</th><th>Valor</th></tr>
        </thead>
        <tbody>
          ${doPeriodo
            .map(
              (r) => `<tr><td>${r.origem}</td><td>${formatarData(r.data)}</td><td>${r.desc || "-"}</td><td>${formatarMoeda(r.valor)}</td></tr>`
            )
            .join("")}
        </tbody>
      </table>
    `;

    window.print();
  }

  ligarEventosPeriodo();
  ligarEventosRelatorio();

  unsubFazenda = escutarColecao("fazendaBoaVista", (registros) => {
    fazenda = registros;
    atualizar();
  });
  unsubLacerda = escutarColecao("lacerda", (registros) => {
    lacerda = registros;
    atualizar();
  });
  unsubValentina = escutarColecao("valentina", (registros) => {
    valentina = registros;
    atualizar();
  });

  return {
    destruir: () => {
      unsubFazenda && unsubFazenda();
      unsubLacerda && unsubLacerda();
      unsubValentina && unsubValentina();
      if (graficoMensal) {
        graficoMensal.destroy();
        graficoMensal = null;
      }
    },
  };
}
