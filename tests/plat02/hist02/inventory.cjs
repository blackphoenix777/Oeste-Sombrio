const fs=require('fs'),{execFileSync:exec}=require('child_process'),ok=require('assert/strict')
const docker=(...args)=>exec('docker',['--context','desktop-linux',...args],{encoding:'utf8'}).trim()
ok.equal(docker('context','inspect','desktop-linux','--format','{{.Endpoints.docker.Host}}'),'npipe:////./pipe/dockerDesktopLinuxEngine')
const list=(...args)=>docker(...args).split('\n').filter(Boolean).sort()
const got={containers:list('ps','-a','--no-trunc','--format','{{.ID}} {{.Status}}').map(t=>t.split(' ')[0]),networks:list('network','ls','-q','--no-trunc'),volumes:list('volume','ls','-q'),images:list('image','ls','--no-trunc','--format','{{.ID}} {{.Repository}} {{.Tag}}'),debug:list('system','df','-v').filter(l=>l.includes('desktop-docker-debug-service')).map(l=>l.split(' ')[0])}
const n='prior.json'
if(process.argv[2]==='before')fs.writeFileSync(n,JSON.stringify(got),{flag:'wx'})
else ok.deepEqual(got,JSON.parse(fs.readFileSync(n)))
console.log(Object.fromEntries(Object.entries(got).map(([k,v])=>[k,v.length])))
