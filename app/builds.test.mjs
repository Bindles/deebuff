import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {builds,selectDevice} from './builds.mjs'
const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'deebuff-builder-test-'))
const cli=(cmd,...args)=>execFileSync(cmd,args,{cwd,encoding:'utf8',windowsHide:true,stdio:'pipe'}).trim()
const dispatch=(...args)=>cli(process.execPath,'dispatch.mjs',...args)
for(const f of ['app','dispatch.mjs','cards.json','roadmap.html','.gitignore'])fs.cpSync(f,path.join(cwd,f),{recursive:true})
cli('git','init','-qb','main')
cli('git','add','.')
cli('git','-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','fixture')
dispatch('board')
const ledger=()=>JSON.parse(fs.readFileSync(path.join(cwd,'.git/deebuff/queue.json')))
const {builder,assigned}=await import(pathToFileURL(path.join(cwd,'app/pair/build.mjs')))
const fixture=builder(cwd,'legion',async()=> 'export function countItems(items){return items.length}\n')
const state={items:[{id:'21'}],devices:[{name:'legion',status:'open',writer:{online:false,armed:true}}],slots:2,version:0}
const api=async(route,body)=>{
 if(route==='/state')return state
 if(route==='/action'){
  dispatch('create','22',JSON.stringify(body.card))
  return {id:'22',state:{version:ledger().events.length}}
 }
 assert.equal(route,'/devices/legion')
 fixture.arm(assigned('legion',body.card.id,body.card.symbol))
}
const q=builds(cwd,api)
try{
 const data={action:'newBuild',symbol:'countItems',task:'Count entries',proof:'Empty returns zero'}
 await q.action(data)
 await q.tick()
 assert.equal(q.view().length,1)
 await assert.rejects(q.action(data),/Already/)
 state.devices[0].writer.online=true
 assert(!selectDevice({...state,slots:0}))
 assert(!selectDevice({...state,items:[{owner:'writer-legion',status:'review'}]}))
 await q.tick()
 for(let i=0;i<60&&!fixture.view().armed;i++)await wait(50)
 assert(fixture.view().armed)
 assert.equal(fixture.handle('/work'),'WAIT\n')
 await wait(20)
 const [head,...lines]=fixture.handle('/work').split('\n')
 const id=head.split(' ')[1]
 const receipt=code=>fixture.handle('/result/'+id,Buffer.from('PATCH '+'a'.repeat(40)+'\n'+code).toString('base64'))
 assert.equal(receipt('different source'),false)
 assert.match(receipt(lines.join('\n')),/Submitted/)
 assert.match(receipt(lines.join('\n')),/Already/)
 const job=ledger().jobs['22']
 assert.equal(job.status,'review')
 assert.equal(cli('git','-C',job.dir,'diff','--name-only',job.base,'HEAD'),'app/modules/legion-22/index.mjs')
 assert.equal(cli('git','status','--porcelain','--untracked-files=no'),'')
 assert.equal(q.view().length,0)
 console.log('PASS offline queue, exclusive writer, validated return, scoped review commit and replay')
}finally{q.close()}
