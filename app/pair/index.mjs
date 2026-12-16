import {randomBytes,createHash} from 'node:crypto'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import fs from 'node:fs'
import path from 'node:path'

const ps=path.join(process.env.SystemRoot||'C:/Windows','System32/WindowsPowerShell/v1.0/powershell.exe')
const script=fileURLToPath(new URL('./receive.ps1',import.meta.url))
export function digest(ticket){
 const latest=new Map()
 for(let i=0;i<10000;i++)latest.set(i%997,i)
 return createHash('sha256').update(ticket+':'+[...latest.values()].join(',')).digest('hex').slice(0,16)
}
export function receiver(ticket,test=false){
 return spawn(ps,['-NoProfile','-NonInteractive','-File',script,'-Ticket',ticket,'-Digest',digest(ticket),...(test?['-SelfTest']:[])],{windowsHide:true,stdio:['ignore','pipe','pipe']})
}
export function pairing(store){
 const file=path.join(store,'legion.json')
 let child, ticket, state=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{status:'idle'}
 function save(receipt,method){
   const m=/^([1-9][0-9]{0,2})\/([01])\/([01])$/.exec(receipt)
   if(!m)throw Error('Invalid receipt')
   state={status:'verified',method,at:new Date().toISOString(),threads:Number(m[1]),git:m[2]==='1',node:m[3]==='1'}
   fs.writeFileSync(file,JSON.stringify(state))
   ticket=null
 }
 function control(action,value){
   if(action==='stop'){state={status:'stopped'};ticket=null;child?.kill();return state}
   if(action==='manual'){
     if(!ticket||!value?.startsWith(digest(ticket)+'/'))throw Error('Result did not match this test.')
     save(value.slice(17),'Manual');child?.kill();return state
   }
   if(!['start','offline'].includes(action)||child)throw Error('Receiver unavailable or already started')
   ticket=randomBytes(12).toString('hex')
   const prompt='Run one local read-only test on Legion. No installs, edits or sign-ins. For i=0..9999 overwrite map[i % 997] with i. Join final values in numeric key order 0..996 with commas, no spaces. H = first 16 lowercase hex characters of SHA256 of the UTF-8 concatenation of "'+ticket+':" and that joined string, no newline. N = logical CPU count. G and J = 1 if git and node respectively are on PATH, else 0. Replace H/N/G/J with those four values. '
   if(action==='offline')return state={status:'offline',prompt:prompt+'Return only H/N/G/J.'}
   state={status:'permission'}
   child=receiver(ticket)
   const timeout=setTimeout(()=>child?.kill(),600000)
   child.stderr.resume()
   child.on('error',()=>{state={status:'failed'}})
   createInterface({input:child.stdout}).on('line',line=>{
     if(state.status==='permission'&&line==='READY 47832'){
       state={status:'waiting',expires:Date.now()+540000,prompt:prompt+'Send one direct HTTP GET to http://10.0.0.184:47832/'+ticket+'/H/N/G/J using those values. No other data. Report the response or on failure return H/N/G/J here.'}
     }
     if(line.startsWith('RECEIPT ')&&state.status==='waiting')save(line.slice(8).replaceAll(' ','/'),'LAN')
   })
   child.once('close',code=>{
     clearTimeout(timeout);child=null
     if(['permission','waiting'].includes(state.status))state={status:code===0?'expired':'failed',prompt:prompt+'Return only H/N/G/J.'}
   })
   return state
 }
 return {control,read:()=>state}
}
