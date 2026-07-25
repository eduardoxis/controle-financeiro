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
