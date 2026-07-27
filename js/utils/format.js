// ============================================
// format.js - Funções de formatação (moeda, data)
// ============================================

/**
 * Formata um número para moeda brasileira (R$ 0,00).
 */
export function formatarMoeda(valor) {
  const numero = Number(valor) || 0;
  return numero.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

/**
 * Converte texto digitado (ex: "1234,56" ou "1234.56") para número.
 */
export function parseValorMoeda(texto) {
  if (typeof texto === "number") return texto;
  const limpo = String(texto)
    .replace(/[^\d,.-]/g, "")
    .replace(/\.(?=\d{3},)/g, "") // remove separador de milhar
    .replace(",", ".");
  return parseFloat(limpo) || 0;
}

/**
 * Formata data ISO (yyyy-mm-dd) para dd/mm/aaaa.
 */
export function formatarData(dataISO) {
  if (!dataISO) return "-";
  const [ano, mes, dia] = dataISO.split("-");
  if (!ano || !mes || !dia) return dataISO;
  return `${dia}/${mes}/${ano}`;
}

/**
 * Converte dd/mm/aaaa para yyyy-mm-dd (usado ao importar Excel).
 */
export function paraDataISO(dataBR) {
  if (!dataBR && dataBR !== 0) return "";

  // Data já veio como objeto Date (Excel formatado como data)
  if (dataBR instanceof Date && !isNaN(dataBR)) {
    const ano = dataBR.getFullYear();
    const mes = String(dataBR.getMonth() + 1).padStart(2, "0");
    const dia = String(dataBR.getDate()).padStart(2, "0");
    return `${ano}-${mes}-${dia}`;
  }

  // Data veio como número serial do Excel (ex.: 45678)
  if (typeof dataBR === "number") {
    const dataConvertida = new Date(Math.round((dataBR - 25569) * 86400 * 1000));
    if (!isNaN(dataConvertida)) {
      const ano = dataConvertida.getUTCFullYear();
      const mes = String(dataConvertida.getUTCMonth() + 1).padStart(2, "0");
      const dia = String(dataConvertida.getUTCDate()).padStart(2, "0");
      return `${ano}-${mes}-${dia}`;
    }
    return "";
  }

  const texto = String(dataBR).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto; // já está em ISO
  const partes = texto.split(/[\/\-]/);
  if (partes.length !== 3) return "";
  const [dia, mes, ano] = partes;
  if (!dia || !mes || !ano) return "";
  return `${ano.length === 4 ? ano : "20" + ano}-${mes.padStart(2, "0")}-${dia.padStart(2, "0")}`;
}

/**
 * Retorna a data de hoje no formato yyyy-mm-dd (para preencher inputs type=date).
 */
export function hojeISO() {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, "0");
  const dia = String(hoje.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

/**
 * Gera as iniciais de um nome para o avatar (ex: "Carlos Eduardo" -> "CE").
 */
export function iniciais(nome = "") {
  return nome
    .trim()
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}
