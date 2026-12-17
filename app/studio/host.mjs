import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'

// Only this program runs under the paired key. No shell or caller-supplied commands.
process.umask(0o077)
const test=process.platform==='win32'&&process.env.DEEBUFF_TEST_ROOT
const root=test||path.join(os.homedir(),'Deebuff')
const valid=s=>typeof s==='string'&&/^[a-z][a-z0-9_-]{0,47}$/i.test(s)
function requireSafe(ok,msg){if(!ok)throw Error(msg)}
function directory(p){
 const st=fs.lstatSync(p,{throwIfNoEntry:false})
 return st?.isDirectory()&&!st.isSymbolicLink()
}
function git(cwd,...args){
 return execFileSync('git',['--no-optional-locks','-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false',...args],{cwd,encoding:'utf8',timeout:5000,stdio:['ignore','pipe','ignore']}).trim()
}
function read(dir){
 const file=path.join(dir,'.deebuff.json')
 if(!directory(dir)||!directory(path.join(dir,'.git'))||!fs.lstatSync(file,{throwIfNoEntry:false})?.isFile())return
 const data=JSON.parse(fs.readFileSync(file,'utf8'))
 if(data.version!==1||!Array.isArray(data.tasks))return
 return data
}
function save(dir,p){
 const tmp=path.join(dir,'.deebuff-'+randomUUID())
 fs.writeFileSync(tmp,JSON.stringify(p,null,2),{flag:'wx'})
 fs.renameSync(tmp,path.join(dir,'.deebuff.json'))
}
const toolNames=['git','node','python3','ruby','cargo','rustc','freebuff','ollama']
function run(q){
 requireSafe(['list','create','task','decision'].includes(q?.action),'Unknown action')
 if(!fs.existsSync(root))fs.mkdirSync(root)
 requireSafe(directory(root),'Workspace path unavailable')
 if(q.action!=='list'){
  requireSafe(valid(q.name),'Use a short name starting with a letter')
  const dir=path.join(root,q.name)
  if(q.action!=='decision')requireSafe(typeof q.text==='string'&&q.text.trim()&&q.text.length<=3000,'Enter a task under 3000 characters')
  if(q.action==='create'){
   requireSafe(!fs.readdirSync(root).some(n=>n.toLowerCase()===q.name.toLowerCase()),'Project already exists')
   fs.mkdirSync(dir)
   git(dir,'init','-q','--template=','-b','main')
   fs.writeFileSync(path.join(dir,'.gitignore'),'.deebuff.json\n.env*\nnode_modules/\ntarget/\n',{flag:'wx'})
   fs.writeFileSync(path.join(dir,'README.md'),'# '+q.name+'\n',{flag:'wx'})
   save(dir,{version:1,tasks:[]})
  }
  const data=read(dir)
  requireSafe(data,'Unknown project')
  if(q.action==='decision'){
   const task=data.tasks.find(t=>t.id===q.id)
   requireSafe(task&&['queued','review','done'].includes(q.state),'Invalid decision')
   task.state=q.state
   task.at=Date.now()
  }else data.tasks.unshift({id:randomUUID(),at:Date.now(),text:q.text.trim(),state:'queued'})
  save(dir,data)
 }
 const projects=[]
 for(const name of fs.readdirSync(root).filter(valid)){
  const dir=path.join(root,name)
  const p=read(dir)
  if(!p)continue
  let commit=null
  try{commit=git(dir,'rev-parse','--verify','--short','HEAD')}catch{}
  projects.push({name,commit,tasks:p.tasks})
 }
 const tools=toolNames.filter(t=>process.env.PATH.split(path.delimiter).some(d=>{
  try{fs.accessSync(path.join(d,t),fs.constants.X_OK);return true}catch{return false}
 }))
 return {machine:os.hostname(),tools,free:os.freemem(),projects}
}
try{
 const raw=fs.readFileSync(0,'utf8')
 requireSafe(raw.length<=16000,'Request too large')
 console.log(JSON.stringify(run(JSON.parse(raw))))
}catch(e){console.log(JSON.stringify({error:e.code?'Workspace operation failed':e.message.slice(0,120)}))}
