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
