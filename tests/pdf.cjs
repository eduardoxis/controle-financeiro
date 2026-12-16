// Node 22+ com pdf-lib@1.17.1 disponível no ambiente de teste.
const assert = require("node:assert/strict");
const lib = require("pdf-lib");
const { gerarPDF, secaoPlanilha, secoesBackup } = require("../js/services/pdf.js");

(async () => {
  const dados = Array.from({length: 62}, (_, i) => ({
    data: "2026-12-16", origem: "Fazenda Boa Vista", valor: 12.5,
    desc: "Manutenção e serviços agrícolas " + (i + 1)
  }));
  const geral = secaoPlanilha(dados, "Relatório geral", "desc", "Descrição");
  assert.equal(geral.total, 775);
  assert.equal(geral.linhas[0][0], "16/12/2026");
  assert.equal(geral.linhas[0][1], "Fazenda Boa Vista");
  assert.match(geral.linhas[0][3], /R\$\s12,50/);
  const categorias = secoesBackup({
    lacerda: { titulo: "Lacerda", registros: [] },
    valentina: { titulo: "Valentina", registros: [
      {dados: {data: "2026-12-15", descricao: "A".repeat(5000) + " fim", valor: -10}}
    ] },
    auditoria: { titulo: "Auditoria", registros: [
      {id: "teste", dados: {acao: "Edição", criadoEm: {toDate: () => new Date()}, planilha: "Lacerda"}}
    ] }
  });
  assert.equal(categorias[1].total, -10);
  assert.equal(categorias[2].total, null);
  assert.equal(categorias[2].linhas[0][3], "teste");
  const bytes = await gerarPDF([geral, ...categorias], "Mês atual", lib);
  const pdf = await lib.PDFDocument.load(bytes);
  assert.ok(pdf.getPageCount() >= 7);
  for (const pagina of pdf.getPages()) {
    assert.deepEqual([pagina.getHeight(), pagina.getWidth()], lib.PageSizes.A4);
  }
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const registro = { ...dados[0], comprovantes: Array(6).fill(png) };
  const comFotos = secaoPlanilha([registro], "Relatório geral", "desc", "Descrição");
  const ler = async secoes => lib.PDFDocument.load(await gerarPDF(secoes, "", lib));
  const imagens = pagina => pagina.node.Resources().lookup(lib.PDFName.of("XObject")).keys().length;
  const compacto = await ler([comFotos]);
  assert.equal(compacto.getPageCount(), 1);
  assert.equal(imagens(compacto.getPage(0)), 6);
  const backup = secoesBackup({ lacerda: { titulo: "Lacerda", registros: [
    { dados: { ...registro, descricao: "Teste", comprovantes: ["invalida", png, ...registro.comprovantes] } }
  ] } });
  const varios = await ler(backup);
  assert.equal(varios.getPageCount(), 2);
  assert.equal(imagens(varios.getPage(0)), 5);
  assert.equal(imagens(varios.getPage(1)), 2);
  if (process.argv[2]) require("fs").writeFileSync(process.argv[2], bytes);
  console.log("PDF validado em A4 paisagem, " + pdf.getPageCount() + " páginas.");
})();
