// Reaproveita o suporte de teste e somente as preparações sintéticas históricas.
const fs=require('fs'),E=require('./env.cjs')
const suite=fs.readFileSync('check18.cjs','utf8')
const old=E.file('tests/plat02/ret01/attack09.txt')
const fixture=old.slice(old.indexOf('const room='),old.indexOf('const startCombat='))
const e2e=E.file('tests/plat02/e2e/base.txt')
const provision=e2e.slice(e2e.indexOf('function gear'),e2e.indexOf('async function setup'))
fs.writeFileSync('extra18.cjs',suite.slice(0,suite.indexOf(' const base=JSON')).replace('checks18.json','extra18.json')+
E.file('tests/plat02/dep03b2/extra.txt').replace('// CENARIO',fixture).replace('// KIT',provision)+
suite.slice(suite.indexOf('\n}\nrun().catch')).replace('check18.cjs','extra18.cjs'))
require('./extra18.cjs')
