import fs from 'node:fs'
import path from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {randomUUID} from 'node:crypto'
const run=promisify(execFile)
const origin='http://127.0.0.1:47831'
async function request(route,body){
 const res=await fetch(origin+route,{signal:AbortSignal.timeout(10000),redirect:'error',...(body?{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
 const data=await res.json()
 if(!res.ok)throw Error(data.error||'Board unavailable')
 return data
}
export function selectDevice(state){
 if(state.slots<1)return
 return state.devices.find(d=>d.status==='open'&&d.writer?.online&&d.writer.armed&&
  !state.items.some(c=>c.owner==='writer-'+d.name&&['active','blocked','review'].includes(c.status)))
}
export function builds(root,api=request){
 const file=path.join(root,'.git/deebuff/build-queue.json')
 const list=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):[]
 const save=()=>{fs.writeFileSync(file+'.tmp',JSON.stringify(list));fs.renameSync(file+'.tmp',file)}
 let busy=false
 async function tick(){
  const item=list.find(j=>j.state==='waiting')
  if(!item||busy)return
  busy=true
  try{
   const state=await api('/state')
   const dest=selectDevice(state)
   if(!dest||item.state!=='waiting')return
   const id=String(Math.max(...state.items.map(c=>Number(c.id)))+1)
   const peer=dest.name
   const card={title:item.task.slice(0,88),scope:'app/modules/'+peer+'-'+id,task:item.task,proof:item.proof}
   Object.assign(item,{state:'assigning',id,peer});save()
   const created=await api('/action',{action:'create',version:state.version,card})
   if(created.id!==id)throw Error('Board changed')
   await run(process.execPath,['dispatch.mjs','claim',id,'writer-'+peer],{cwd:root,windowsHide:true,env:{...process.env,DEEBUFF_VERSION:String(created.state.version)}})
   await api('/devices/'+peer,{action:'build',card:{id,symbol:item.symbol}})
   item.state='assigned';save()
  }catch{
   if(item.state==='assigning'){item.state='blocked';save()}
  }finally{busy=false}
 }
 for(const j of list)if(j.state==='assigning')j.state='blocked'
 const clock=setInterval(tick,6000).unref()
 function add({task,proof,symbol}){
  if(![task,proof].every(v=>typeof v==='string'&&v.trim()&&v.length<=1200&&!/[<>\x00]/.test(v)))throw Error('Add a task and a test example without angle brackets.')
  if(list.some(j=>j.state==='waiting'&&j.task===task))throw Error('Already in the build queue')
  if(list.filter(j=>j.state==='waiting').length>=20)throw Error('Build queue full')
  if(!symbol)symbol='feature'+randomUUID().replaceAll('-','').slice(0,6)
  if(!/^[A-Za-z][a-zA-Z0-9]{1,39}$/.test(symbol))throw Error('Use a short function name with letters and numbers')
  const j={key:randomUUID(),at:Date.now(),state:'waiting',task,proof,symbol}
  list.push(j);save();setImmediate(tick)
  return j
 }
 async function action(body){
  if(body.action==='newBuild')return add(body)
  if(body.action==='removeBuild'){
   const item=list.find(j=>j.key===body.key&&j.state==='waiting')
   if(!item)throw Error('Already assigned')
   item.state='removed';save();return {state:'removed'}
  }
  if(body.action==='stopBuild'&&['alienware','legion'].includes(body.peer))return api('/devices/'+body.peer,{action:'stopBuild'})
  throw Error('Invalid build action')
 }
 return {action,tick,view:()=>list.filter(j=>['waiting','assigning','blocked'].includes(j.state)),close:()=>clearInterval(clock)}
}
