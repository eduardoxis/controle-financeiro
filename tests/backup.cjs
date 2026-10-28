const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),{webcrypto}=require('crypto');
let checks=0;
const check=(a,b)=>{assert.deepEqual(a,b);checks++;};
class Timestamp {constructor(seconds,nanoseconds){if(nanoseconds<0||nanoseconds>999999999)throw Error('nanos');this.seconds=seconds;this.nanoseconds=nanoseconds;}}
class GeoPoint{constructor(latitude,longitude){this.latitude=latitude;this.longitude=longitude;}}
class Bytes{constructor(b){this.b=b;}toBase64(){return this.b;}static fromBase64String(b){return new Bytes(b);}}
class DocumentReference{constructor(path){this.path=path;}}
const store=new Map(),db={},app={options:{projectId:'test'}},auth={currentUser:{uid:'admin'}};
const snap=(path)=>({exists:()=>store.has(path),data:()=>store.get(path)});
let pages=0,fail=false;
const sdk={Timestamp,GeoPoint,Bytes,DocumentReference,doc:(_,a,b)=>new DocumentReference(b?a+'/'+b:a),getDocFromServer:async ref=>snap(ref.path),collection:(_,name)=>name,documentId:()=> '__name__',orderBy:(x)=>({order:x}),limit:n=>({limit:n}),startAfter:c=>({cursor:c.id}),query:(name,...args)=>({name,args}),getDocsFromServer:async q=>{if(fail)throw Error('offline');pages++;const cursor=q.args.find(x=>x.cursor)?.cursor,limit=q.args.find(x=>x.limit).limit;const arr=[...store].filter(([p])=>p.startsWith(q.name+'/')).sort(([a],[b])=>a.localeCompare(b)).map(([p,v])=>({id:p.split('/')[1],data:()=>v})).filter(x=>!cursor||x.id>cursor).slice(0,limit);return{docs:arr,size:arr.length};},runTransaction:async(_,fn)=>{if(fail)throw Error('offline');const writes=[];const t={get:async ref=>snap(ref.path),set:(ref,v)=>writes.push(()=>store.set(ref.path,v)),update:(ref,v)=>writes.push(()=>store.set(ref.path,{...store.get(ref.path),...v})),delete:ref=>writes.push(()=>store.delete(ref.path))};const r=await fn(t);writes.forEach(f=>f());return r;},addDoc:async(name,v)=>{const ref=new DocumentReference(name+'/'+store.size);store.set(ref.path,v);return ref;},updateDoc:async(ref,v)=>store.set(ref.path,{...store.get(ref.path),...v}),setDoc:async(ref,v)=>store.set(ref.path,v)};
const ctx=vm.createContext({sdk,db,app,auth,crypto:webcrypto,TextEncoder,console,setTimeout,clearTimeout,EmailAuthProvider:{},reauthenticateWithCredential(){}});
vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../js/services/backup/formato.js'),'utf8').replace(/export /g,''),ctx);
vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../js/services/backup/operacoes.js'),'utf8').replace(/^import .*;$/gm,'').replace(/^export \{.*;$/gm,'').replace(/export /g,''),ctx);
const run=s=>vm.runInContext(s,ctx);
(async()=>{
store.set('users/admin',{cargo:'adm'});
run("const exemplo={data:'2026-10-28',produto:'Teste',valor:12.5,criadoPor:'admin',tipos:[new sdk.Timestamp(1,2),new sdk.GeoPoint(10,20),sdk.Bytes.fromBase64String('YWJj'),sdk.doc(db,'users/admin')]};");
check(run("canonico(codificar(decodificar(codificar(exemplo,sdk),sdk,db),sdk))===canonico(codificar(exemplo,sdk))"),true);
store.set('fazendaBoaVista/a',run('exemplo'));
ctx.arq=await run("gerar(['fazendaBoaVista','lacerda','valentina','auditoria'],()=>{})");
check(Object.keys(ctx.arq.colecoes).length,4);check(ctx.arq.quantidades.lacerda,0);
ctx.dados=await run('validar(arq, "test",sdk,db)');check(ctx.dados.fazendaBoaVista.length,1);
const original=ctx.arq.integridade;ctx.arq.integridade='bad';await assert.rejects(()=>run('validar(arq,"test",sdk,db)'),/SHA/);checks++;ctx.arq.integridade=original;
await assert.rejects(()=>run('validar(arq,"wrong",sdk,db)'),/incompat/);checks++;
assert.throws(()=>run("codificar({password:'secret'},sdk)"));checks++;
ctx.plano=await run("planejar(dados,['fazendaBoaVista'],'mesclar',false,()=>{})");check(ctx.plano[0].acao,'ignorar');
store.delete('fazendaBoaVista/a');ctx.plano=await run("planejar(dados,['fazendaBoaVista'],'mesclar',false,()=>{})");check(ctx.plano[0].acao,'criar');
const rel=()=>({processados:0,criados:0,atualizados:0,ignorados:0,excluidos:0});ctx.rel=rel();await run('restaurar(plano,()=>{},rel)');check(ctx.rel.criados,1);
store.set('fazendaBoaVista/extra',run('({...exemplo,valor:33})'));store.set('fazendaBoaVista/a',run('({...exemplo,valor:12.5})'));ctx.dados.fazendaBoaVista[0].dados.valor=99;
ctx.plano=await run("planejar(dados,['fazendaBoaVista'],'substituir',true,()=>{})");check(ctx.plano.map(p=>p.acao).join(','),'atualizar,excluir');ctx.rel=rel();await run('restaurar(plano,()=>{},rel)');check(store.has('fazendaBoaVista/extra'),false);check(store.get('fazendaBoaVista/a').valor,99);
ctx.plano=await run("planejar(dados,['fazendaBoaVista'],'substituir',true,()=>{})");check(ctx.plano[0].acao,'ignorar');
store.delete('fazendaBoaVista/a');ctx.plano=await run("planejar(dados,['fazendaBoaVista'],'mesclar',false,()=>{})");store.set('fazendaBoaVista/a',run('({...exemplo,valor:88})'));ctx.rel=rel();await assert.rejects(()=>run('restaurar(plano,()=>{},rel)'),/mudou/);checks++;check(store.get('fazendaBoaVista/a').valor,88);
store.set('users/admin',{cargo:'user'});await assert.rejects(()=>run('gerar(["lacerda"],()=>{})'),/Permiss/);checks++;store.set('users/admin',{cargo:'adm'});
fail=true;await assert.rejects(()=>run('gerar(["lacerda"],()=>{})'),/offline/);checks++;fail=false;
for(let i=0;i<1001;i++)store.set('lacerda/'+String(i).padStart(5,'0'),run(`({data:'2026-10-28',descricao:'teste',valor:${i}})`));pages=0;ctx.grande=await run('gerar(["lacerda"],()=>{})');check(ctx.grande.quantidades.lacerda,1001);check(pages,6);
const ref=await run('iniciarHistorico("Completo",["lacerda"])');ctx.ref=ref;await run('finalizar(ref,{status:"Concluído",processados:1001})');check(store.get(ref.path).status,'Concluído');
ctx.parcial=run("[{nome:'valentina',id:'a',acao:'criar',antes:null,depois:{data:'2026-10-28',descricao:'A',valor:1}},{nome:'valentina',id:'b',acao:'criar',antes:null,depois:{data:'2026-10-28',descricao:'B',valor:2}}]");ctx.rel=rel();ctx.interromper=()=>{fail=true;};
await assert.rejects(()=>run('restaurar(parcial,interromper,rel)'),/offline/);checks++;check(ctx.rel.processados,1);check(store.has('valentina/a'),true);check(store.has('valentina/b'),false);fail=false;store.delete('backupControle/operacao');
ctx.plano=await run("planejar({valentina:parcial.map(p=>({id:p.id,dados:p.depois}))},['valentina'],'mesclar',false,()=>{})");ctx.rel=rel();await run('restaurar(plano,()=>{},rel)');check(ctx.rel.criados,1);check(ctx.rel.ignorados,1);
check(await run('preferencia(7)'),7);
console.log(checks+' verificações passaram. Banco isolado em memória; nenhuma conexão com produção.');
})().catch(e=>{console.error(e);process.exitCode=1});



