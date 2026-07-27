// ============================================
// excel.js - Leitura e escrita de arquivos Excel/CSV
// Usa a biblioteca gratuita SheetJS (via CDN, carregada no HTML)
// ============================================

/**
 * Lê um arquivo (.xlsx, .xls, .csv) e retorna um array de objetos
 * (uma linha do arquivo = um objeto, chaves = cabeçalho da planilha).
 */
export function lerArquivoExcel(arquivo) {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = (e) => {
      try {
        const dados = new Uint8Array(e.target.result);
        const workbook = XLSX.read(dados, { type: "array" });
        const primeiraAba = workbook.SheetNames[0];
        const planilha = workbook.Sheets[primeiraAba];

        // Lê como matriz bruta primeiro, para achar a linha real do cabeçalho
        // (algumas planilhas têm uma linha de título acima do cabeçalho, ex.: "CONTROLE DE DESPESAS...")
        const matriz = XLSX.utils.sheet_to_json(planilha, { header: 1, defval: "" });
        let indiceCabecalho = matriz.findIndex((linha) =>
          linha.some((celula) => String(celula).trim().toLowerCase() === "data")
        );
        if (indiceCabecalho === -1) indiceCabecalho = 0;

        const linhas = XLSX.utils.sheet_to_json(planilha, { defval: "", range: indiceCabecalho });
        resolve(linhas);
      } catch (erro) {
        reject(erro);
      }
    };
    leitor.onerror = reject;
    leitor.readAsArrayBuffer(arquivo);
  });
}

/**
 * Gera e baixa um arquivo .xlsx a partir de um array de objetos.
 */
export function exportarParaExcel(registros, nomeArquivo = "planilha.xlsx") {
  const planilha = XLSX.utils.json_to_sheet(registros);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, planilha, "Dados");
  XLSX.writeFile(workbook, nomeArquivo);
}

/**
 * Gera e baixa um arquivo .csv a partir de um array de objetos.
 */
export function exportarParaCSV(registros, nomeArquivo = "planilha.csv") {
  const planilha = XLSX.utils.json_to_sheet(registros);
  const csv = XLSX.utils.sheet_to_csv(planilha);
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = nomeArquivo;
  link.click();
  URL.revokeObjectURL(link.href);
}
