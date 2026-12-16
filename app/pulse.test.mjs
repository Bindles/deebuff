import {pulse} from './pulse.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {setTimeout as sleep} from 'node:timers/promises'
const base=fs.mkdtempSync(path.join(os.tmpdir(),'deebuff-pulse-'))
const file=path.join(base,'state.json')
const snapshot=()=>({end:Date.now()+60000,rows:[{checkoutId:'one',name:'test',rootIndex:0,relativePath:''}]})
let finish,calls=0
const p=pulse(file,snapshot,[base],async (prompt,signal)=>{
 calls++
 if(calls===1)await new Promise(r=>finish=r)
 if(prompt.includes('hold this'))await new Promise((_,fail)=>signal.addEventListener('abort',()=>fail(Error('cancelled'))))
 return {answer:'ok'}
})
async function until(f){for(let i=0;i<120;i++){if(f())return;await sleep(40)}throw Error('Timed out')}
try{
 await p.action({action:'pause'})
 const req={id:'one',task:'inspect',target:'local',follow:true}
 await p.action(req)
 await assert.rejects(p.action(req),/Already/)
 await sleep(100)
 assert.equal(calls,0)
 await p.action({action:'resume'})
 await until(()=>finish)
 fs.writeFileSync(path.join(base,'change.js'),'first')
 fs.writeFileSync(path.join(base,'.env'),'skip')
 await until(()=>p.delta(0).events.length>0)
 assert.deepEqual(p.delta(0).events[0].files,['change.js'])
 assert.equal(p.delta(1).events.length,0)
 finish()
 await until(()=>p.state().jobs.filter(j=>j.state==='done').length===2)
 assert.equal(calls,2)
 assert(p.state().jobs[1].rechecked)
 assert(!p.state().jobs[0].follow)
 const job=await p.action({...req,task:'hold this'})
 await until(()=>calls===3)
 await p.action({action:'cancel',key:job.key})
 await until(()=>p.state().jobs[0].answer==='Stopped')
 assert.equal(p.state().jobs[0].state,'cancelled')
 console.log('PASS live source changes, scoped cursor, pause, automatic recheck, cancellation')
}finally{p.close()}
