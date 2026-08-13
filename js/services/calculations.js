// ============================================
// calculations.js - Cálculos financeiros (totais em tempo real)
// ============================================

/**
 * Soma o campo "valor" de uma lista de registros.
 */
export function calcularTotal(registros = []) {
  return registros.reduce((soma, r) => soma + (Number(r.valor) || 0), 0);
}

/**
 * Filtra registros por texto (produto/descrição), data e valor.
 */
export function filtrarRegistros(registros, { texto = "", data = "", valor = "" } = {}) {
  return registros.filter((r) => {
    const campoTexto = (r.produto || r.descricao || "").toLowerCase();
    const bateTexto = !texto || campoTexto.includes(texto.toLowerCase());
    const bateData = !data || r.data === data;
    const bateValor = !valor || String(r.valor) === String(valor);
    return bateTexto && bateData && bateValor;
  });
}

/**
 * Ordena registros por campo (data | valor), em ordem asc/desc.
 */
export function ordenarRegistros(registros, campo = "data", direcao = "desc") {
  const copia = [...registros];
  copia.sort((a, b) => {
    let va = a[campo];
    let vb = b[campo];
    if (campo === "valor") {
      va = Number(va) || 0;
      vb = Number(vb) || 0;
    }
    if (va < vb) return direcao === "asc" ? -1 : 1;
    if (va > vb) return direcao === "asc" ? 1 : -1;
    return 0;
  });
  return copia;
}

/**
 * Pagina uma lista de registros.
 */
export function paginar(registros, paginaAtual = 1, itensPorPagina = 10) {
  const inicio = (paginaAtual - 1) * itensPorPagina;
  return registros.slice(inicio, inicio + itensPorPagina);
}

export function totalPaginas(registros, itensPorPagina = 10) {
  return Math.max(1, Math.ceil(registros.length / itensPorPagina));
}

/**
 * Filtra registros cuja data (yyyy-mm-dd) está dentro do intervalo [inicio, fim] (inclusivo).
 * Se inicio/fim forem vazios, não filtra por aquele limite.
 */
export function filtrarPorPeriodo(registros, inicioISO = "", fimISO = "") {
  if (!inicioISO && !fimISO) return registros;
  return registros.filter((r) => {
    const data = r.data || "";
    if (inicioISO && data < inicioISO) return false;
    if (fimISO && data > fimISO) return false;
    return true;
  });
}

/**
 * Calcula o intervalo [inicio, fim] em ISO (yyyy-mm-dd) para um período pré-definido.
 * periodo: "todos" | "hoje" | "semana" | "mes" | "personalizado"
 */
export function calcularIntervaloPeriodo(periodo, personalizado = {}) {
  const hoje = new Date();
  const paraISO = (d) => {
    const ano = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, "0");
    const dia = String(d.getDate()).padStart(2, "0");
    return `${ano}-${mes}-${dia}`;
  };

  if (periodo === "todos") {
    return { inicio: "", fim: "" };
  }
  if (periodo === "hoje") {
    const iso = paraISO(hoje);
    return { inicio: iso, fim: iso };
  }
  if (periodo === "semana") {
    const inicioSemana = new Date(hoje);
    inicioSemana.setDate(hoje.getDate() - 6);
    return { inicio: paraISO(inicioSemana), fim: paraISO(hoje) };
  }
  if (periodo === "mes") {
    const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    const fimMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0);
    return { inicio: paraISO(inicioMes), fim: paraISO(fimMes) };
  }
  // personalizado
  return { inicio: personalizado.inicio || "", fim: personalizado.fim || "" };
}
