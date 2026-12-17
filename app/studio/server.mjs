import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import http from 'node:http'
import {exchange} from './transport.mjs'
import {relay,receive} from './relay.mjs'
import {fileURLToPath} from 'node:url'

const here=fileURLToPath(new URL('.',import.meta.url))
const dir=path.resolve(here,'../../.git/deebuff')
const address='127.0.0.1:47829'
const file=path.join(dir,'studio-user')
const key=path.join(os.homedir(),'.ssh','deebuff_omarchy')
const valid=u=>/^[a-z_][a-z0-9_-]{0,31}$/i.test(u)
async function user(){
 if(fs.existsSync(file)){
  const u=fs.readFileSync(file,'utf8').trim()
  if(valid(u))return u
 }
 try{
  const response=await fetch('http://127.0.0.1:47831/devices/alienware',{signal:AbortSignal.timeout(1800),redirect:'error'})
  const d=await response.json()
  const r=d.reports.find(r=>r.kind==='DONE'&&r.project==='Deebuff server pairing'&&r.text.startsWith('Studio user '))
  const u=r?.text.slice(12).trim()
  if(u&&valid(u))return u
 }catch{}
 return 'bindles'
}
export async function request(u,q){
 if(!valid(u))throw Error('Check Linux username')
 const out=await exchange(u,key,q)
 let result
 try{result=JSON.parse(out)}catch{throw Error('No valid workspace snapshot received.')}
 if(result.error)throw Error(result.error)
 if(!Array.isArray(result.projects)||!Array.isArray(result.tools))throw Error('Invalid workspace data')
 fs.mkdirSync(dir,{recursive:true})
 if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==u)fs.writeFileSync(file,u)
 return {...result,user:u}
}
const assets={'/queue.js':['queue.js','text/javascript'],'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/studio.css':['studio.css','text/css']}
export function serve(){
 let pending=Promise.resolve()
 return http.createServer(async(req,res)=>{
  const reply=(code,text,type='application/json')=>{
   res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'X-Content-Type-Options':'nosniff'})
   res.end(text)
  }
  if(req.headers.host!==address)return reply(403,'{}')
  if(req.method==='GET'&&req.url==='/reports'&&req.headers['sec-fetch-site']==='same-origin')return relay(res)
  if(req.method==='GET'&&Object.hasOwn(assets,req.url)){
   const [f,mime]=assets[req.url]
   return reply(200,fs.readFileSync(path.join(here,f)),mime)
  }
  if(req.method!=='POST'||req.url!=='/workspace'||req.headers.origin!=='http://'+address||req.headers['content-type']!=='application/json')return reply(403,'{}')
  try{
   let text='';req.setEncoding('utf8')
   for await(const chunk of req){text+=chunk;if(text.length>16000)throw Error('Shorten the task.')}
   const q=JSON.parse(text)
   if(q.action==='receive'){await receive(q.name);return reply(200,'{}')}
   if(!['list','create','task','decision'].includes(q.action))throw Error('Unknown request')
   const run=pending.then(async()=>request(await user(),q))
   pending=run.catch(()=>{})
   reply(200,JSON.stringify(await run))
  }catch(e){reply(409,JSON.stringify({error:e.message}))}
 }).listen(47829,'127.0.0.1',()=>console.log('http://'+address))
}
if(process.argv[1]===fileURLToPath(import.meta.url))serve()
