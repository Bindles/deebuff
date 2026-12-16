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
const runIn=(cwd,cmd)=>new Promise((resolve,reject)=>execFile(bash,['-c','export HOME=$PWD PATH=/usr/bin:/mingw64/bin:$PATH; '+cmd],{cwd,timeout:8000,windowsHide:true},(err,out,stderr)=>err?reject(new Error(stderr)):resolve(out)))
const run=cmd=>runIn(dir,cmd)
try{
 a.control('start')
 for(let i=0;i<50&&a.view().status==='starting';i++)await wait(100)
 const s=a.view()
 assert(s.command,s.issue)
 await assert.rejects(run(s.command.replace(/sha256\/\/[A-Za-z0-9+/]+=*/, 'sha256//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=')))
 assert(!a.view().paired)
 assert.match(await run(s.command),/paired/)
 const cmd=s.command.split(' && ').at(-1).slice(0,-1)
 let old
 for(const project of ['Alpha','Beta']){
  a.control('publish',{project,task:'This is a scoped test'})
  assert.match(await run(cmd),new RegExp('Project: '+project))
  const desktop=cmd.replace('/brief','/desktop')
  const task=await run(desktop)
  const report=task.match(/curl -q .*<<'DEEBUFF_REPORT'/)[0].replace("<<'DEEBUFF_REPORT'",'')
  if(old)await assert.rejects(run("echo 'DONE old' | "+old))
  old=report
  await assert.rejects(run("echo 'DONE unauthorized' | "+report.replace(/-K "[^"]+"/,'-k')))
  await assert.rejects(run("echo 'oops' | "+report))
  assert.match(await run("echo 'BLOCKED awaiting review' | "+report),/received/)
  const post=task.match(/curl -q [^\n]+\nDONE [^\n]+\nDEEBUFF_REPORT/)[0].replace('DONE summary of work and evidence here','DONE 997 entries ✓\nsecond line')
  assert.match(await run(post),/received/)
  assert.match(await run(post),/Already received/)
  assert.match(await run(desktop),/Already reported/)
  assert.equal(a.latest()[0].text,'997 entries ✓\nsecond line')
  assert.equal(a.latest()[0].project,project)
 }
 assert.equal(linux(dir,true).latest().length,4)
 await assert.rejects(run(s.command))
 assert(a.view().at)
 assert(linux(dir,true).view().paired)
 a.control('clear')
 assert.match(await run(cmd),/No task/)
 a.control('forget')
 assert(!linux(dir,true).view().paired)
 console.log('PASS encrypted enrollment, authenticated reads, project switch and replay denial')
}finally{a.control('stop')}
const dir2=fs.mkdtempSync(path.join(os.tmpdir(),'deebuff-legion-'))
const b=linux(dir2,true,()=>{},'legion')
try{
 b.control('start')
 for(let i=0;i<50&&b.view().status==='starting';i++)await wait(100)
 const s=b.view()
 assert.equal(s.status,'open',s.issue)
 assert.match(s.command,/legion\.curl/)
 assert.match(await runIn(dir2,s.command),/Legion paired/)
 assert.match(await runIn(dir2,'cat "$HOME/.config/deebuff/legion.curl"'),/Authorization: Bearer [0-9a-f]{64}/)
 assert(!fs.existsSync(path.join(dir2,'.config/deebuff/alienware.curl')))
 assert.match(b.view().desktop,/legion\.curl/)
 b.control('publish',{project:'Legion',task:'Scoped duo test'})
 const cmd=s.command.split(' && ').at(-1).slice(0,-1)
 const task=await runIn(dir2,cmd.replace('/brief','/desktop'))
 const report=task.match(/curl -q .*<<'DEEBUFF_REPORT'/)[0].replace("<<'DEEBUFF_REPORT'",'')
 assert.match(await runIn(dir2,"echo 'DONE legion smoke ok' | "+report),/received/)
 assert.equal(b.latest()[0].text,'legion smoke ok')
 assert.equal(b.latest()[0].project,'Legion')
 const pending=b.control('publish',{project:'Example',task:'PROJECT_V1 task example'}).brief
 b.control('publish',{project:'Later',task:'Another brief'})
 const repair=b.control('inboxSetup',{project:'Legion project service',task:'Example setup'}).brief
 assert.equal(repair.next[0].id,pending.id)
 assert.equal(repair.next[1].project,'Later')
 const repairReport=(await runIn(dir2,cmd.replace('/brief','/desktop'))).match(/curl -q .*<</)[0].slice(0,-2)
 await runIn(dir2,"echo 'DONE setup' | "+repairReport)
 assert.equal(b.view().brief.id,pending.id)
 console.log('PASS legion enrollment uses its own profile, labels and report inbox')
}finally{b.control('stop')}

const base=fs.mkdtempSync(path.join(os.tmpdir(),'duo-'))
const commits=[]
const fixtures={generate:async()=> 'export function sample(){return 1}\n',submit:(peer,j,sha)=>{commits.push({peer,sha});return 'test'}}
const peers=['alienware','legion'].map(name=>linux(path.join(base,name),true,()=>{},name,fixtures))
const [host,partner]=peers
try{
 for(const p of peers){
  p.control('start')
  for(let i=0;i<60&&p.view().status==='starting';i++)await wait(100)
  await runIn(base,p.view().command)
  p.control('stop')
  while(p.view().status!=='closed')await wait(50)
  for(const project of ['One','Two'])p.control('publish',{project,task:'Test'})
 }
 assert.equal(linux(path.join(base,'alienware'),true).view().brief.next.length,1)
 assert.throws(()=>host.control('publish',{project:'Two',task:'Test'}),/Already/)
 host.control('start',{partner})
 for(let i=0;i<60&&host.view().status==='starting';i++)await wait(100)
 assert(host.view().expires>Date.now()+21590000,host.view().issue)
 for(const [i,p] of peers.entries()){
  const ip=' --interface 127.0.0.'+(i+1)+' '
  const url='https://127.0.0.1:'+host.view().endpointPort+'/desktop'
  const get=n=>'curl -q -fsS'+ip+'-K "$HOME/.config/deebuff/'+n+'.curl" '+url
  await assert.rejects(runIn(base,get(i?'alienware':'legion')))
  const task=await runIn(base,get(i?'legion':'alienware'))
  const post=task.match(/curl -q .*<</)[0].slice(0,-2).replace('-q ', '-q'+ip)
  await runIn(base,"echo 'UPDATE started' | "+post)
  assert.equal(p.view().brief.project,'One')
  await runIn(base,"echo 'DONE verified' | "+post)
  await assert.rejects(runIn(base,"echo 'DONE verified' | "+post))
  assert.equal(p.view().brief.project,'Two')
  assert.equal(p.latest().length,2)
  p.writer.arm({symbol:'sample',card:'23'})
  const peer=i?'legion':'alienware'
  const setup=await runIn(base,get(peer))
  const source=await runIn(base,get(peer).replace('/desktop','/writer'))
  const {createHash}=await import('node:crypto')
  assert(setup.includes(createHash('sha256').update(source).digest('hex')))
  const client=source.replace('https://10.0.0.184:47832',url.replace('/desktop','')).replace('curl -q','curl -q'+ip).replace('sleep 8','sleep 0.15').replace('sleep 2','exit 0')
  fs.writeFileSync(path.join(base,'test.sh'),client)
  await runIn(base,'bash test.sh '+peer)
  assert.equal(p.writer.view().state,'review')
  assert.equal(commits[i].peer,peer)
  p.writer.stop()
 }
 console.log('PASS simultaneous pinned clients, separate inboxes, queue advancement and two isolated writer commits')
}finally{for(const p of peers)p.control('stop')}
