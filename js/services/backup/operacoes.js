import { db, app, auth } from '../../firebase/firebase.js';
import * as sdk from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js';
import { EmailAuthProvider, reauthenticateWithCredential } from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js';
import { CATEGORIAS, codificar, canonico, hash, validar } from './formato.js';
import { montarExcel } from './excel.js';
import { gerarPDF, secoesBackup, baixarPDF } from '../pdf.js';

export async function exportarPDF(nomes, progresso) {
  const { categorias, quantidades, total } = await consultarCategorias(nomes, progresso);
  progresso({etapa:'Montando o PDF', processados:total, total});
  const bytes = await gerarPDF(secoesBackup(categorias));
  baixarPDF(bytes, 'financeiro-' + new Date().toISOString().replace(/[:.]/g, '-'));
  return quantidades;
}

export async function exportarExcel(nomes, progresso) {
  if (!globalThis.XLSX) throw Error('A biblioteca Excel não carregou. Confira a conexão e recarregue a página.');
  const { categorias, quantidades, total } = await consultarCategorias(nomes, progresso);
  progresso({etapa:'Montando as abas do Excel',processados:total,total});
  return baixarExcel(categorias, quantidades, total, progresso);
}

async function consultarCategorias(nomes, progresso) {
  await administrador();
  if (!nomes.length || nomes.some(n=>!Object.hasOwn(CATEGORIAS,n))) throw Error('Selecione categorias válidas.');
  const dados={}, quantidades={};
  for (const nome of nomes) {
    dados[nome]=await ler(nome,progresso);
    dados[nome].forEach(r=>codificar(r.dados,sdk));
    quantidades[nome]=dados[nome].length;
  }
  const total=Object.values(quantidades).reduce((a,b)=>a+b,0);
  const categorias = Object.fromEntries(Object.entries(dados).map(([nome,registros])=>[nome,{titulo:nome==='auditoria'?'Auditoria':CATEGORIAS[nome],registros}]));
  return { categorias, quantidades, total };
}

function baixarExcel(categorias, quantidades, total, progresso) {
  const wb = montarExcel(categorias, globalThis.XLSX);
  // Confere a quantidade gravada em cada aba antes de disponibilizar o arquivo.
  for (const nome of Object.keys(categorias)) {
    const titulo=categorias[nome].titulo.slice(0,31);
    const linhas=globalThis.XLSX.utils.sheet_to_json(wb.Sheets[titulo],{header:1,blankrows:false});
    if(linhas.length-1!==quantidades[nome])throw Error('A conferência de registros do Excel falhou. Nenhum arquivo foi baixado.');
  }
  progresso({etapa:'Preparando o download do Excel',processados:total,total});
  const bytes=globalThis.XLSX.write(wb,{bookType:'xlsx',type:'array',compression:true});
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const link=document.createElement('a');
  link.href=url;link.download='financeiro-'+new Date().toISOString().replace(/[:.]/g,'-')+'.xlsx';
  link.textContent='Baixar Excel preparado';link.className='btn btn-primary';
  // Um link visível permite repetir o download caso o navegador bloqueie o clique automático.
  const antigo=document.querySelector('[data-download-excel]');
  if(antigo){URL.revokeObjectURL(antigo.href);antigo.remove();}
  link.dataset.downloadExcel='true';document.querySelector('[data-status]').after(link);
  link.click();
  return quantidades;
}
export { CATEGORIAS };
const controle = sdk.doc(db,'backupControle','operacao');
export async function comPrazo(promessa, etapa, prazo=30000) {
  let timer;
  try { return await Promise.race([promessa,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tempo limite em '+etapa+'. Confira a conexão e tente novamente. Nenhum arquivo incompleto foi baixado.')),prazo);})]); }
  finally { clearTimeout(timer); }
}
export async function administrador() {
  const user = auth.currentUser;
  if (!user) throw Error('Entre novamente como administrador.');
  const perfil = await comPrazo(sdk.getDocFromServer(sdk.doc(db,'users',user.uid)),'verificação do administrador');
  if (perfil.data()?.cargo !== 'adm') throw Error('Permissão administrativa necessária.');
  return user;
}
export async function reautenticar(senha) {
  const user = await administrador();
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email,senha));
}
export async function ler(nome, progresso = ()=>{}) {
  if (!Object.hasOwn(CATEGORIAS,nome)) throw Error('Categoria não autorizada.');
  let cursor; const registros=[];
  while(true) {
    const partes=[sdk.orderBy(sdk.documentId()),sdk.limit(200)];
    if(cursor) partes.push(sdk.startAfter(cursor));
    progresso({etapa:'Consultando '+CATEGORIAS[nome]+' no servidor',processados:registros.length,total:null});
    const pagina=await comPrazo(sdk.getDocsFromServer(sdk.query(sdk.collection(db,nome),...partes)),'leitura de '+CATEGORIAS[nome]);
    registros.push(...pagina.docs.map(d=>({id:d.id,dados:d.data()})));
    progresso({etapa:'Lendo '+CATEGORIAS[nome],processados:registros.length,total:null});
    if(pagina.size<200) break;
    cursor=pagina.docs.at(-1);
  }
  return registros;
}
export async function gerar(nomes, progresso) {
  await administrador();
  if (!nomes.length || nomes.some(n=>!Object.hasOwn(CATEGORIAS,n))) throw Error('Selecione categorias válidas.');
  const colecoes={},quantidades={};
  for(const nome of nomes) {
    const registros=await ler(nome,progresso);
    colecoes[nome]=registros.map(r=>({id:r.id,dados:codificar(r.dados,sdk)}));
    quantidades[nome]=registros.length;
  }
  const arquivo={formato:'controle-financeiro',versao:2,versaoSistema:null,origem:'Controle Financeiro / Firestore',projeto:app.options.projectId,criadoEm:new Date().toISOString(),quantidades,colecoes};
  arquivo.integridade=await hash(arquivo);
  if (new TextEncoder().encode(JSON.stringify(arquivo,null,2)).length > 20*1024*1024) throw Error('O backup ultrapassa 20 MB. Selecione menos categorias; este volume requer uma estratégia fora do navegador.');
  await validar(arquivo,app.options.projectId,sdk,db);
  return arquivo;
}
export function baixar(dados,prefixo='backup-sistema') {
  const blob=new Blob([JSON.stringify(dados,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url;a.download=prefixo+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export async function analisar(file) {
  await administrador();
  if(file.size>20*1024*1024) throw Error('O limite de restauração pelo navegador é 20 MB.');
  let arquivo;try {arquivo=JSON.parse(await file.text());} catch {throw Error('O arquivo não contém JSON válido.');}
  const dados=await validar(arquivo,app.options.projectId,sdk,db);
  return {arquivo,dados};
}
export async function planejar(dados,nomes,modo,sobrescrever,progresso) {
  await administrador();
  const plano=[];
  for(const nome of nomes) {
    if(nome==='auditoria' || !Object.hasOwn(CATEGORIAS,nome) || !dados[nome]) throw Error('Categoria não restaurável.');
    const atuais=new Map((await ler(nome,progresso)).map(r=>[r.id,r.dados]));
    for(const item of dados[nome]) {
      const antes=atuais.get(item.id);atuais.delete(item.id);
      const igual=antes && canonico(codificar(antes,sdk))===canonico(codificar(item.dados,sdk));
      plano.push({nome,id:item.id,antes:antes||null,depois:item.dados,acao:!antes?'criar':igual||(!sobrescrever&&modo==='mesclar')?'ignorar':'atualizar'});
    }
    if(modo==='substituir') for(const [id,antes] of atuais) plano.push({nome,id,antes,depois:null,acao:'excluir'});
  }
  // Referências documentais devem existir no plano ou no banco atual antes da escrita.
  const referencias=new Set();
  function visitar(v) {if(v instanceof sdk.DocumentReference) referencias.add(v.path); else if(Array.isArray(v)) v.forEach(visitar); else if(v && Object.getPrototypeOf(v)===Object.prototype) Object.values(v).forEach(visitar);}
  plano.filter(p=>p.acao!=='excluir').forEach(p=>visitar(p.depois));
  for(const path of referencias) {
    const item=plano.find(p=>p.nome+'/'+p.id===path);
    if(item?.acao==='excluir' || (!item && !(await sdk.getDocFromServer(sdk.doc(db,path))).exists())) throw Error('Referência sem destino: '+path);
  }
  return plano;
}
export function resumo(plano) {return plano.reduce((r,p)=>(r[p.acao]++,r),{criar:0,atualizar:0,ignorar:0,excluir:0});}
export async function iniciarHistorico(tipo,categorias) {
  const u=await administrador();
  const ref=await sdk.addDoc(sdk.collection(db,'backupHistorico'),{tipo,categorias,uid:u.uid,status:'Em andamento',inicio:new Date().toISOString(),processados:0});
  return ref;
}
export async function finalizar(ref,relatorio) {await sdk.updateDoc(ref,{...relatorio,fim:new Date().toISOString()});}
export async function historico() {
  await administrador();let cursor;const tudo=[];
  while(true) {
    const args=[sdk.orderBy('inicio','desc'),sdk.limit(100)];if(cursor)args.push(sdk.startAfter(cursor));
    const page=await comPrazo(sdk.getDocsFromServer(sdk.query(sdk.collection(db,'backupHistorico'),...args)),'consulta do histórico');
    tudo.push(...page.docs.map(d=>({id:d.id,...d.data()})));if(page.size<100)break;cursor=page.docs.at(-1);
  }
  return tudo;
}
export async function preferencia(dias) {
  const u=await administrador();const ref=sdk.doc(db,'backupPreferencias',u.uid);
  if(dias!==undefined) await sdk.setDoc(ref,{dias:Number(dias)});
  return (await sdk.getDocFromServer(ref)).data()?.dias ?? 15;
}
export async function restaurar(plano,progresso,relatorio) {
  const user=await administrador(), dono=crypto.randomUUID();
  const expira=()=>Date.now()+120000;
  await sdk.runTransaction(db,async t=>{const s=await t.get(controle);if(s.data()?.expira>Date.now())throw Error('Outra restauração está em andamento. Aguarde.');t.set(controle,{dono,uid:user.uid,expira:expira()});});
  try {
    for(const p of plano) {
      relatorio.etapa=p.nome+'/'+p.id;
      if(p.acao==='ignorar') relatorio.ignorados++;
      else {
        await sdk.runTransaction(db,async t=>{
          const trava=await t.get(controle), ref=sdk.doc(db,p.nome,p.id), atual=await t.get(ref);
          if(trava.data()?.dono!==dono || trava.data()?.expira<Date.now())throw Error('A operação perdeu a trava. Gere uma nova prévia.');
          const antes=atual.exists()?atual.data():null;
          if(canonico(antes?codificar(antes,sdk):null)!==canonico(p.antes?codificar(p.antes,sdk):null))throw Error('Um registro mudou após a prévia. Gere um novo plano.');
          if(p.acao==='excluir')t.delete(ref);else t.set(ref,p.depois);
          t.update(controle,{expira:expira()});
        });
        relatorio[{criar:'criados',atualizar:'atualizados',excluir:'excluidos'}[p.acao]]++;
        const confira=await sdk.getDocFromServer(sdk.doc(db,p.nome,p.id));
        if(p.acao==='excluir'?confira.exists():!confira.exists()||canonico(codificar(confira.data(),sdk))!==canonico(codificar(p.depois,sdk)))throw Error('A conferência após gravação divergiu.');
      }
      relatorio.processados++;progresso({etapa:relatorio.etapa,processados:relatorio.processados,total:plano.length});
    }
  } finally {
    await sdk.runTransaction(db,async t=>{const s=await t.get(controle);if(s.data()?.dono===dono)t.delete(controle);}).catch(()=>{});
  }
}

