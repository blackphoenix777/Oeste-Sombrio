// Reaplica o mesmo extrator de 17 sobre o catálogo completo de 18 e compara por chave.
const fs=require('fs'),ok=require('node:assert/strict'),E=require('./env.cjs')
ok.equal(E.tag,'plat02db1-74d9a1')
const post=require('./post18.json')
const generator=E.file('tests/plat02/dep03b1/inventory17.cjs')
 .replaceAll('inventory17.','nova18.')
 .replace("'database/plat02-stash/experimentais-dep03b1'", "'database/plat02-stash/experimentais-dep03b1','database/plat02-stash/experimentais-dep03b2'")
 .replace(' f.kind=k', " if(ns==='db2api')k=['fotografia','comprovante','consultar','prova_historica'].includes(f.n)?P:f.n==='terminal'?T:N\n if(ns==='db2')k=A\n f.kind=k")
fs.writeFileSync('gerador18.cjs',generator)
require('./gerador18.cjs')
const parse=s=>s.trim().split(/\r?\n/).slice(1).map(l=>l.split('\t'))
const prior=parse(fs.readFileSync('inventory17.tsv','utf8'))
const historic=parse(E.file('database/plat02-stash/17-inventario-escritores.tsv'))
const curr=parse(fs.readFileSync('nova18.tsv','utf8'))
const key=r=>r[1]+'\t'+r[2]
const idx=rows=>new Map(rows.map(r=>[key(r),r]))
const prev=idx(prior),doc=idx(historic),final=idx(curr)
ok.equal(prev.size,933);ok.deepEqual([...doc.keys()].sort(),[...prev.keys()].sort())
const old=require('./antes18.json'),after=require('./allfinal.json')
const body=after.fn.filter(f=>old.fn.some(p=>p.id===f.id&&p.body!==f.body)).map(f=>f.id)
const delta={},coverage={}
const paired=new Set(('fotografia comprovante consultar prova_historica terminal criar_mesa criar_ficha editar_ficha progressao vinculo excluir_ficha registrar_evento entidade token retirar_membro objeto '+
'cmd_entrar_na_mesa_por_codigo cmd_gerenciar_mapas cmd_plat02_acesso cmd_plat02_movimentar cmd_plat02_pessoal cmd_gerenciar_combate_cliente cmd_resolver_ataque cmd_operar_equipamento cmd_adquirir_arma_catalogo cmd_presenca_6b_xerife cmd_rolar_6b_xerife cmd_iniciar_nova_sessao_mesa').split(' '))
const header='fase tipo assinatura classe autoridade direto efetivo_transitivo objetos efeitos preservar contenção positivo_previsto negativo_previsto origem delta_17 direto_17 efetivo_17 parecer prova'.split(' ')
const rows=curr.map(r=>{
 ok.equal(r.length,14)
 const p=prev.get(key(r)),id=r[2],isApi=r[1]==='função'&&id.startsWith('db2api.')
 const n=id.split('(')[0].split('.')[1]
 const change=!p?'nova':body.includes(id)?'corpo':p[5]!==r[5]||p[6]!==r[6]?'ACL/alcance':p[7]!==r[7]||p[8]!==r[8]?'dependência':'mantida'
 delta[change]=(delta[change]||0)+1
 let scope='catálogo e análise estática',proof='INCONCLUSIVO'
 const legacy=post.report.find(v=>v[0]===id)
 if(isApi){
 r[9]='B04–B06, '+n
 r[4]=/^cmd_/.test(n)?'contrato public.'+n.slice(4)+' e licença DB1':r[3]==='leitura pura'?'sessão real e projeção do ator':'autoridade por contrato e licença'
 r[10]='entrada autenticada, conferir corpo e catálogo'
 scope=paired.has(n)?'par do recorte em check18 ou extra':'sem par funcional'
 proof=paired.has(n)?'APROVADO':'NÃO EXECUTADO'
 coverage[id]=proof
 }else if(legacy){
 scope=legacy[3]?'EXECUTE preservado':'EXECUTE retirado'
 proof='APROVADO'
 r[12]='post18, ACL efetiva por assinatura'
 }else if(r[1]==='PostgREST'){
 scope='ACL DML e colunas públicas'
 r[10]='revogação e barreira por comando'
 r[12]='post18, tabela e coluna'
 proof='APROVADO'
 }
 return [...r,change,p?.[5]||'—',p?.[6]||'—',scope,proof]
})
const removed=prior.filter(r=>!final.has(key(r))).map(key)
ok.equal(removed.length,0)
ok.equal(Object.keys(coverage).length,post.api.length)
const tsv=[header,...rows].map(r=>r.join('\t')).join('\n')+'\n'
ok(!/Bearer |eyJ[a-zA-Z0-9_-]{16}|postgres:\/\//.test(tsv))
fs.writeFileSync('inventory18.tsv',tsv)
const summary={delta,removed,body,coverage,prior:prior.length,rows:rows.length,sha:E.hash(tsv),types:require('./nova18.json').count,columns:after.permissions,sched:after.sched,roles:after.roles.map(r=>[r.rolname,r.reachable]),views:after.rel.filter(r=>r.relkind==='v').map(r=>[r.id,r.mask])}
fs.writeFileSync('delta18.json',JSON.stringify(summary))
console.log(delta,summary.rows,summary.sha,body)
