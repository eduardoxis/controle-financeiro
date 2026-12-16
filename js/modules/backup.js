import * as servico from '../services/backup/operacoes.js';
import { abrirModal, fecharModal, confirmar } from '../services/ui.js';
const rotulo = nomes => nomes.map(n=>servico.CATEGORIAS[n]).join(', ');
const data = valor => new Date(valor).toLocaleString('pt-BR');
export function iniciarBackup(usuario) {
  const container=document.getElementById('backup-container');
  if(usuario.perfil?.cargo!=='adm'){container.textContent='Acesso restrito ao administrador.';return {destruir(){}};}
  container.innerHTML=`<div class="page-header"><h1>Backup e Restauração</h1><p>Proteja as informações do sistema, crie cópias de segurança e restaure seus dados quando necessário.</p></div>
  <p class="backup-aviso">Os arquivos ficam no seu computador e podem conter dados confidenciais. O histórico guarda somente metadados. Contas e senhas do Firebase Authentication não são exportadas.</p>
  <div class="backup-indicadores" data-indicadores></div><div role="status" data-lembrete></div>
  <div class="backup-grid"><section class="card"><h2>Criar backup</h2><p>Gere uma cópia de segurança das informações do sistema para armazenar em um local seguro.</p>
  <div class="field"><label for="backup-tipo">Dados para backup</label><select class="input" id="backup-tipo"><option value="completo">Backup completo</option><option value="personalizado">Backup personalizado</option></select></div>
  <fieldset data-categorias><legend>Categorias</legend><label><input type="checkbox" data-todos checked> Selecionar todos</label>${Object.entries(servico.CATEGORIAS).map(([nome,titulo])=>`<label><input type="checkbox" value="${nome}" checked data-categoria> ${titulo}</label>`).join('')}</fieldset>
  <p data-resumo></p><button class="btn btn-primary" data-criar>Criar backup agora</button> <button class="btn btn-secondary" data-excel>Exportar Excel com dados</button><button class="btn btn-secondary" data-pdf>Baixar PDF</button><p>Excel e PDF são para consulta. O PDF mostra os lançamentos por categoria e os dados principais da auditoria. Para restauração completa, utilize o backup JSON.</p></section>
  <section class="card"><h2>Restaurar backup</h2><p>Recupere informações do sistema a partir de um arquivo de backup criado anteriormente.</p>
  <label class="field" for="backup-arquivo">Selecionar arquivo de backup<input id="backup-arquivo" type="file" accept=".json,application/json"></label>
  <div data-previa></div><div data-opcoes hidden><fieldset data-restaurar-categorias><legend>Categorias para restaurar</legend></fieldset>
  <label class="field">Modo de restauração<select class="input" data-modo><option value="mesclar">Mesclar dados</option><option value="substituir">Substituir dados</option></select></label>
  <p>Mesclar preserva os registros fora do arquivo. Por padrão, também preserva os IDs já existentes.</p>
  <label><input type="checkbox" data-sobrescrever> Autorizo atualizar os registros com IDs já existentes.</label>
  <p class="backup-aviso" data-perigo hidden>Substituir exclui os registros fora do arquivo nas categorias selecionadas. Exige reautenticação e backup preventivo. A operação não é atômica entre documentos.</p>
  <button class="btn btn-secondary" data-cancelar>Cancelar</button> <button class="btn btn-primary" data-planejar>Continuar restauração</button></div></section></div>
  <section class="card mt-16"><h2>Resultado da operação</h2><p role="status" aria-live="polite" data-status>Aguardando operação.</p><button class="btn btn-secondary" data-relatorio disabled>Baixar relatório</button></section>
  <section class="card mt-16" id="backup-historico"><h2>Histórico de backups</h2><p>Operações interrompidas por fechamento do navegador podem permanecer em andamento. Os arquivos não são armazenados na nuvem.</p>
  <div class="backup-filtros"><label>Data<input class="input" type="date" data-data></label><label>Tipo<select class="input" data-tipo-filtro><option value="">Todos</option><option>Completo</option><option>Personalizado</option><option>Restauração</option><option>Preventivo</option></select></label><label>Status<select class="input" data-status-filtro><option value="">Todos</option><option>Concluído</option><option>Em andamento</option><option>Falhou</option><option>Concluído com avisos</option></select></label></div><div data-historico></div></section>
  <section class="card mt-16"><h2>Preferências de backup</h2><label>Lembrete no painel administrativo<select class="input" data-dias><option value="0">Desativados</option><option value="7">A cada 7 dias</option><option value="15">A cada 15 dias</option><option value="30">A cada 30 dias</option></select></label><button class="btn btn-secondary mt-16" data-salvar>Salvar preferências</button><p>Geração manual e lembretes ao acessar o painel. Não há backup automático em segundo plano.</p></section>`;
  const q=s=>container.querySelector(s), todos=s=>[...container.querySelectorAll(s)];
  let ocupado=false, ativo=true, eventos=[],selecionado=null,ultimoRelatorio=null,modal=null;
  function erro(e){return e.code==='permission-denied'?'Permissão negada. Publique as regras atualizadas e confirme seu perfil de administrador.':e.code==='resource-exhausted'?'Quota do Firebase atingida. Aguarde antes de continuar.':e.message||'Falha de conexão. Tente novamente.';}
  function status(t){if(ativo)q('[data-status]').textContent=t;}
  const categorias=()=>q('#backup-tipo').value==='completo'?Object.keys(servico.CATEGORIAS):todos('[data-categoria]:checked').map(x=>x.value);
  function resumoSelecao(){q('[data-resumo]').textContent='Selecionado: '+(rotulo(categorias())||'nenhuma categoria');todos('[data-categoria], [data-todos]').forEach(x=>x.disabled=q('#backup-tipo').value==='completo');}
  q('#backup-tipo').onchange=resumoSelecao;
  q('[data-todos]').onchange=e=>{todos('[data-categoria]').forEach(x=>x.checked=e.target.checked);resumoSelecao();};
  todos('[data-categoria]').forEach(x=>x.onchange=()=>{q('[data-todos]').checked=todos('[data-categoria]').every(x=>x.checked);resumoSelecao();});resumoSelecao();
  function renderHistorico(){
    const itens=eventos.filter(e=>(!q('[data-data]').value||e.inicio.slice(0,10)===q('[data-data]').value)&&(!q('[data-tipo-filtro]').value||e.tipo===q('[data-tipo-filtro]').value)&&(!q('[data-status-filtro]').value||e.status===q('[data-status-filtro]').value));
    const alvo=q('[data-historico]');alvo.replaceChildren();
    if(!itens.length){alvo.textContent='Nenhuma operação encontrada.';return;}
    const tabela=document.createElement('table');tabela.className='data-table backup-tabela';tabela.innerHTML='<thead><tr><th>Data e hora</th><th>Tipo</th><th>Registros</th><th>Responsável</th><th>Status</th><th>Ações</th></tr></thead>';
    const body=document.createElement('tbody');
    itens.forEach(e=>{const linha=document.createElement('tr');[data(e.inicio),e.tipo,e.processados??0,e.uid===usuario.uid?'Você':'Administrador',e.status].forEach((v,i)=>{const td=document.createElement('td');td.dataset.label=['Data e hora','Tipo','Registros','Responsável','Status'][i];td.textContent=v;linha.appendChild(td);});const td=document.createElement('td'),b=document.createElement('button');b.className='btn btn-secondary btn-sm';b.textContent='Detalhes';b.onclick=()=>{const m=abrirModal('<div class="modal-body"><h3>Detalhes da operação</h3><pre class="backup-detalhes"></pre><button class="btn btn-secondary">Fechar</button></div>');m.querySelector('pre').textContent=JSON.stringify(e,null,2);m.querySelector('button').onclick=()=>fecharModal(m);};td.appendChild(b);linha.appendChild(td);body.appendChild(linha);});tabela.appendChild(body);alvo.appendChild(tabela);
  }
  async function atualizar(){
    try{eventos=await servico.historico();if(!ativo)return;renderHistorico();const ultimo=eventos.find(e=>['Completo','Personalizado','Preventivo'].includes(e.tipo)&&['Concluído','Concluído com avisos'].includes(e.status));
      const indicador=q('[data-indicadores]');indicador.replaceChildren();
      [['Último backup',ultimo?data(ultimo.inicio)+' · '+(ultimo.uid===usuario.uid?'Você':'Administrador'):'Nenhum backup registrado'],['Total de registros',ultimo?.processados??'—'],['Status do backup',eventos[0]?.status??'Nenhuma operação'],['Histórico',eventos.length+' operações']].forEach(([titulo,valor])=>{const c=document.createElement('div');c.className='card';const h=document.createElement('h3'),p=document.createElement('p');h.textContent=titulo;p.textContent=valor;c.append(h,p);indicador.appendChild(c);});
      const dias=await servico.preferencia();if(!ativo)return;q('[data-dias]').value=String(dias);const aviso=q('[data-lembrete]');aviso.replaceChildren();if(dias&&(!ultimo||Date.now()-Date.parse(ultimo.inicio)>dias*86400000)){aviso.className='backup-aviso';aviso.textContent=ultimo?'Seu último backup ultrapassou o prazo de '+dias+' dias.':'Você ainda não possui um backup registrado.';const b=document.createElement('button');b.className='btn btn-secondary';b.textContent='Fazer backup agora';b.onclick=()=>q('[data-criar]').click();aviso.appendChild(b);}
    }catch(e){status(erro(e));}
  }
  todos('[data-data], [data-tipo-filtro], [data-status-filtro]').forEach(x=>x.onchange=renderHistorico);
  function progresso(p){if(!modal)return;modal.querySelector('[data-etapa]').textContent=p.etapa;const bar=modal.querySelector('progress');if(p.total===null){bar.removeAttribute('value');modal.querySelector('[data-numeros]').textContent=p.processados+' registros lidos; total em levantamento.';}else{bar.max=Math.max(1,p.total);bar.value=p.processados;modal.querySelector('[data-numeros]').textContent=p.processados+'/'+p.total+' · '+Math.round(p.processados/Math.max(1,p.total)*100)+'%';}}
  const impedirSaida=e=>{e.preventDefault();e.returnValue='';};
  async function executar(titulo,acao){if(ocupado)return;ocupado=true;container.inert=true;window.addEventListener('beforeunload',impedirSaida);modal=abrirModal('<div class="modal-body"><h3></h3><p data-etapa>Preparando…</p><progress max="1" style="width:100%"></progress><p data-numeros></p><p>Aguarde a conclusão antes de fechar esta página.</p></div>');modal.addEventListener('click',e=>{if(e.target===modal)e.stopImmediatePropagation();},true);document.querySelector('.sidebar').inert=true;modal.querySelector('h3').textContent=titulo;modal.style.pointerEvents='auto';
    try{await acao();}catch(e){status(erro(e));}finally{fecharModal(modal);modal=null;ocupado=false;container.inert=false;document.querySelector('.sidebar').inert=false;window.removeEventListener('beforeunload',impedirSaida);await atualizar();}}
  async function exportar(nomes,tipo){const ref=await servico.iniciarHistorico(tipo,nomes);try{const arq=await servico.gerar(nomes,progresso);servico.baixar(arq);const total=Object.values(arq.quantidades).reduce((a,b)=>a+b,0);await servico.finalizar(ref,{status:'Concluído',processados:total,quantidades:arq.quantidades,integridade:arq.integridade});return arq;}catch(e){await servico.finalizar(ref,{status:'Falhou',erro:erro(e)}).catch(()=>{});throw e;}}
  q('[data-criar]').onclick=()=>executar('Criando backup',async()=>{const arq=await exportar(categorias(),q('#backup-tipo').value==='completo'?'Completo':'Personalizado');status('Arquivo validado e download solicitado. Confira na pasta de downloads. SHA-256: '+arq.integridade);});
  q('#backup-arquivo').onchange=()=>executar('Analisando arquivo',async()=>{selecionado=null;q('[data-opcoes]').hidden=true;const f=q('#backup-arquivo').files[0];if(!f)return;selecionado=await servico.analisar(f);q('[data-previa]').textContent='Arquivo válido: '+f.name+' · '+data(selecionado.arquivo.criadoEm)+' · '+Object.entries(selecionado.arquivo.quantidades).map(([n,c])=>servico.CATEGORIAS[n]+': '+c).join('; ');q('[data-restaurar-categorias]').innerHTML='<legend>Categorias para restaurar</legend>'+Object.keys(selecionado.dados).filter(n=>n!=='auditoria').map(n=>`<label><input type="checkbox" data-restaurar value="${n}" checked> ${servico.CATEGORIAS[n]}</label>`).join('');q('[data-opcoes]').hidden=false;status('Validação concluída. Confira o conteúdo antes de continuar.');});
  q('[data-cancelar]').onclick=()=>{selecionado=null;q('#backup-arquivo').value='';q('[data-opcoes]').hidden=true;q('[data-previa]').textContent='Seleção cancelada.';};
  q('[data-modo]').onchange=()=>q('[data-perigo]').hidden=q('[data-modo]').value!=='substituir';
  async function confirmarSubstituicao(){return new Promise(resolve=>{const m=abrirModal('<div class="modal-body"><h3>Confirmar substituição</h3><p>Confira o backup preventivo baixado antes de continuar.</p><label class="field">Digite RESTAURAR<input class="input" data-palavra autocomplete="off"></label><label class="field">Sua senha administrativa<input class="input" data-senha type="password" autocomplete="current-password"></label><label><input type="checkbox" data-baixado> Confirmei o arquivo preventivo na pasta de downloads.</label><p role="alert" data-erro></p><button class="btn btn-secondary" data-nao>Cancelar</button> <button class="btn btn-danger" data-sim>Substituir dados</button></div>');m.addEventListener('click',e=>{if(e.target===m)e.stopImmediatePropagation();},true);const fim=v=>{m.querySelector('[data-senha]').value='';fecharModal(m);resolve(v);};m.querySelector('[data-nao]').onclick=()=>fim(false);m.querySelector('[data-sim]').onclick=async e=>{if(m.querySelector('[data-palavra]').value!=='RESTAURAR'||!m.querySelector('[data-baixado]').checked){m.querySelector('[data-erro]').textContent='Digite RESTAURAR e confirme o arquivo preventivo.';return;}e.target.disabled=true;try{await servico.reautenticar(m.querySelector('[data-senha]').value);fim(true);}catch(err){m.querySelector('[data-erro]').textContent=erro(err);m.querySelector('[data-senha]').value='';e.target.disabled=false;}};});}
  q('[data-planejar]').onclick=()=>executar('Preparando restauração',async()=>{
    const nomes=todos('[data-restaurar]:checked').map(x=>x.value),modo=q('[data-modo]').value;if(!nomes.length)throw Error('Selecione ao menos uma planilha.');
    const plano=await servico.planejar(selecionado.dados,nomes,modo,q('[data-sobrescrever]').checked,progresso),r=servico.resumo(plano);
    const mensagem=`${rotulo(nomes)}: ${r.criar} criar; ${r.atualizar} atualizar; ${r.excluir} excluir; ${r.ignorar} preservar. Aplicar este plano?`;
    if(!await confirmar({titulo:'Revisar plano de restauração',mensagem,textoConfirmar:'Continuar',perigo:modo==='substituir'}))return;
    if(modo==='substituir'){await exportar(nomes,'Preventivo');if(!await confirmarSubstituicao())return;}
    const ref=await servico.iniciarHistorico('Restauração',nomes),rel={status:'Em andamento',modo,categorias:nomes,processados:0,criados:0,atualizados:0,excluidos:0,ignorados:0,erros:0};
    try{await servico.restaurar(plano,progresso,rel);rel.status='Concluído';}
    catch(e){rel.status=rel.processados?'Concluído com avisos':'Falhou';rel.erros=1;rel.erro=erro(e);rel.naoProcessados=plano.length-rel.processados;}
    ultimoRelatorio=rel;q('[data-relatorio]').disabled=false;
    try{await servico.finalizar(ref,rel);}catch(e){rel.status='Concluído com avisos';rel.aviso='Não foi possível atualizar o histórico: '+erro(e);}
    status(JSON.stringify(rel));q('[data-opcoes]').hidden=true;selecionado=null;
  });
  q('[data-pdf]').onclick=()=>executar('Exportando PDF',async()=>{
    const contagens=await servico.exportarPDF(categorias(),progresso);
    status('Download do PDF solicitado. Registros por categoria: '+Object.entries(contagens).map(([n,c])=>servico.CATEGORIAS[n]+': '+c).join('; '));
  });
  q('[data-excel]').onclick=()=>executar('Exportando Excel',async()=>{const contagens=await servico.exportarExcel(categorias(),progresso);status('Excel preparado. Se o download não iniciou, clique em Baixar Excel preparado abaixo. Dados do servidor: '+Object.entries(contagens).map(([n,c])=>servico.CATEGORIAS[n]+': '+c+' registros').join('; '));});
  q('[data-relatorio]').onclick=()=>servico.baixar(ultimoRelatorio,'relatorio-restauracao');
  q('[data-salvar]').onclick=()=>executar('Salvando preferências',async()=>{await servico.preferencia(q('[data-dias]').value);status('Preferência salva.');});
  atualizar();
  return {destruir(){ativo=false;}};
}
export function iniciarConfiguracoes(usuario){const c=document.getElementById('configuracoes-container');c.innerHTML=usuario.perfil?.cargo==='adm'?'<a class="card backup-atalho" href="#backup"><span aria-hidden="true">↻</span><div><h2>Backup e Restauração</h2><p>Crie cópias, recupere dados e acompanhe o histórico.</p></div></a>':'<p>Configurações administrativas restritas.</p>';return {destruir(){}};}
export async function avisoBackup(usuario){if(usuario.perfil?.cargo!=='adm')return;try{const dias=await servico.preferencia();if(!dias)return;const eventos=await servico.historico(),ultimo=eventos.find(e=>['Completo','Personalizado'].includes(e.tipo)&&e.status==='Concluído');if(!ultimo||Date.now()-Date.parse(ultimo.inicio)>dias*86400000){const div=document.createElement('div');div.className='backup-aviso';div.innerHTML='<span>Está na hora de criar uma nova cópia de segurança.</span> <a class="btn btn-secondary" href="#backup">Fazer backup agora</a>';document.querySelector('.page-content').prepend(div);}}catch{/* A tela de backup exibe erros de permissão/configuração. */}}

