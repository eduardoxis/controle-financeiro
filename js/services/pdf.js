import { formatarData, formatarMoeda } from "../utils/format.js";
import { calcularTotal } from "./calculations.js";

async function biblioteca() {
  try {
    return await import("https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.esm.js");
  } catch {
    throw Error("Não foi possível carregar o gerador de PDF. Confira a conexão e recarregue a página.");
  }
}

function dataHora(valor) {
  const data = valor?.toDate?.() ?? new Date(valor);
  return valor && Number.isFinite(data.getTime()) ? data.toLocaleString("pt-BR") : String(valor ?? "");
}

export function secoesBackup(categorias) {
  return Object.entries(categorias).map(([nome, { titulo, registros }]) => {
    const auditoria = nome === "auditoria";
    return {
      titulo, auditoria,
      fotos: auditoria ? [] : registros.map(r => r.dados.comprovantes),
      rotulo: nome === "fazendaBoaVista" ? "Produto / Serviço" : "Descrição",
      linhas: registros.map(({ id, dados }) => auditoria
        ? [dataHora(dados.criadoEm), dados.acao, dados.planilha || dados.colecao, dados.docId || id]
        : [formatarData(dados.data), dados.produto ?? dados.descricao, formatarMoeda(dados.valor)]),
      total: auditoria ? null : calcularTotal(registros.map(r => r.dados))
    };
  });
}

export function secaoPlanilha(registros, titulo, campo, rotulo) {
  return {
    titulo, rotulo, geral: campo === "desc", total: calcularTotal(registros),
    fotos: registros.map(r => r.comprovantes),
    linhas: registros.map(r => [
      formatarData(r.data), ...(campo === "desc" ? [r.origem] : []), r[campo], formatarMoeda(r.valor)
    ])
  };
}

// As fontes padrão do PDF usam WinAnsi. Caracteres fora da fonte ficam identificados pelo código Unicode.
function quebrar(valor, largura, fonte, tamanho) {
  const linhas = [];
  for (const paragrafo of String(valor ?? "").normalize().split(/\r?\n/)) {
    let linha = "";
    for (const palavra of paragrafo.trim().split(/\s+/)) {
      const candidata = linha ? linha + " " + palavra : palavra;
      if (fonte.widthOfTextAtSize(candidata, tamanho) <= largura) {
        linha = candidata;
        continue;
      }
      if (linha) linhas.push(linha);
      linha = "";
      let medida = 0;
      for (const letra of palavra) {
        const w = fonte.widthOfTextAtSize(letra, tamanho);
        if (medida + w > largura) {
          linhas.push(linha);
          linha = "";
          medida = 0;
        }
        medida += w;
        linha += letra;
      }
    }
    linhas.push(linha);
  }
  return linhas;
}

export async function gerarPDF(secoes, periodo = "", lib) {
  const { PDFDocument, StandardFonts, PageSizes, rgb } = lib ?? await biblioteca();
  const doc = await PDFDocument.create();
  doc.setTitle("Controle Financeiro | Relatório");
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  const letras = new Set(normal.getCharacterSet());
  const seguro = v => Array.from(String(v ?? "").normalize(), c =>
    letras.has(c.codePointAt(0)) || /\s/.test(c) ? c : "[U+" + c.codePointAt(0).toString(16).toUpperCase() + "]"
  ).join("");
  const [altura, largura] = PageSizes.A4;
  const margem = 36, area = largura - 2 * margem;
  const azul = rgb(0, .12, .32), destaque = rgb(.02, .27, .72), cinza = rgb(.29, .36, .45);
  const claro = rgb(.945, .965, .99), branco = rgb(1, 1, 1);
  const emissao = dataHora(new Date());
  let pagina, y;
  function texto(t, x, base, size = 10, font = normal, color = azul, direita = false) {
    if (direita) x -= font.widthOfTextAtSize(t, size);
    pagina.drawText(t, { x, y: base, size, font, color });
  }
  function faixa(h, color) {
    pagina.drawRectangle({ x: margem, y: y - h, width: area, height: h, color });
  }
  const anexos = [];
  let referencia = 0;
  for (const s of secoes) {
    const colunas = s.auditoria
      ? [["Data e hora", 145], ["Ação", 200], ["Planilha / Coleção", 170], ["Documento", area - 515]]
      : [["Data", 92], ...(s.geral ? [["Origem", 145]] : []),
         [s.rotulo, area - 92 - 155 - (s.geral ? 145 : 0)], ["Valor", 155, true]];
    function novaPagina() {
      pagina = doc.addPage([largura, altura]);
      y = altura - 32;
      texto("CONTROLE FINANCEIRO", margem, y, 10, negrito, destaque);
      texto("Emitido em " + emissao, largura - margem, y, 9, normal, cinza, true);
      texto(s.titulo, margem, y - 31, 21, negrito);
      const quantidade = s.linhas.length + (s.linhas.length === 1 ? " registro" : " registros");
      texto([periodo, quantidade].filter(Boolean).join("   |   "), margem, y - 51, 10, normal, cinza);
      if (!s.auditoria) {
        texto("TOTAL", largura - margem, y - 25, 9, negrito, cinza, true);
        texto(formatarMoeda(s.total), largura - margem, y - 49, 17, negrito, destaque, true);
      }
      y -= 68;
      faixa(26, azul);
      let x = margem;
      for (const [nome, w, dir] of colunas) {
        texto(nome, x + (dir ? w - 10 : 10), y - 17, 10, negrito, branco, dir);
        x += w;
      }
      y -= 26;
    }
    novaPagina();
    if (!s.linhas.length) texto("Nenhum registro nesta categoria.", margem + 10, y - 20, 10, normal, cinza);
    for (const [i, linha] of s.linhas.entries()) {
      const fotos = s.fotos?.[i];
      const valores = [...linha];
      if (Array.isArray(fotos) && fotos.length) {
        const codigo = "C" + String(++referencia).padStart(3, "0");
        valores[linha.length - 2] = "[" + codigo + "] " + (linha.at(-2) ?? "");
        fotos.forEach((src, j) => anexos.push({
          src, codigo, ordem: (j + 1) + "/" + fotos.length,
          origem: s.geral ? linha[1] : s.titulo, data: linha[0], valor: linha.at(-1)
        }));
      }
      const partes = valores.map((v, j) => quebrar(seguro(v), colunas[j][1] - 20, normal, 10));
      const n = Math.max(...partes.map(p => p.length));
      // Mantém linhas inteiras, exceto quando um único registro excede a página.
      if (y - 10 - 13 * n < 46 && y < altura - 126) novaPagina();
      for (let inicio = 0; inicio < n;) {
        const qtd = Math.min(n - inicio, Math.floor((y - 46 - 10) / 13));
        const h = 10 + qtd * 13;
        if (i % 2 === 0) faixa(h, claro);
        let x = margem;
        colunas.forEach(([, w, dir], j) => {
          partes[j].slice(inicio, inicio + qtd).forEach((t, k) =>
            texto(t, x + (dir ? w - 10 : 10), y - 15 - k * 13, 10, normal, azul, dir));
          x += w;
        });
        y -= h;
        inicio += qtd;
        if (inicio < n) novaPagina();
      }
    }
  }
  // Usa o espaço restante da última tabela quando cabe ao menos uma fileira legível.
  const intervalo = 10, rodape = 48, cabecalho = 36;
  for (let inicio = 0; inicio < anexos.length;) {
    if (y - cabecalho - rodape < 174) {
      pagina = doc.addPage([largura, altura]);
      y = altura - 32;
      texto("CONTROLE FINANCEIRO", margem, y, 10, negrito, destaque);
      texto("Emitido em " + emissao, largura - margem, y, 9, normal, cinza, true);
    }
    const disponivel = y - cabecalho - rodape;
    const limite = disponivel >= 320 ? 6 : 3;
    const lote = anexos.slice(inicio, inicio + limite);
    const linhas = lote.length > 3 ? 2 : 1;
    const colunas = Math.ceil(lote.length / linhas);
    const w = (area - intervalo * (colunas - 1)) / colunas;
    const h = (disponivel - intervalo * (linhas - 1)) / linhas;
    texto("Comprovantes", margem, y - 24, 14, negrito);
    texto((inicio + 1) + " a " + (inicio + lote.length) + " de " + anexos.length,
      largura - margem, y - 24, 9, normal, cinza, true);
    for (const [j, foto] of lote.entries()) {
      const x = margem + (j % colunas) * (w + intervalo);
      const topo = y - cabecalho - Math.floor(j / colunas) * (h + intervalo);
      pagina.drawRectangle({ x, y: topo - h, width: w, height: h, borderColor: claro, borderWidth: 1 });
      pagina.drawRectangle({ x, y: topo - 32, width: w, height: 32, color: claro });
      texto(foto.codigo + "   |   " + seguro(foto.origem), x + 8, topo - 12, 9, negrito, destaque);
      texto("Foto " + foto.ordem, x + w - 8, topo - 12, 9, normal, cinza, true);
      texto(seguro(foto.data), x + 8, topo - 25, 9);
      texto(seguro(foto.valor), x + w - 8, topo - 25, 9, negrito, azul, true);
      try {
        const tipo = /^data:image\/(jpe?g|png);base64,/i.exec(foto.src)?.[1];
        if (!tipo) throw Error("Formato inválido");
        const imagem = await (tipo.toLowerCase() === "png" ? doc.embedPng(foto.src) : doc.embedJpg(foto.src));
        const { width, height } = imagem.scaleToFit(w - 12, h - 44);
        pagina.drawImage(imagem, {
          x: x + (w - width) / 2, y: topo - 32 - (h - 32 + height) / 2, width, height
        });
      } catch {
        texto("Foto indisponível. Confira o registro.", x + 8, topo - 54, 9, normal, cinza);
      }
    }
    inicio += lote.length;
    y = rodape;
  }
  const paginas = doc.getPages();
  paginas.forEach((p, i) => {
    pagina = p;
    y = 39;
    faixa(1, claro);
    texto("Controle Financeiro   /   Uso interno", margem, 23, 9, normal, cinza);
    texto("Página " + (i + 1) + " de " + paginas.length, largura - margem, 23, 9, normal, cinza, true);
  });
  return doc.save();
}

export function baixarPDF(bytes, nome) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  link.download = nome + ".pdf";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
