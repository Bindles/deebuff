import fs from 'node:fs'
import path from 'node:path'
import {randomBytes,createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../../',import.meta.url))
const script=fs.readFileSync(new URL('./writer.sh',import.meta.url),'utf8').replaceAll('\r\n','\n')
const digest=createHash('sha256').update(script).digest('hex')
const opts={cwd:root,windowsHide:true,encoding:'utf8',stdio:'pipe'}
const dispatch=(...args)=>execFileSync(process.execPath,['dispatch.mjs',...args],opts)
const ledger=()=>JSON.parse(fs.readFileSync(path.join(root,'.git/deebuff/queue.json')))
export async function codeFor({task,symbol}){
 const r=await fetch('http://127.0.0.1:11434/api/generate',{method:'POST',redirect:'error',signal:AbortSignal.timeout(240000),headers:{'Content-Type':'application/json'},
 body:JSON.stringify({model:'qwen35-fast:latest',stream:false,think:false,keep_alive:'60s',options:{num_ctx:4096,num_predict:600,temperature:0.1},
 prompt:'Write one small pure JavaScript function for Deebuff. Output raw ASCII JS only, starting with export function '+symbol+'(. No imports, external calls, globals with side effects, markdown, examples or prose. Under 1800 bytes. Requirement: '+task})})
 if(!r.ok)throw Error('Local inference unavailable')
 const code=(await r.json()).response.trim().replace(/^```[^\n]*\n/,'').replace(/\n```$/,'').trim().split('\n').map(l=>l.trimEnd()).join('\n')+'\n'
 if(!code.startsWith('export function '+symbol+'(')||Buffer.byteLength(code)>3400||/\b(import|require|eval|process|fetch|globalThis|window|document|Function)\b/.test(code))throw Error('Unexpected generated module')
 execFileSync(process.execPath,['--input-type=module','--check'],{...opts,input:code})
 return code
}
export function assigned(peer,card,symbol){
 const db=ledger(),job=db.jobs[card],def=db.extra?.find(c=>c[0]===card)
 if(!def||job?.owner!=='writer-'+peer||job.status!=='active'||job.scope!=='app/modules/'+peer+'-'+card||!/^[a-zA-Z][a-zA-Z0-9]{1,39}$/.test(symbol))throw Error('Claim a matching module card first')
 return {card,symbol,title:def[3],task:def[5]+' Acceptance: '+def[6],base:job.base,assignment:path.basename(job.dir)}
}
export function stage(peer,j,sha){
 const a=assigned(peer,j.card,j.symbol)
 if(j.base!==a.base||j.assignment!==a.assignment)throw Error('Stale checkout')
 const {dir,scope}=ledger().jobs[j.card]
 const git=(...args)=>execFileSync('git',['-C',dir,...args],opts).trim()
 if(git('rev-parse','HEAD')!==j.base||git('status','--porcelain'))throw Error('Checkout changed')
 const folder=path.join(dir,scope)
 fs.mkdirSync(folder,{recursive:true})
 if(fs.realpathSync(folder).toLowerCase()!==folder.toLowerCase())throw Error('Unexpected checkout path')
 fs.writeFileSync(path.join(folder,'index.mjs'),j.code,{flag:'wx'})
 git('add','--',scope+'/index.mjs')
 git('diff','--cached','--check')
 git('-c','user.name=Deebuff '+peer,'-c','user.email='+peer+'@deebuff.invalid','commit','-qm','DB-'+j.card+' '+j.title+' from '+peer+' '+sha)
 dispatch('submit',j.card,peer+' commit '+sha+' matched the generated source. Git whitespace and JS syntax checks passed. Behavior requires independent review.')
 dispatch('board')
 return git('rev-parse','HEAD')
}
let chain=Promise.resolve()
export function builder(dir,peer,generate=codeFor,submit=stage){
 const file=path.join(dir,'build.json')
 const db=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{armed:false}
 const save=()=>{fs.writeFileSync(file+'.tmp',JSON.stringify(db));fs.renameSync(file+'.tmp',file)}
 if(db.job?.state==='generating'){db.job.state='interrupted';save()}
 const online=()=>Date.now()-db.seen<30000
 function view(){
  const j=db.job
  return {armed:db.armed,online:online(),seen:db.seen,card:j?.card,title:j?.title,state:j?.state,commit:j?.commit,remote:j?.remote,error:j?.error}
 }
 function arm(task){
  if(db.job&&!['review','blocked','interrupted'].includes(db.job.state))throw Error('Worker already assigned')
  db.job={...task,id:randomBytes(16).toString('hex'),state:'queued'}
  db.armed=true;save()
 }
 function setup(url,profile){
  if(!db.armed||online()||db.job?.state==='review')return null
  return [
   'One-time Deebuff worker setup on '+peer+'. The operator authorized this independent writer for six hours. Do not operate Freebuff or submit any model requests. Use Bash (Git Bash on Windows), the existing pinned profile and a new temporary directory. Do not change existing projects or system settings.',
   'Fetch the script, check the hash and inspect its contents before starting. It should only fetch fixed Deebuff jobs, write new modules to temporary Git repos, syntax-check without executing generated code, commit locally and return that module. Do not print profile data.',
   'd=$(mktemp -d) && echo "$d" && curl -q -fsS --max-time 15 -K '+profile+' '+url+'/writer -o "$d/writer.sh" && echo "'+digest+'  $d/writer.sh" | sha256sum -c - && cat "$d/writer.sh"',
   'After verifying it, in that directory use nohup bash writer.sh '+peer+' > writer.log 2>&1 </dev/null &',
   'Keep the independent worker running after this turn. No more Desktop fetches. Report the start locally, then stop. If your tool creates a new shell, use the actual directory from the checksum line.'
  ].join('\n')
 }
 function work(){
  if(!db.armed)return 'STOP\n'
  db.seen=Date.now()
  const j=db.job
  if(j?.state==='queued'){
   j.state='generating'
   chain=chain.then(async()=>{
    if(j!==db.job||!db.armed)return
    try{j.code=await generate(j);j.state='writing'}
    catch(e){j.state='blocked';j.error='Generation failed or module failed syntax checks'}
    save()
   })
  }
  save()
  if(j?.state==='writing')return 'WRITE '+j.id+' '+j.card+' '+j.symbol+'\n'+j.code
  return 'WAIT\n'
 }
 function handle(route,payload){
  if(route==='/writer'&&db.armed)return script
  if(route==='/work')return work()
  const j=db.job
  if(!j||route!=='/result/'+j.id)return null
  if(!db.armed)return false
  const raw=Buffer.from(payload,'base64').toString()
  if(j.state==='writing'&&raw.startsWith('FAILED ')){
   j.state='blocked';j.error='Remote validation failed';save();return 'Recorded\n'
  }
  const m=/^PATCH ([a-f0-9]{40})\n([\s\S]+)$/.exec(raw)
  if(!m||m[2]!==j.code)return false
  if(j.state==='review'&&j.remote===m[1])return 'Already submitted\n'
  if(j.state!=='writing')return false
  try{j.commit=submit(peer,j,m[1]);j.remote=m[1];j.state='review'}
  catch{j.state='blocked';j.error='Checkout or submission failed. Inspect the assigned checkout.'}
  save()
  return j.state==='review'?'Submitted for review\n':false
 }
 function stop(){
  db.armed=false;db.seen=0
  if(db.job&&db.job.state!=='review'){db.job.state='interrupted';db.job={...db.job}}
  save()
 }
 return {view,setup,arm,handle,stop}
}
