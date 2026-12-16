import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomBytes,X509Certificate} from 'node:crypto'
import {spawn,execFileSync} from 'node:child_process'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
const script=fileURLToPath(new URL('./linux.ps1',import.meta.url))
const hash=b=>createHash('sha256').update(b).digest()
const token=()=>randomBytes(32).toString('hex')
const config='"$HOME/.config/deebuff/alienware.curl"'
export function linux(dir,test=false){
 fs.mkdirSync(dir,{recursive:true,mode:0o700})
 const file=n=>path.join(dir,n)
 const read=(n,otherwise=null)=>fs.existsSync(file(n))?JSON.parse(fs.readFileSync(file(n))):otherwise
 function write(n,data){
  fs.writeFileSync(file(n+'.tmp'),JSON.stringify(data),{mode:0o600})
  fs.renameSync(file(n+'.tmp'),file(n))
 }
 function certificate(){
  if(!fs.existsSync(file('server.pfx'))){
   const run=(...args)=>execFileSync('openssl',args,{cwd:dir,windowsHide:true,stdio:'pipe'})
   try{
    run('req','-x509','-newkey','rsa:2048','-nodes','-days','365','-subj','/CN=Deebuff','-addext','subjectAltName=IP:10.0.0.184,IP:127.0.0.1','-keyout','key.pem','-out','server.pem')
    run('pkcs12','-export','-inkey','key.pem','-in','server.pem','-out','new.pfx','-passout','pass:','-keypbe','PBE-SHA1-3DES','-certpbe','PBE-SHA1-3DES','-macalg','sha1')
    fs.renameSync(file('new.pfx'),file('server.pfx'))
   }finally{if(fs.existsSync(file('key.pem')))fs.unlinkSync(file('key.pem'))}
  }
  return hash(new X509Certificate(fs.readFileSync(file('server.pem'))).publicKey.export({type:'spki',format:'der'})).toString('base64')
 }
 let child,status='closed',command='',url='',pin='',expires=0,issue=''
 function view(){
  const device=read('device.json'),brief=read('brief.json')
  return {status,command,expires,issue,paired:!!device,at:device?.at,capabilities:device?.capabilities,brief,
    fetch:device?'curl -q -fsS -K '+config+' https://10.0.0.184:47832/brief':null}
 }
 function control(action,data={}){
  if(action==='stop'||action==='forget'){
   child?.kill();command=''
   if(action==='forget'){
    for(const n of ['device.json','brief.json'])if(fs.existsSync(file(n)))fs.unlinkSync(file(n))
   }
   return view()
  }
  if(action==='publish'){
   const {project,task}=data
   if(!read('device.json')?.at)throw Error('Wait for the first authenticated fetch')
   if(typeof project!=='string'||typeof task!=='string'||!project.trim()||!task.trim()||project.length>90||task.length>5000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(task+project))throw Error('Enter a project and a short task.')
   write('brief.json',{project,task,at:new Date().toISOString()})
   return view()
  }
  if(action==='clear'){
   if(fs.existsSync(file('brief.json')))fs.unlinkSync(file('brief.json'))
   return view()
  }
  if(action!=='start'||child)throw Error('Wait for the receiver to close.')
  pin=certificate()
  const code=token().slice(0,24)
  status='starting';issue=''
  child=spawn(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-File',script,'-Store',dir,...(test?['-SelfTest']:[])],{windowsHide:true,stdio:['pipe','pipe','pipe']})
  const proc=child
  proc.stdin.on('error',()=>{})
  proc.stderr.on('data',b=>{issue=b.toString().split('\n')[0].slice(0,180)})
  const timer=setTimeout(()=>proc.kill(),600000)
  proc.on('error',e=>{issue=e.message})
  proc.on('close',()=>{clearTimeout(timer);status='closed';command='';child=null})
  createInterface({input:proc.stdout}).on('line',line=>{
   if(line.startsWith('READY ')){
    status='open';expires=Date.now()+540000
    url='https://'+(test?'127.0.0.1':'10.0.0.184')+':'+Number(line.slice(6))
    if(!read('device.json'))command='(umask 077; mkdir -p "$HOME/.config/deebuff" && f=$(mktemp "$HOME/.config/deebuff/transfer.XXXXXX") && curl -q -kfSs --noproxy "*" --pinnedpubkey "sha256//'+pin+'" -o "$f" "'+url+'/join/'+code+'/$(nproc)/$(command -v git >/dev/null && echo 1 || echo 0)/$(command -v node >/dev/null && echo 1 || echo 0)/$(command -v freebuff >/dev/null && echo 1 || echo 0)" && mv "$f" '+config+' && curl -q -fsS -K '+config+' '+url+'/brief)'
    return
   }
   if(!line.startsWith('REQUEST '))return
   const send=(ok,text)=>proc.stdin.write((ok?'200 ':'403 ')+Buffer.from(text).toString('base64')+'\n')
   const [,route,bearer]=line.split(' ')
   const device=read('device.json')
   const join=new RegExp('^/join/'+code+'/([1-9][0-9]{0,2})/([01])/([01])/([01])$').exec(route)
   if(!device&&join&&command){
    const key=token()
    write('device.json',{hash:hash(key).toString('hex'),capabilities:{threads:+join[1],git:join[2]==='1',node:join[3]==='1',cli:join[4]==='1'}})
    command=''
    return send(true,'insecure\npinnedpubkey = "sha256//'+pin+'"\nnoproxy = "*"\nheader = "Authorization: Bearer '+key+'"\n')
   }
   if(route!=='/brief'||!bearer||device?.hash!==hash(bearer).toString('hex'))return send(false,'Denied')
   device.at=new Date().toISOString()
   write('device.json',device)
   const brief=read('brief.json')
   send(true,brief?'Project: '+brief.project+'\n'+brief.task+'\n':'Alienware paired. No task selected yet.\n')
  })
  return view()
 }
 return {control,view}
}
