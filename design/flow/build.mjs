import fs from 'node:fs'
const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8')
const fixture=read('../../fixtures/artex/artex.json')
if(!JSON.parse(fixture).fictional||/[<>&]/.test(fixture))throw Error('Expected reviewed demo fixture')
fs.writeFileSync('artex.html',read('prototype.html').replace('FIXTURE',()=>fixture))
