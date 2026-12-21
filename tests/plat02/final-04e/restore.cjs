'use strict'
const ok=require('node:assert/strict'),{execFile}=require('node:child_process')
const {promisify}=require('node:util'),{performance}=require('node:perf_hooks')
const {snap,H}=require('./snapshot.cjs')
const archive='/tmp/os4e39.dump'
module.exports=async ctx=>{
 const {inspect,own,guard,connect,phase,report}=ctx
 const tool=async(...args)=>{
  await guard()
  const c=own[0]
  ok((await inspect(c)).State.Running)
  try{
   const r=await promisify(execFile)('docker.exe',['--context','desktop-linux','exec','--user','postgres',c.id,...args],
    {windowsHide:true,timeout:65000,maxBuffer:2e6})
   return r.stdout.trim()
  }catch(e){
   const reason=(e.stderr||'').split('\n').find(l=>/error|fatal|denied/i.test(l))||''
   throw Error(args[0]+' '+e.code+' '+reason.slice(0,135))
  }
 }
 phase('tools')
 const versions=[]
 for(const cmd of ['pg_dump','pg_restore','psql']){
   const version=await tool(cmd,'--version')
   ok(version.includes('17.12'));versions.push(version)
 }
 const base=['-h','/var/run/postgresql','-U','supabase_admin']
 const proof=report.recovery={versions}
 const digest=async()=> (await tool('sha256sum',archive)).split(' ')[0]
 return {
  async capture(){
   phase('capture39')
   const t=performance.now()
   await tool('pg_dump',...base,'-Fc','--no-tablespaces','-f',archive,'postgres')
   proof.msDump=Math.round(performance.now()-t)
   proof.bytes=Number(await tool('stat','-c','%s',archive))
   proof.hash=await digest()
   proof.entries=(await tool('pg_restore','--list',archive)).split('\n').filter(l=>/^\d+;/.test(l)).length
   ok(proof.entries>100&&proof.bytes>0&&/^[0-9a-f]{64}$/.test(proof.hash))
  },
  async restore(reference){
   phase('restore39')
   ok.equal(await digest(),proof.hash)
   const admin=await connect('supabase_admin')
   const t=performance.now()
   await admin.query('create database os4e39 with template template0')
   // Restore the postgres-owned event trigger under its original role.
   // The Supabase image forbids creating it first as supabase_admin.
   const toc=await tool('pg_restore','--list',archive)
   const own=toc.split('\n').filter(line=>/ EVENT TRIGGER - ensure_rls postgres$/.test(line))
   if(own.length!==1)console.error('event entries',toc.split('\n').filter(line=>line.includes(' EVENT TRIGGER ')).map(l=>l.slice(0,100)))
   ok.equal(own.length,1)
   proof.triggerEntries=own.length
   await tool('sh','-ec',`pg_restore --list /tmp/os4e39.dump > /tmp/qa.list
grep -v ' EVENT TRIGGER - ensure_rls postgres$' /tmp/qa.list > /tmp/qa.main
grep ' EVENT TRIGGER - ensure_rls postgres$' /tmp/qa.list > /tmp/qa.event`)
   const restore=['--single-transaction','--exit-on-error','-d','os4e39']
   await tool('pg_restore',...base,...restore,'-L','/tmp/qa.main',archive)
   await tool('pg_restore',...base,...restore,'--role=postgres','-L','/tmp/qa.event',archive)
   proof.msRestore=Math.round(performance.now()-t)
   const copy=await connect('postgres','os4e39')
   ok.equal((await copy.query('select current_database() n')).rows[0].n,'os4e39')
   const restored=await snap(copy)
   proof.destination=restored.summary
   proof.drift=['cat','data'].map(k=>[...new Set([...Object.keys(reference[k]),...Object.keys(restored[k])])].filter(n=>JSON.stringify(reference[k][n])!==JSON.stringify(restored[k][n])))
   proof.sameHistory=JSON.stringify(restored.history)===JSON.stringify(reference.history)
   // Predict exactly the five deparser changes observed after pg_restore.
   // Compare every other byte and flag; retain both original digests.
   const expected=structuredClone(reference)
   const transforms=[]
   for(const [k,attr,op] of [
     ['ck:public.mesa_6b_instancia.mesa_6b_instancia_dados_check','pg_get_constraintdef',' AND '],
     ['ck:public.mesa_tokens.mesa_tokens_owner_type_check','pg_get_constraintdef','cast'],
     ...['public.membros_mesa.com22a_membro_edicao','public.mesa_tokens.trg_com14_movimento','public.mesas.com21_inicio_turno'].map(n=>['trg:'+n,'pg_get_triggerdef',' OR '])
   ]){
    if(reference.cat[k]===restored.cat[k])continue
    const row=expected.details[k],s=row[attr]
    if(op==='cast'){
     const a="(ARRAY['player'::character varying, 'creature'::character varying])::text[]"
     const b="ARRAY[('player'::character varying)::text, ('creature'::character varying)::text]"
     ok(s.includes(a));row[attr]=s.replace(a,b)
    }else{
     const prefix=op===' AND '?'CHECK (':' WHEN ('
     const first=s.indexOf(prefix)+prefix.length
     const end=s.lastIndexOf(op)-1
     ok(s.includes(prefix)&&s.split(op).length===3&&s[first]==='('&&s[end]===')')
     ok(!s.includes(op===' AND '?' OR ':' AND '))
     let depth=1,start=end
     while(depth>0&&start>first){
      start--
      depth+=Number(s[start]===')')-Number(s[start]==='(')
     }
     ok(depth===0&&/^\(*$/.test(s.slice(first,start))&&start<s.indexOf(op))
     row[attr]=s.slice(0,start)+s.slice(start+1,end)+s.slice(end+1)
    }
    ok.deepEqual(row,restored.details[k])
    expected.cat[k]=H(row)
    transforms.push({object:k,kind:op.trim(),source:reference.cat[k],destination:expected.cat[k]})
   }
   expected.summary.catalog=H(expected.cat)
   proof.predictedCatalog=expected.summary.catalog
   proof.transforms=transforms
   proof.equal=require('node:util').isDeepStrictEqual(expected,restored)
   console.error('restore',proof.equal,proof.drift.map(a=>a.length),proof.sameHistory)
   ok(proof.equal)
   await copy.end()
   await admin.end()
  }
 }
}
