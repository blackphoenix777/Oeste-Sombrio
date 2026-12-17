// Executar na raiz da worktree. O texto da série 18 é lido do commit de entrada.
const fs=require('fs'),cp=require('child_process'),ok=require('node:assert/strict')
const base='33daddce5a57fae61a5eace170d271a3bbdda0f3',dir='database/plat02-stash/'
const get=f=>cp.execFileSync('git',['show',base+':'+dir+f],{maxBuffer:30e6}).toString()
const lines=get('18-matriz-operacional.md').split('\n').filter(l=>/^\| (DB2\.\d+\.\d+|A\d+) \|/.test(l)).map(l=>l.split(' | ').map(s=>s.replace(/^\| | \|$/g,'')))
const inv=get('18-inventario-escritores.tsv').trim().split('\n').map(l=>l.split('\t'))
const cfg=[
 null,
 ['R1','operador local','45 prefixos','mapa 14 e B01–03','CLI','preparar.ps1','reconstruir e comparar hashes'],
 ['R1','titular','ficha ou modelo','RET-01','fichas','criar_ficha, editar_ficha, progressao, vinculo, excluir_ficha','CAS, faces, selo e UUID'],
 ['R1','mestre, membro ou titular segundo recurso','mesa, nota, token ou vínculo','B04 e COM-22A','mesas, membros_mesa, mesa_tokens','entidade, token, retirar_membro, criar_mesa','homônimos, perda de autoridade e revisão'],
 ['R1','titular ou mestre do mapa','sessão, perfil ou objeto','Auth e Storage','GoTrue, usuarios, storage.objects','objeto, cadastro','revogação, CAS, leitura física e recuperação'],
 ['R2','titular ou mestre por ação','ficha e estoque','DEC-PLAT02','plat02_pessoal, plat02_movimentar','cmd_plat02_pessoal, cmd_plat02_movimentar','conservar instância e quantidade'],
 ['R2','titular ou destinatário','equipamento, saldo e período','COM-21','operar_equipamento, operar_oficio_mesa','cmd_operar_equipamento, cmd_operar_oficio_mesa','reserva, saldo, frações e replay'],
 ['R2','ator do turno ou Xerife conforme ação','combate e instância','COM-18 e 6B','resolver_ataque, operar_6b_individual','cmd_resolver_ataque, cmd_operar_6b_individual','orçamento, papel e efeito único'],
 ['R2','autor do pedido','operação e recibo','B03 e PLAT-03','plat02_recibo','comprovante, consultar, terminal','consulta pura, divergência e chegada tardia'],
 ['R1','ator vigente','ficha e sessão','B01 e B04','db1.admitir','editar_ficha','corrida e retirada de autoridade'],
 ['R3','ator autenticado','escopo de visita','B06','leituras de regime','fotografia','geração, prazo, ausência e contradição'],
 ['R3','todos os papéis','ACL e passagem','B06 e F1/F2','catálogo','post.cjs','privilégio efetivo e acesso por assinatura'],
 ['R1','membro vigente','publicação e sinal','COM-22A','Realtime','mesa_combate_sinais','interno, externo e removido'],
 ['R3','operador local','regressões','R01–R19','suítes de 17','check18, plus','repetir contratos na fronteira'],
 ['R1','operador local','clone e catálogo','execução isolada','run de 17','run de 18','replay limpo, fechamento e inventário']
]
const api={11:'3.3',12:'3.1',18:'3.4',22:'3.4',42:'8.1',43:'8.2',44:'2.1',45:'3.1',46:'2.2',47:'3.2',48:'2.5',49:'10.1',50:'4.5',51:'2.3',52:'8.4',53:'3.4',54:'3.1',55:'8.5',56:'3.3',57:'2.5'}
const hist={44:'fichas INSERT',45:'mesas INSERT',46:'fichas UPDATE',47:'mesas UPDATE e salvar_cena_6b',48:'fichas DELETE',50:'storage.objects',51:'fichas.dados',53:'eventos_mesa INSERT',54:'membros_mesa DELETE',56:'mesa_tokens',57:'fichas.mesa_id'}
const issues={'3.5':'Comandos parciais, coleção plana e campos limitados. Status dependente de R2','4.5':'Reserva de envio exige chave livre. UPDATE recusado por validar_objeto','5.4':'Provisão exigida em plat02_pessoal','10.3':'Marcador de bloco sem capacidade por família'}
const rows=lines.map(([id,a,b,c])=>{
 const n=id[0]==='A'?+id.slice(1):0
 const key=n?(api[n]||([31,32,33].includes(n)?'5.2':[2,13,14,16,26,28,30].includes(n)?'6.1':'7.5')):id.slice(4)
 const k=+key.split('.')[0]
 let [cycle,actor,resource,contract,old,name,need]=cfg[k]
 if(n){
 name=a
 old=hist[n]|| (a.startsWith('cmd_')?'public.'+a.slice(4):old)
 const ref=inv.find(r=>r[1]==='função'&&r[2].startsWith(old+'('))
 if(ref){actor=ref[4];resource=ref[7]}
 if([11,18,22,45,47].includes(n))actor='Xerife'
 if([12,53].includes(n))actor=n===12?'convidado com código':'membro vigente'
 if(n===54)actor='Xerife ou próprio membro'
 if(n===56)actor='Xerife ou dono no movimento'
 }
 const result=n?b:a,detail=n?c:b
 if(['1.3','13.1','13.2'].includes(key))cycle='R1'
 if(['14.4','12.4'].includes(key))cycle='R3'
 const scope=cycle==='R1'?'direto':([8,10,11,12,13,14].includes(k)?'interface ou regressão em R1':'somente regressão')
 const cause=issues[key]|| (result==='APROVADO'?'Prova limitada ao par anterior':'Hipótese a aferir, sem defeito presumido')
 return [id,'DB2.'+k,'DB2.'+key,n?name:detail,contract,old,name,actor,resource,result,detail,result==='REPROVADO'?issues[key]:'sem falha demonstrada por este registro',cause,need,cycle,scope]
})
ok.equal(rows.filter(r=>r[0].startsWith('A')).length,57);ok.equal(rows.length,125)
const target=dir+'19-diagnostico-e-rastreabilidade.tsv'
const out=[['origem','controle','subcaso','operacao','contrato','historica','experimental_18','ator','recurso','resultado_18','evidencia_18','lacuna_comprovada','causa_ou_hipotese','teste','ciclo_principal','pertinencia'],...rows].map(r=>r.join('\t')).join('\n')+'\n'
if(process.argv.includes('--criar'))fs.writeFileSync(target,out,{flag:'wx'})
else ok.equal(fs.readFileSync(target,'utf8').replaceAll('\r',''),out)
console.log('DB2',68,'API',57,rows.reduce((a,r)=>{const k=r[14]+(r[0][0]==='A'?'-API':'-DB2');a[k]=(a[k]||0)+1;return a},{}))
