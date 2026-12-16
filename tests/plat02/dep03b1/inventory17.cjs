const fs=require('fs'),ok=require('node:assert/strict'),{file,root,tag,hash}=require('./env.cjs'),path=require('path')
ok.equal(tag,'plat02db1-74d9a1')
const before=require('./raw39.json'),after=require('./raw45.json'),full=require('./allfinal.json')
const dict=new Map(),R=[],count={},array=x=>Array.isArray(x)?x.join(';'):x
const fmt=x=>String(array(x)||'—').replace(/[\r\n\t ]+/g,' ').trim()
const normalize=f=>f.replace(/\(.*/,'').replaceAll('"','').toLowerCase()
const scan=dir=>fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?(e.name==='vendor'?[]:scan(dir+'/'+e.name)):[dir+'/'+e.name])
const sources=['dist/js','supabase/migrations','database/plat02-stash/migracoes-candidatas','database/plat02-stash/experimentais-dep03b1'].flatMap(scan)
 .filter(p=>/\.(js|sql)$/.test(p)&&!p.includes('supabaseConfig')).map(p=>[path.basename(p),file(p).toLowerCase()])
const index=new Map()
function refs(name){
 if(!index.has(name)){
 const exp=new RegExp('\\b'+name.replace(/[^a-z_0-9]/gi,'.')+'\\b')
 index.set(name,sources.filter(([,s])=>exp.test(s)).map(([f])=>f).join(',')||'catálogo ou nome dinâmico')
 }
 return index.get(name)
}
const N='mutação',P='leitura pura',T='conciliação terminal',A='administração'
const domain=id=>{
 if(/^public\.handle_new_user/.test(id))return 'vínculo Auth e perfil de usuário'
 if(/^(auth\.|db1test|db1\.)/.test(id))return 'identidade, sessão e época'
 if(/^storage|arquivo_mapa/.test(id))return 'Storage, proprietário e mapa'
 if(/^(realtime|_realtime)|sina[il]|com22a/.test(id))return 'sinal mínimo e privacidade COM-22A'
 if(/ret01|pericia/.test(id))return 'RET-01, vetor e ocorrência'
 if(/plat02|stash|equipamento|oficio|recarga|entrega|reliquia|inventario|dinheiro|arma_|catalogo|luneta|movimento|depositar/.test(id))return 'custódia, origem e saldo COM-21/PLAT-02'
 if(/6b|instancia|conjunto|presenca/.test(id))return '6B, fonte e revisão'
 if(/ataque|combate|mira|reacao|consequencia|automacao|orcamento|interven|com1[348]|com20/.test(id))return 'combate, orçamento e resolução COM-18/21'
 if(/fichas|mesa|token|mapa|cena|usuario/.test(id))return 'titularidade, visita e projeções COM-22A/RET-01'
 if(/^db1api/.test(id))return 'recibos e autoridade PLAT-03'
 return 'infraestrutura isolada'
}
function policy(id,k){
 if(k===A)return 'operador segregado ou serviço técnico correspondente'
 if(/^db1api\.minimo|estado_autor/.test(id))return 'autor após perda de acesso, apenas op/situação'
 if(/^db1api\.(consultar|encerrar)|plat02_(pessoal|recibo)|reconciliar_equipamento/.test(id))return 'autor e papel atual por ação, ficha ou Xerife'
 if(/^(public\.)?(entrar_na_mesa_por_codigo)/.test(id))return 'usuário autenticado e convite válido'
 if(/presenca_6b_xerife/.test(id))return 'Xerife atual e sessão válida'
 if(/^(public\.)?(reconciliar_|operar_|renovar_|consumir_|rolar_)/.test(id))return 'autor e vínculo vigente, fonte e papel da ação original'
 if(/historico_6b|plat02_(acesso|historico)|iniciar_nova|intervir|aprovar_reacao|gerenciar_mapas|salvar_cena|enviar_item|xerife_6b|_6b_instancia/.test(id))return 'Xerife vigente conforme recurso, presença conforme vínculo'
 if(/fichas|depositar|movimentar|oficio|individual|catalogo|confirmar_entrega/.test(id))return 'titular elegível ou destinatário, vínculo e revisão'
 if(/^(storage|realtime|auth)/.test(id))return 'política do serviço e identidade da origem'
 if(/^public\./.test(id))return 'papel vigente e escopo do recurso conforme RLS ou corpo'
 return 'chamador autorizado pela cadeia de funções'
}
const add=(type,id,k,direct,ind,obj,fx,contract=domain(id),auth=policy(id,k),method,yes,no,source='catálogo',phase='final')=>{
 const key=type+' '+id
 ok(!dict.has(key),key);dict.set(key,true)
 count[type]=(count[type]||0)+1
 const guards={[A]:'segregar e auditar',[N]:'negar legado, mediar com autoridade e CAS',[P]:'só projeção autorizada sem efeito',[T]:'só terminal explícito sob trava'}
 const positives={[A]:'operador em clone e delta identificado',[N]:'ator vigente e um efeito versionado',[P]:'projeção mínima, delta zero',[T]:'ausência sob trava, terminal único'}
 const negatives={[A]:'sem acesso de cliente',[N]:'fase fechada ou ator indevido, delta zero',[P]:'outro escopo sem dados',[T]:'sem autorização ou fora de fase, delta zero'}
 R.push([phase,type,id,k,auth,direct,ind,obj,fx,contract,method||guards[k],yes||positives[k],no||negatives[k],source].map(fmt))
}
const grouped=new Map()
for(const f of full.fn){
 const key=normalize(f.id)
 if(!grouped.has(key))grouped.set(key,[])
 grouped.get(key).push(f)
}
const relset=new Set(full.rel.map(r=>r.id))
for(const f of full.fn){
 const body=f.body.toLowerCase().replace(/--[^\n]*/g,' ').replaceAll('"','')
 f.calls=[...new Set([...body.matchAll(/\b([a-z_][\w]*\.[a-z_][\w]*)\s*\(/g)].map(m=>m[1]).filter(n=>grouped.has(n)))]
 f.writes=new Set()
 for(const m of body.matchAll(/\b(?:insert\s+into|delete\s+from|update|merge\s+into|truncate(?:\s+table)?)\s+(?:only\s+)?([\w.]+)/g)){
 const rel=m[1].includes('.')?m[1]:'public.'+m[1]
 if(relset.has(rel))f.writes.add(rel)
 }
 f.dynamic=/\bexecute\s+(?!function)/.test(body)
 f.effects=new Set(f.writes)
}
const triggered=new Map()
for(const t of full.tr){
 const f=full.fn.find(x=>x.id===t.f)
 if(!f)continue
 ;(f.bound??=new Set()).add(t.rel)
 if(!triggered.has(t.rel))triggered.set(t.rel,[])
 triggered.get(t.rel).push(f)
}
function derived(origin){
 const seen=new Set(origin)
 for(const id of seen){
  for(const f of triggered.get(id)||[])for(const n of f.effects)seen.add(n)
  for(const k of full.fk)if(k.rel===id&&/CASCADE|SET NULL|SET DEFAULT/.test(k.body))seen.add(k.ref)
 }
 return [...seen].filter(x=>!origin.includes(x))
}
let more=true
while(more){more=false
 for(const f of full.fn)for(const n of f.calls)for(const target of grouped.get(n))for(const obj of target.effects)
 if(!f.effects.has(obj)){f.effects.add(obj);more=true}
}
const acl=f=>f.acl+' '+f.dono
const phase=(cat,id)=>[before,after,full].map((d,i)=>d[cat].some(f=>f.id===id)?['39','45','final'][i]:'').filter(Boolean).join('/')
const links=rel=>full.tr.filter(t=>t.rel===rel).map(t=>t.n).concat(full.fk.filter(t=>t.rel===rel&&/CASCADE|SET NULL|SET DEFAULT/.test(t.body)).map(t=>t.ref))
const allowed=new Set(('consultar_registros_operacao estado_automacao historico_ataques historico_intervencoes is_mestre_da_mesa ler_6b_individual ler_municao_sobrenatural listar_consequencias_ataque listar_mesas_acessiveis mapa_visivel_ao_usuario obter_cena_publica obter_mapa_publico painel_equipamento painel_habilidades_criatura plat02_estado_autor plat02_historico plat02_inventario plat02_ler_stash pode_ler_arquivo_mapa protocolo_6b_ativo reacoes_pagas_ataque historico_6b_xerife ler_6b_instancia ler_6b_xerife ler_resolucao_ataque obter_combate_publico atualizar_resumo_combate').split(' '))
for(const f of full.fn){
 const key=normalize(f.id),ns=key.split('.')[0],api=ns==='db1api'
 let k=N
 if(['db1','db1test','extensions','vault','graphql','graphql_public','_realtime'].includes(ns)||/^(plat02_provisionar|plat02_disponibilidade|rls_auto_enable|entrar_mesa_por_codigo)$/.test(f.n))k=A
 else if(['reconciliar_equipamento','reconciliar_pedido_painel','reconciliar_6b_xerife','plat02_recibo'].includes(f.n))k=T
 else if(!f.effects.size&&!f.dynamic&&(ns==='auth'||(ns==='public'&&allowed.has(f.n))||
 (['xerife_6b','com13_integridade','public'].includes(ns)&&f.vol!=='v'&&!/\b(nextval|setval|notify|pg_notify|random|set_config)\b/i.test(f.body))))k=P
 if(api)k=({encerrar:T,depositar:N,minimo:P,consultar:P})[f.n]
 f.kind=k
 const roles=String(f.efetivo).slice(1,-1).split(',')
 const set=full.roles.filter(r=>r.reachable.slice(1,-1).split(',').some(n=>roles.includes(n))&&!roles.includes(r.rolname)).map(r=>r.rolname)
 let effects=[...new Set([...f.effects,...(f.bound||[])])]
 if(api&&k===P)effects=[]
 if(api&&k===T)effects=['com13_integridade.movimentos_equipamento']
 const desc=[...f.calls,...(f.dynamic?['SQL dinâmico, sem liberação']:[]),...(effects.length?['ver gatilhos e FK por relação']:[])]
 if(effects.length&&!(api&&k===T))desc.push(...derived(effects).map(n=>'potencial '+n))
 if(f.bound)desc.push('via gatilho sobre '+[...f.bound].join(','))
 if(f.n==='plat02_pessoal')desc.push('inclui consultar e encerrar')
 if(api&&k===P)desc.push('ramo fixo de leitura')
 if(ns==='public'){
 for(const [etapa,snapshot] of [[39,before],[45,after]]){
 const prior=snapshot.fn.find(v=>v.id===f.id)
 if(prior)desc.push(etapa+' '+(prior.def?'DEFINER ':'INVOKER ')+prior.dono+' '+prior.acl)
 }
 }
 add('função',f.id,k,acl(f)+' '+(f.def?'DEFINER':'INVOKER')+' '+f.vol,'EXECUTE+USAGE '+f.efetivo+' SET adicional '+(set.join(',')||'—'),effects.length?effects:k===P?'sem escrita':f.dynamic?'dinâmico, bloquear':'escopo da função ou chamador',desc,undefined,undefined,api?'db1api, sessão verificada, controle transacional':undefined,api?'probe/race/audit17 conforme rota':undefined,ns==='public'&&roles.includes('authenticated')?'audit17 rota ausente + negativo por assinatura em reensaio':undefined,refs(f.n),phase('fn',f.id))
}
for(const r of full.rel){
 const view=r.relkind==='v',body=full.view.find(v=>v.id===r.id)?.body||''
 const op=view&&r.mask===0?P:/^(auth|vault|extensions|_realtime|supabase_migrations|db1|graphql)/.test(r.id)?A:N
 const effects=links(r.id).concat(derived([r.id]).map(n=>'potencial '+n)).concat(full.rls.filter(p=>p.rel===r.id).map(p=>p.n))
 if(view)effects.push(...[...relset].filter(k=>body.includes(k)))
 add(view?'view':'relação',r.id,op,acl(r)+' colunas '+JSON.stringify(r.cols),r.efetivo,r.id,[...effects,'RLS='+r.rls+' force='+r.force+' máscara='+r.mask],undefined,undefined,undefined,undefined,undefined,refs(r.id.split('.')[1]),phase('rel',r.id))
 if(r.id.startsWith('public.'))for(const method of ['INSERT','UPDATE','DELETE','UPSERT/LOTE']){
 const perm=method.startsWith('UPSERT')?'INSERT+UPDATE':method
 add('PostgREST',r.id+' '+method,N,acl(r),r.efetivo,r.id,'exige '+perm+', ver relação',domain(r.id),policy(r.id,N),'schema fora do ingresso e guarda de tabela','rota legítima futura por domínio','audit17 '+method,refs(r.id.slice(7)),phase('rel',r.id))
 }
}
for(const r of full.rls)add('política',r.rel+' '+r.n,r.cmd==='SELECT'?P:N,r.roles,'sob ACL de '+r.rel,r.rel,[r.cmd,r.qual||'',r.with_check||''],domain(r.rel),'USING/WITH CHECK e papel correspondente')
for(const t of full.tr){
 const f=full.fn.find(f=>f.id===t.f)
 add('gatilho',t.rel+' '+t.n,N,'por evento '+t.tgenabled,f?acl(f):t.f,[t.rel,...(f?.effects||[])],t.body,domain(t.rel),'ator da transação da relação')
}
for(const k of full.fk)add('FK',k.ref+' '+k.n,N,'sem execução autônoma','via '+k.rel,k.ref,k.body,domain(k.ref),'mutador da origem e integridade referencial')
for(const r of full.roles)add('papel',r.rolname,A,'login='+r.rolcanlogin+' bypass='+r.rolbypassrls+' super='+r.rolsuper,r.reachable,'ver EXECUTE e relações','herança='+full.db.find(a=>a.rolname===r.rolname).rolinherit+' CONNECT='+full.db.find(a=>a.rolname===r.rolname).conn,'fronteira de conexão','operador ou serviço delegado')
for(const r of full.schemas)add('schema',r.nspname,A,r.nspacl,r.uso,r.nspname,'USAGE não concede DML')
for(const r of full.evt)add('evento DDL',r.n,A,r.evtenabled,r.f,'catálogo','evento '+r.f)
for(const r of full.sequences)add('sequência',r.id,A,r.acl,'via papel',r.id,'contadores não transacionais')
for(const r of full.defaults)add('ACL padrão',[r.r,r.n,r.k].join('/'),A,r.acl,'via criação',r.n,'verificar grant ao criar')
for(const t of full.pub)add('publicação',t.pubname+' '+t.schemaname+'.'+t.tablename,A,'replicação','leitura por assinatura',t.tablename,t.attnames+' '+(t.rowfilter||''),'sinal e privacidade','serviço autorizado','sem fichas','boundary12 positivo','boundary12 externo')

const ext=[
 ['Auth cadastro','visitante sintético','auth.users, public.usuarios','handle_new_user','security12 cadastro','probe signup'],
 ['Auth token e refresh','credencial sintética válida','auth.sessions, refresh_tokens','sessão e linhagem','refresh39','race sessão antiga'],
 ['Auth logout','própria conta','auth.sessions','revogação de sessão','fim de cada série','race revogação'],
 ['Storage upload e exclusão','Xerife ou proprietário por bucket','storage.objects e arquivo','metadados e bytes separados','objects12','corte e probe'],
 ['Realtime presença','ator da visita','xerife_6b.presencas, canais','renovação e sinal','boundary12 e REST histórico','audit17 presenca_6b_xerife'],
 ['PostgreSQL direto e pool','papel de conexão','todas as relações alcançáveis','SET ROLE, transações e snapshot','corte admitida','probe pool e service_role'],
 ['CLI e manutenção','postgres e supabase_admin','DDL e histórico','triggers e catálogo','45 prefixos e marcos','corte NOLOGIN'],
 ['Jobs e integrações','operador identificado','cron, net, FDW, subscriptions','zero produtores encontrados no clone','inventário sched','exigir interrupção se presente'],
 ['Home e visita','titular e vínculo','public.fichas','sincronização, rascunho, CAS','privacy12','incidents 1.4.10'],
 ['NPC, modelo, notas e cena','titular ou Xerife','public.fichas, mesas, mesa_tokens','listas, iniciativa e projeção','edição histórica por ID','audit17 DML e cena'],
 ['Arquivo avulso e importação','usuário local','arquivo, cache, índice','reentrada por Home','RET histórico','sem ingresso por foto'],
 ['Economia, ofícios e custódia','titular, destinatário ou Xerife conforme ação','fichas, equipamentos, movimentos','saldo, entrega e reserva','com2112 e race','replay divergente'],
 ['Combate e 6B','ator, turno e fonte','mesa, tokens, orçamento e ficha','recibos e projeções','attack09','audit17 RPCs'],
 ['PLAT-03 e recibos','autor atual ou mínimo após revogação','movimentos_equipamento','pendência e terminal','race e rev','absent e audit17']
]
for(const [id,a,o,i,pos,neg] of ext)add('serviço/escritor',id,id.startsWith('PLAT')?T:/Jobs|CLI|pool/.test(id)?A:N,a,'ver papéis e relações',o,i,id,a,undefined,pos,neg,'16-contencao-escritores.md')
const file17='inventory17.tsv'
const tsv=['fase','tipo','assinatura','classe','autoridade','direto','efetivo_transitivo','objetos','efeitos','preservar','contenção','positivo','negativo','origem'].join('\t')+'\n'+R.map(r=>r.join('\t')).join('\n')+'\n'
ok(!/Bearer |eyJ[a-zA-Z0-9_-]{16}|postgres:\/\//.test(tsv))
fs.writeFileSync(file17,tsv)
const sig=d=>d.fn.map(f=>f.id)
const changes=(x,y)=>({novas:sig(y).filter(n=>!sig(x).includes(n)),retiradas:sig(x).filter(n=>!sig(y).includes(n)),corpos:y.fn.filter(f=>x.fn.some(g=>f.id===g.id&&f.body!==g.body)).map(f=>f.id),acl:y.fn.filter(f=>x.fn.some(g=>f.id===g.id&&f.acl!==g.acl)).map(f=>f.id)})
const stages=[before,after,require('./rawfinal.json'),full].map(v=>({fn:v.fn.length,rel:v.rel.length,rls:v.rls.length,tr:v.tr.length,fk:v.fk.length,pub:v.pub.length,roles:v.roles.length,auth:v.fn.filter(f=>f.id.startsWith('public.')&&f.efetivo.includes('authenticated')).length}))
const n={count,stages,sha:hash(tsv),rows:R.length,sched:full.sched,permissions:full.permissions,views:full.rel.filter(t=>t.relkind==='v').map(t=>[t.id,t.mask]),d39:changes(before,after),d45:changes(after,require('./rawfinal.json')),versions:full.ver,pub:full.pub.map(t=>[t.pubname,t.tablename]),raw:['raw39','raw45','rawfinal','allfinal'].map(f=>[f,hash(fs.readFileSync(f+'.json'))])}
fs.writeFileSync('inventory17.json',JSON.stringify(n))
console.log(count,n.rows,n.sha,n.stages)
console.log('puras',full.fn.filter(f=>f.id.startsWith('public.')&&f.efetivo.includes('authenticated')&&f.kind===P).map(f=>f.n))
