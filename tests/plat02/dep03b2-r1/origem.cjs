const cp=require('node:child_process'),fs=require('node:fs'),ok=require('node:assert/strict'),hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex')
const git=(...a)=>cp.execFileSync('git',a,{maxBuffer:100e6}),s=(...a)=>git(...a).toString().trim()
const rev='33daddce5a57fae61a5eace170d271a3bbdda0f3',d='database/plat02-stash/'
ok.equal(s('branch','--show-current'),'feature/plat02-stash-backend')
git('merge-base','--is-ancestor',rev,'HEAD')
const changed=s('diff','--name-only',rev,'HEAD').split('\n').filter(Boolean)
ok(changed.every(p=>/^(database\/plat02-stash\/(19-|experimentais-dep03b2-r1\/)|tests\/plat02\/dep03b2-r1\/)/.test(p)))
ok.equal(s('diff','--name-only','--diff-filter=DMRT',rev,'HEAD'),'')
const man=git('show',rev+':'+d+'18-manifesto-sha256.tsv')
ok.equal(hash(man),'e25c707f14bcc01467e01732ffc79d21ab1320827765c8083547a64d9bd2df07')
const rows=man.toString().trim().split('\n').slice(1).map(l=>l.split('\t'))
ok.equal(rows.length,31)
const data=cp.execFileSync('git',['cat-file','--batch'],{input:rows.map(([h,n,f,r])=>r+':'+f+'\n').join(''),maxBuffer:100e6})
let pos=0
for(const [h,n,f] of rows){
 const i=data.indexOf(10,pos)
 ok.equal(+data.subarray(pos,i).toString().split(' ')[2],+n)
 ok.equal(hash(data.subarray(i+1,i+1+Number(n))),h,f)
 ok.equal(hash(fs.readFileSync(f,'utf8').replaceAll('\r\n','\n')),h,f)
 pos=i+2+Number(n)
}
ok.equal(pos,data.length)
// O validador anterior limita o diff à série 18. Medir esse diff até o commit de 18.
const test=git('show',rev+':tests/plat02/dep03b2/proveniencia.cjs').toString()
const marker="str('diff','--name-only',base,'HEAD')"
ok(test.includes(marker))
cp.execFileSync(process.execPath,['-'],{input:test.replace(marker,"str('diff','--name-only',base,'"+rev+"')"),stdio:['pipe','inherit','inherit']})
console.log('18',hash(man),rows.length)
