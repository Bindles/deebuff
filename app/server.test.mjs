import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'deebuff-app-'))
const cli=(dir,cmd,...args)=>execFileSync(cmd,args,{cwd:dir,encoding:'utf8',windowsHide:true}).trim()
const git=(dir,...args)=>cli(dir,'git',...args)
const setup=dir=>{git(dir,'config','user.name','Fixture');git(dir,'config','user.email','test@example.invalid')}
for(const f of ['app','dispatch.mjs','cards.json','roadmap.html','.gitignore'])fs.cpSync(f,path.join(cwd,f),{recursive:true})
git(cwd,'init','-qb','main');setup(cwd);git(cwd,'add','.');git(cwd,'commit','-qm','base')
const port=String(49000+Math.floor(Math.random()*9000)),origin='http://127.0.0.1:'+port
const proc=spawn(process.execPath,['app/server.mjs'],{cwd,env:{...process.env,DEEBUFF_PORT:port,DEEBUFF_DEVICES_DIR:path.join(cwd,'devices'),DEEBUFF_DEVICE_SELFTEST:'1'},windowsHide:true})
const run=(...args)=>cli(cwd,process.execPath,'dispatch.mjs',...args)
async function state(){return (await fetch(origin+'/state')).json()}
async function post(action,extras={},status=200,source=origin){
 const r=await fetch(origin+'/action',{method:'POST',headers:{Origin:source,'Content-Type':'application/json'},body:JSON.stringify({id:'22',version:(await state()).version,message:'Test decision',action,...extras})})
 const v=await r.json()
 assert.equal(r.status,status,JSON.stringify(v.error));return v.state
}
try{
 await once(proc.stdout,'data')
 await post('claim',{},403,'https://example.invalid')
 const card={title:'A local test',task:'Create file',proof:'Test exists',scope:'example/one'}
 await post('create',{card:{...card,scope:'../root'}},409)
 await post('create',{card})
 const result=await post('claim')
 const job=result.items.at(-1)
 assert.equal(job.id,'22');assert(job.setup)
 await post('accept',{},409)
 await post('reply',{version:0},409)
 const stream=await fetch(origin+'/events',{signal:AbortSignal.timeout(10000)})
 const reader=stream.body.getReader()
 await reader.read()
 run('report','22','Progress via CLI')
 const update=await reader.read()
 assert.match(new TextDecoder().decode(update.value),/Progress via CLI/)
 await reader.cancel()
 await post('reply')
 assert.match(run('brief','22'),/Test decision/)
 run('block','22','blocked')
 await post('revise',{message:'resolved'})
 assert.match(run('brief','22'),/resolved/)
 setup(job.dir)
 fs.mkdirSync(path.join(job.dir,card.scope),{recursive:true})
 fs.writeFileSync(path.join(job.dir,card.scope,'test.txt'),'fictional change')
 git(job.dir,'add','.');git(job.dir,'commit','-qm','change')
 run('submit','22','verified')
 const {patch,sha}=await (await fetch(origin+'/diff/22')).json()
 assert.match(patch,/fictional change/)
 await post('accept',{sha:'invalid'},409)
 assert.equal((await post('accept',{sha})).items.at(-1).status,'done')
 for(const name of ['alienware','legion']){
  const r=await fetch(origin+'/devices/'+name),v=await r.json()
  assert.equal(r.status,200);assert.equal(v.paired,false);assert.equal(v.status,'closed')
  assert.match(v.desktop,new RegExp(name+'\\.curl'))
 }
 assert.equal((await state()).reports.length,0)
 const device=(name,action)=>fetch(origin+'/devices/'+name,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({action})})
 const waitDevice=async(name,status)=>{for(let i=0;i<80;i++){const v=await (await fetch(origin+'/devices/'+name)).json();if(v.status===status)return v;await new Promise(r=>setTimeout(r,100))}throw Error(name+' did not reach '+status)}
 assert.equal((await device('legion','start')).status,200)
 assert.equal((await waitDevice('legion','open')).status,'open')
 const blocked=await device('alienware','start'),body=await blocked.json()
 assert.equal(blocked.status,409);assert.match(body.error,/Close the other device/)
 assert.equal((await device('legion','stop')).status,200)
 await waitDevice('legion','closed')
 assert.equal((await device('alienware','start')).status,200)
 assert.equal((await waitDevice('alienware','open')).status,'open')
 assert.equal((await device('alienware','stop')).status,200)
 await waitDevice('alienware','closed')
 console.log('PASS per-device routes, isolated profiles and one-window transfer guard')
 console.log('PASS private origin, scoped cards, assignment, live update, reply, resume, pinned review and local integration')
}finally{proc.kill()}
