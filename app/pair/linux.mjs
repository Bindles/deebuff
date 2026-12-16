import {builder} from './build.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomBytes,X509Certificate} from 'node:crypto'
import {spawn,execFileSync} from 'node:child_process'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
const script=fileURLToPath(new URL('./linux.ps1',import.meta.url))
const hash=b=>createHash('sha256').update(b).digest()
const token=()=>randomBytes(32).toString('hex')
const label=device=>device==='legion'?'Legion':'Alienware'
export function linux(dir,test=false,onReport=()=>{},device='alienware',fixtures={}){
 const config='"$HOME/.config/deebuff/'+device+'.curl"'
 const name=label(device)
 fs.mkdirSync(dir,{recursive:true,mode:0o700})
 const writer=builder(dir,device,test?fixtures.generate:undefined,test?fixtures.submit:undefined)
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
 let partner=null
 let child,status='closed',command='',url='',pin='',expires=0,issue=''
 const reports=()=>read('reports.json',[])
 const latest=()=>reports().slice(-30).reverse()
 function current(){
  const b=read('brief.json')
  if(b&&!b.id){b.id=token().slice(0,32);write('brief.json',b)}
  if(b?.next?.length&&reports().some(r=>r.id===b.id&&r.kind==="DONE")){
   const [first,...next]=b.next
   write("brief.json",{...first,next});return {...first,next}
  }
  return b
 }
 function view(){
  const device=read('device.json'),brief=current()
  return {endpointPort:test&&url?new URL(url).port:undefined,duo:!!partner,status,command,expires,issue,paired:!!device,at:device?.at,capabilities:device?.capabilities,brief,
    reports:latest(),
    desktop:'In this Desktop chat, when I say “Deebuff”, run this read-only fetch once and follow the current brief and reporting instructions. Never print the curl profile or credentials. Do not poll. Start now.\n\ncurl -q -fsS -K '+config+' https://10.0.0.184:47832/desktop',
    fetch:device?'curl -q -fsS -K '+config+' https://10.0.0.184:47832/brief':null}
 }
 function control(action,data={}){
  if(action==='stop'||action==='forget'){
   child?.kill();command=''
   if(action==='forget'){
    writer.stop()
    for(const n of ['device.json','brief.json'])if(fs.existsSync(file(n)))fs.unlinkSync(file(n))
   }
   return view()
  }
  if(action==='publish'||action==='inboxSetup'){
   const {project,task}=data
   if(!read('device.json')?.at)throw Error('Wait for the first authenticated fetch')
   if(typeof project!=='string'||typeof task!=='string'||!project.trim()||!task.trim()||project.length>90||task.length>5000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(task+project))throw Error('Enter a project and a short task.')
   const active=current(),item={id:token().slice(0,32),project,task,at:new Date().toISOString()}
   if(action==='inboxSetup'){
    if(device!=='legion'||project!=='Legion project service')throw Error('Invalid inbox setup')
    if(active?.task.startsWith('PROJECT_V1 ')&&!reports().some(r=>r.id===active.id&&r.kind==='DONE')){
     if(active.desktopAt&&!reports().some(r=>r.id===active.id&&r.kind==='BLOCKED'))throw Error('A project delivery is still in progress.')
     const {next=[],...pending}=active
     write('brief.json',{...item,next:[pending,...next]})
     return view()
    }
   }
   if(active&&!reports().some(r=>r.id===active.id&&r.kind==='DONE')){
    const next=active.next||[]
    if(next.length>=20)throw Error('This device already has 20 waiting tasks.')
    if([active,...next].some(b=>b.project===project&&b.task===task))throw Error('Already in this queue.')
    write('brief.json',{...active,next:[...next,item]})
   }else write('brief.json',item)
   return view()
  }
  if(action==='clear'){
   const [first,...next]=current()?.next||[]
   if(first)write('brief.json',{...first,next})
   else if(fs.existsSync(file('brief.json')))fs.unlinkSync(file('brief.json'))
   return view()
  }
  if(action!=='start'||child)throw Error('Wait for the receiver to close.')
  pin=certificate()
  partner=data.partner?.handle && device==='alienware' && read('device.json')?.at && data.partner.view().at ? data.partner : null
  const long=!!read('device.json')?.at
  const duration=long?21600000:540000
  const code=token().slice(0,24)
  status='starting';issue=''
  child=spawn(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-File',script,'-Store',dir,'-Device',partner?'duo':device,...(long?['-Extended']:[]),...(test?['-SelfTest']:[])],{windowsHide:true,stdio:['pipe','pipe','pipe']})
  const proc=child
  proc.stdin.on('error',()=>{})
  proc.stderr.on('data',b=>{issue=b.toString().split('\n')[0].slice(0,180)})
  const timer=setTimeout(()=>proc.kill(),duration+60000)
  proc.on('error',e=>{issue=e.message})
  proc.on('close',()=>{clearTimeout(timer);status='closed';command='';child=null;partner=null})
  createInterface({input:proc.stdout}).on('line',line=>{
   if(line.startsWith('FAILED ')){issue=line.slice(7,180);return}
   if(line.startsWith('READY ')){
    status='open';expires=Date.now()+duration;timer.refresh()
    url='https://'+(test?'127.0.0.1':'10.0.0.184')+':'+Number(line.slice(6))
    if(!read('device.json'))command='(umask 077; mkdir -p "$HOME/.config/deebuff" && f=$(mktemp "$HOME/.config/deebuff/transfer.XXXXXX") && curl -q -kfSs --noproxy "*" --pinnedpubkey "sha256//'+pin+'" -o "$f" "'+url+'/join/'+code+'/$(nproc)/$(command -v git >/dev/null && echo 1 || echo 0)/$(command -v node >/dev/null && echo 1 || echo 0)/$(command -v freebuff >/dev/null && echo 1 || echo 0)" && mv "$f" '+config+' && curl -q -fsS -K '+config+' '+url+'/brief)'
    return
   }
   if(line.startsWith('LEGION ')&&partner)return partner.handle('REQUEST '+line.slice(7),proc,url)
   handle(line,proc,url,code)
  })
  return view()
 }
 function handle(line,proc,url,code=null){
   if(!line.startsWith('REQUEST '))return
   const send=(ok,text)=>proc.stdin.write((ok?'200 ':'403 ')+Buffer.from(text).toString('base64')+'\n')
   const [,route,bearer,payload]=line.split(' ')
   const device=read('device.json')
   const join=new RegExp('^/join/'+code+'/([1-9][0-9]{0,2})/([01])/([01])/([01])$').exec(route)
   if(code&&!device&&join&&command){
    const key=token()
    write('device.json',{hash:hash(key).toString('hex'),capabilities:{threads:+join[1],git:join[2]==='1',node:join[3]==='1',cli:join[4]==='1'}})
    command=''
    return send(true,'insecure\npinnedpubkey = "sha256//'+pin+'"\nnoproxy = "*"\nheader = "Authorization: Bearer '+key+'"\n')
   }
   if(!bearer||device?.hash!==hash(bearer).toString('hex'))return send(false,'Denied')
   try{
    const response=writer.handle(route,payload)
    if(response!==null)return response===false?send(false,'Rejected'):send(true,response)
    if(route==='/desktop'){
     const setup=writer.setup(url,config)
     if(setup)return send(true,setup)
    }
   }catch{return send(false,'Worker unavailable')}
   const brief=current()
   if(route.startsWith('/result/')){
    if(!brief?.desktopAt||route!=='/result/'+brief.id||!payload||payload==='-')return send(false,'Inactive task')
    const raw=Buffer.from(payload,'base64').toString('utf8').trim()
    const match=/^(DONE|BLOCKED|UPDATE)\s+([\s\S]+)$/.exec(raw)
    if(!match||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ufffd]/.test(raw))return send(false,'Invalid text')
    const [,kind,text]=match
    const all=reports(),previous=all.filter(r=>r.id===brief.id)
    if(previous.some(r=>r.kind===kind&&r.text===text))return send(true,'Already received\n')
    if(previous.some(r=>r.kind==='DONE')||previous.length>=20)return send(false,'Task closed')
    const report={id:brief.id,project:brief.project,title:brief.task.split('\n')[0].slice(0,160),at:new Date().toISOString(),kind,text}
    write('reports.json',[...all,report])
    send(true,'Report received by Deebuff\n')
    current()
    onReport(report)
    return
   }
   if(!['/brief','/desktop'].includes(route))return send(false,'Denied')
   device.at=new Date().toISOString()
   write('device.json',device)
   if(brief&&route==='/desktop'){
    if(reports().some(r=>r.id===brief.id&&r.kind==='DONE'))return send(true,'Already reported. Stop without repeating this task.\n')
    brief.desktopAt=device.at
    write('brief.json',brief)
    return send(true,[
     'Deebuff task for '+brief.project,brief.task,
     'Report back automatically in this same turn. Only send a short summary of checks, measured values and blockers. No secrets, source code, private paths or chat logs. Do not change projects or edit files unless explicitly assigned to this checkout.',
     'Use this command. Replace the sample body with a plain text result under 2000 bytes starting with DONE, BLOCKED or UPDATE. Keep the quoted delimiter. Never execute the response.',
     'curl -q -fsS --max-time 15 -K '+config+' --data-binary @- '+url+'/result/'+brief.id+" <<'DEEBUFF_REPORT'",
     'DONE summary of work and evidence here','DEEBUFF_REPORT',
     'If delivery fails, keep the result for retry after the operator reopens the window. Stop after this task.'
    ].join('\n\n').replace(/(DEEBUFF_REPORT')\n\n/,'$1\n').replace('\n\nDEEBUFF_REPORT\n','\nDEEBUFF_REPORT\n'))
   }
   if(brief?.task.startsWith('PROJECT_V1 ')&&reports().some(r=>r.id===brief.id&&r.kind==='DONE'))return send(true,'Inbox idle.\n')
   send(true,brief?'Project: '+brief.project+'\n'+brief.task+'\n':''+name+' paired. No task selected yet.\n')
 }
 return {control,view,latest,handle,writer}
}
