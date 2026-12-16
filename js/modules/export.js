import { gerarPDF, baixarPDF, secaoPlanilha } from "../services/pdf.js";
// ============================================
// export.js - Exportação da planilha atual para Excel/CSV
// ============================================

import { exportarParaExcel, exportarParaCSV } from "./excel.js";
import { formatarData } from "../utils/format.js";
import { toast } from "../services/ui.js";

/**
 * Prepara os registros (formata data) e exporta para .xlsx
 */
export function exportarRegistrosExcel(registros, colunas, nomeArquivo) {
  if (!registros.length) {
    toast("Não há registros para exportar.", "warning");
    return;
  }
  const linhas = registros.map((r) => montarLinha(r, colunas));
  exportarParaExcel(linhas, nomeArquivo);
  toast("Exportação para Excel concluída!", "success");
}

/**
 * Prepara os registros (formata data) e exporta para .csv
 */
export function exportarRegistrosCSV(registros, colunas, nomeArquivo) {
  if (!registros.length) {
    toast("Não há registros para exportar.", "warning");
    return;
  }
  const linhas = registros.map((r) => montarLinha(r, colunas));
  exportarParaCSV(linhas, nomeArquivo);
  toast("Exportação para CSV concluída!", "success");
}

function montarLinha(registro, colunas) {
  const linha = {};
  for (const [campo, rotulo] of Object.entries(colunas)) {
    linha[rotulo] = campo === "data" ? formatarData(registro[campo]) : registro[campo];
  }
  return linha;
}

export async function exportarRegistrosPDF(botao, registros, titulo, campo, rotulo, nome, periodo = "") {
  if (!registros.length) return toast("Não há registros para exportar.", "warning");
  const original = botao.textContent;
  botao.disabled = true;
  botao.textContent = "Gerando PDF…";
  try {
    const secao = secaoPlanilha(registros, titulo, campo, rotulo);
    baixarPDF(await gerarPDF([secao], periodo), nome);
    toast("Download do PDF solicitado.", "success");
  } catch (erro) {
    toast(erro.message || "Falha ao gerar o PDF.", "error");
  } finally {
    botao.disabled = false;
    botao.textContent = original;
  }
}
