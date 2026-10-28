// Planilhas de consulta: valores numéricos continuam números e datas ISO são exibidas em pt-BR.
const ROTULOS={data:'Data',produto:'Produto / Serviço',descricao:'Descrição',valor:'Valor',criadoPor:'Criado por',criadoEm:'Criado em',comprovantes:'Comprovantes',id:'ID original'};
export function montarExcel(colecoes,XLSX) {
  const wb=XLSX.utils.book_new();
  const resumo=[['Categoria','Registros','Total financeiro']];
  for(const [nome,{titulo,registros}] of Object.entries(colecoes)) {
    const preferidos=nome==='auditoria'?['id','criadoEm','acao','planilha','colecao','docId']:['data',nome==='fazendaBoaVista'?'produto':'descricao','valor','id','criadoPor','criadoEm'];
    const campos=[...new Set([...preferidos,...registros.flatMap(r=>Object.keys(r.dados))])];
    function celula(v){if(v==null)return '';if(typeof v==='number'){if(!Number.isFinite(v))throw Error('Valor numérico inválido.');return v;}if(typeof v==='boolean')return v;if(typeof v==='string')return v;if(typeof v.toDate==='function')return v.toDate().toISOString();if(typeof v.toBase64==='function')return v.toBase64();if(typeof v.path==='string')return v.path;return JSON.stringify(v);}
    const linhas=registros.map(r=>campos.map(c=>c==='id'?r.id:c==='data'&&/^\d{4}-\d{2}-\d{2}$/.test(r.dados[c])?r.dados[c].split('-').reverse().join('/'):celula(r.dados[c])));
    // Excel limita o tamanho de uma célula. Falhar é preferível a truncar dados silenciosamente.
    if(linhas.some(l=>l.some(v=>typeof v==='string'&&v.length>32767)))throw Error('Um campo excede o limite de célula do Excel. Use o backup JSON para preservar o conteúdo completo.');
    if(linhas.length>1048575)throw Error('Quantidade de registros excede o limite de uma aba Excel. Use JSON.');
    const ws=XLSX.utils.aoa_to_sheet([campos.map(c=>ROTULOS[c]||c),...linhas]);
    ws['!cols']=campos.map(c=>({wch:c==='valor'?18:c==='data'?14:30}));
    ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:linhas.length,c:campos.length-1}})};
    const indice=campos.indexOf('valor');
    if(indice>=0)for(let i=1;i<=linhas.length;i++){const cell=ws[XLSX.utils.encode_cell({r:i,c:indice})];if(cell?.t==='n')cell.z='"R$" #,##0.00';}
    XLSX.utils.book_append_sheet(wb,ws,titulo.slice(0,31));
    resumo.push([titulo,registros.length,nome==='auditoria'?'':registros.reduce((s,r)=>s+(typeof r.dados.valor==='number'?r.dados.valor:0),0)]);
  }
  if(resumo.length===1)throw Error('Selecione ao menos uma categoria.');
  const ws=XLSX.utils.aoa_to_sheet(resumo);ws['!cols']=[{wch:40},{wch:18},{wch:22}];XLSX.utils.book_append_sheet(wb,ws,'Resumo');
  return wb;
}
