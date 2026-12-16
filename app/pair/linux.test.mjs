import {linux} from './linux.mjs'
import {setTimeout as wait} from 'node:timers/promises'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'deebuff-linux-'))
const a=linux(dir,true)
const bash='C:/Program Files/Git/usr/bin/bash.exe'
const {execFile}=await import('node:child_process')
const run=(cmd)=>new Promise((resolve,reject)=>execFile(bash,['-c','export HOME=$PWD PATH=/usr/bin:/mingw64/bin:$PATH; '+cmd],{cwd:dir,timeout:8000,windowsHide:true},(err,out,stderr)=>err?reject(new Error(stderr)):resolve(out)))
try{
 a.control('start')
 for(let i=0;i<50&&a.view().status==='starting';i++)await wait(100)
 const s=a.view()
 assert(s.command,s.issue)
 await assert.rejects(run(s.command.replace(/sha256\/\/[A-Za-z0-9+/]+=*/, 'sha256//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=')))
 assert(!a.view().paired)
 assert.match(await run(s.command),/paired/)
 const cmd=s.command.split(' && ').at(-1).slice(0,-1)
 for(const project of ['Alpha','Beta']){
  a.control('publish',{project,task:'This is a scoped test'})
  assert.match(await run(cmd),new RegExp('Project: '+project))
 }
 await assert.rejects(run(s.command))
 assert(a.view().at)
 assert(linux(dir,true).view().paired)
 a.control('clear')
 assert.match(await run(cmd),/No task/)
 a.control('forget')
 assert(!linux(dir,true).view().paired)
 console.log('PASS encrypted enrollment, authenticated reads, project switch and replay denial')
}finally{a.control('stop')}

