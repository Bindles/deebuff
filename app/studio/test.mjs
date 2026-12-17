import {prepare,unpack} from './queue.js'
assert.equal(unpack(prepare([],'B','One task')).account,'B')
assert.throws(()=>prepare([{text:'[Account A]\nOne task',state:'review'}],'C','one  TASK'))
assert.equal(prepare([{text:'One task',state:'done'}],'','One task'),'One task')
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
if(process.platform!=='win32')throw Error('The isolated host fixture is Windows-only')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'deebuff-studio-'))
const root=path.join(tmp,'demo')
const call=q=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL('host.mjs',import.meta.url))],{input:JSON.stringify(q),encoding:'utf8',env:{...process.env,DEEBUFF_TEST_ROOT:root}}))
try{
 assert.deepEqual(call({action:'list'}).projects,[])
 const first={action:'create',name:'Example',text:'A literal string $(echo test)'}
 assert.equal(call(first).projects[0].tasks[0].text,first.text)
 assert(fs.existsSync(path.join(root,'Example','.git','HEAD')))
 assert(call({...first,name:'eXample'}).error)
 assert(call({...first,name:'../escape'}).error)
 assert(call({action:'run'}).error)
 const next=call({action:'task',name:'Example',text:'Second note'})
 assert.equal(next.projects[0].tasks.length,2)
 const id=next.projects[0].tasks[0].id
 assert.equal(call({action:'decision',name:'Example',id,state:'review'}).projects[0].tasks[0].state,'review')
 assert(call({action:'decision',name:'Example',id,state:'bogus'}).error)
 fs.mkdirSync(path.join(root,'Existing'))
 assert(call({...first,name:'Existing',action:'task'}).error)
 assert.equal(call({action:'list'}).projects.length,1)
 console.log('PASS isolated Git creation, task notes, review state, literal text, collision and unknown action refusal')
}finally{fs.rmSync(tmp,{recursive:true,force:true})}

import {summary} from './relay.mjs'
const fixture={devices:[{name:'alienware',project:'DB-41-01234567',status:'open',stage:'Fetched'}],reports:[{device:'legion',project:'DB-41-01234567',text:'wrong machine'}]}
assert.equal(summary(fixture).report,null)
fixture.reports.push({device:'alienware',project:'DB-41-01234567',text:'fictional evidence',kind:'DONE',secret:'hidden'})
assert.equal(summary(fixture).report.text,'fictional evidence')
assert(!JSON.stringify(summary(fixture)).includes('hidden'))
console.log('PASS fictional paired report filtering')
