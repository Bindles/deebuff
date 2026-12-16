import {trusted,boardRoute} from './routes.mjs'
import {boardLink,reviewAction} from './board-link.mjs'
import {updates,summary} from './updates.mjs'
import {workspace,inboxAction,profile as inboxProfile,mailbox} from './workspace.mjs'
import {attentionRank} from './modules/alienware-23/index.mjs'
import {contactAge} from './modules/legion-24/index.mjs'
import {workSummary} from './modules/alienware-25/index.mjs'
import {shortTitle} from './modules/legion-27/index.mjs'
import {builds} from './builds.mjs'
import {pulse} from './pulse.mjs'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
const here=fileURLToPath(import.meta.url)
const root=path.dirname(path.dirname(here))
const host='127.0.0.1:47830'
const store=path.join(root,'.git','deebuff','projects.json')
const inboxFile=path.join(root,'.git','deebuff','workspace.json')
const exec=promisify(execFile)
const duration=6*3600000
const folders=['C:/project']
if(path.basename(path.dirname(root)).toLowerCase()==='chatgpt')folders.push(path.dirname(root))
export function merge(previous,report){
 const known=new Map(previous.map(c=>[c.checkoutId,c]))
 const rows=report.checkouts.map(c=>{
  const old=known.get(c.checkoutId)
  known.delete(c.checkoutId)
  const changed=old&&['head','branch','trackedChanges','untrackedFiles','unpushedCommits'].some(k=>c[k]!==old[k])
  return {...c,changedAt:changed?report.generatedAt:old?.changedAt||null}
 })
 return rows.concat([...known.values()].map(c=>({...c,missing:true})))
}
export function serve(){
 let db=fs.existsSync(store)?JSON.parse(fs.readFileSync(store)):{rows:[],end:Date.now()+duration}
 const buildsQueue=builds(root)
 const agent=pulse(path.join(root,'.git','deebuff','pulse.json'),()=>db,folders)
 const board=boardLink(kind=>agent.wake(kind))
 const inboxStore=workspace(inboxFile)
 let reading
 let busy=false,issue=''
 async function refresh(){
  if(busy)return
  busy=true
  try{
   const {stdout}=await exec(process.execPath,[here,'measure'],{timeout:120000,windowsHide:true,maxBuffer:2**22})
   const report=JSON.parse(stdout)
   const next={rows:merge(db.rows,report),at:report.generatedAt,end:db.end,roots:report.roots,errors:report.errors.length}
   fs.writeFileSync(store+'.tmp',JSON.stringify(next))
   fs.renameSync(store+'.tmp',store)
   db=next;agent.watch()
   issue=''
  }catch{issue='Scan interrupted. Showing the last saved results.'}
  finally{busy=false;agent.wake('inventory')}
 }
 const server=http.createServer(async(req,res)=>{
  const send=(code,type,data)=>{if(res.headersSent||res.destroyed)return;res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'X-Content-Type-Options':'nosniff'});res.end(data)}
  if(!trusted(req,root))return send(403,'text/plain','Unrecognized address')
  if(boardRoute(req,res))return
  if(req.method==='POST'&&req.url==='/sidebar'&&req.headers.host===host&&req.headers['content-type']==='application/json'){
   try{
    reading??=exec('powershell.exe',['-NoProfile','-NonInteractive','-File',path.join(root,'app','sidebar.ps1')],{windowsHide:true,timeout:10000}).finally(()=>{reading=null})
    return send(200,'application/json',JSON.stringify(JSON.parse((await reading).stdout)))
   }catch{return send(503,'application/json','{}')}
  }
  if(req.method==='POST'&&['/delegate','/inbox'].includes(req.url)&&req.headers['content-type']==='application/json'){
   try{
    let text='';req.setEncoding('utf8')
    for await(const part of req){text+=part;if(text.length>9000)throw Error('Task too long')}
    const body=JSON.parse(text)
    if(req.url==='/inbox'&&body.action==='openWindow'){
     if(req.headers.host!==host)return send(403,'application/json','{"error":"Open the transfer window on Z760."}')
     const {status}=await mailbox('start')
     return send(200,'application/json',JSON.stringify({status}))
    }
    if(req.url==='/inbox')return send(200,'application/json',JSON.stringify(await inboxAction(body,inboxStore)))
    if(body.action==='decision')return send(200,'application/json',JSON.stringify(await reviewAction(body.decision)))
    const service=['newBuild','removeBuild','stopBuild'].includes(body.action)?buildsQueue:agent
    const answer=await service.action(body)
    if(service===buildsQueue)agent.wake('board')
    return send(200,'application/json',JSON.stringify(answer))
   }catch(e){return send(409,'application/json',JSON.stringify({error:e.message}))}
  }
  if(req.method==='POST'&&req.headers['content-type']==='application/json'&&['/scan','/watch','/stop'].includes(req.url)){
   if(req.url!=='/scan'){
    db.end=req.url==='/watch'?Date.now()+duration:0
    fs.writeFileSync(store,JSON.stringify(db));agent.watch()
   }
   if(req.url!=='/stop')refresh()
   return send(202,'application/json','{}')
  }
  if(req.method==='GET'){
   if(req.url==='/builds')return send(200,'application/json',JSON.stringify(buildsQueue.view()))
   if(req.url==='/pulse')return send(200,'application/json',JSON.stringify(agent.state()))
   if(req.url==='/live'){
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'})
    return agent.stream(res)
   }
   if(req.url.startsWith('/delta?')){
    const q=new URL(req.url,'http://'+host).searchParams
    return send(200,'application/json',JSON.stringify(agent.delta(Number(q.get('since'))||0,q.get('id'))))
   }
   if(['/fleet','/history','/updates','/status'].includes(req.url)){
    try{
     const {devices,reports,items}=await board.read()
     if(req.url==='/updates'||req.url==='/status'){
      const rows=updates({devices,reports,items},agent.state().jobs,buildsQueue.view(),inboxStore.view(reports))
      if(req.url==='/status')return send(200,'text/plain',summary(rows))
      return send(200,'application/json',JSON.stringify(rows))
     }
     if(req.url==='/history'){
      const cards=items.filter(i=>i.owner?.startsWith('writer-')).map(i=>({
       id:i.id,peer:i.owner.slice(7),state:i.status==='active'?'running':i.status,title:shortTitle(i.title),
       at:i.events.at(-1)?.at,sha:i.integrated?.slice(0,7)
      })).sort((a,b)=>attentionRank(a)-attentionRank(b)||String(b.at).localeCompare(String(a.at)))
      const waiting=buildsQueue.view().map(j=>j.state==='assigning'?'running':j.state)
      return send(200,'application/json',JSON.stringify({summary:workSummary([...cards.map(c=>c.state),...waiting]),cards:cards.slice(0,8)}))
     }
     return send(200,'application/json',JSON.stringify(devices.map(d=>({...d,writer:{...d.writer,title:shortTitle(d.writer?.title),age:contactAge(Date.now()-d.writer?.seen)},delivery:items.find(c=>c.id===d.writer?.card)?.status,last:reports.find(e=>e.device===d.name)}))))
    }catch{return send(503,'application/json','[]')}
   }
   if(req.url==='/inbox'){
    try{
     const {reports,devices}=await board.read()
     const peer=devices.find(d=>d.name==='legion')
     const transfer={status:peer?.status||'closed',setup:peer?.project===inboxProfile&&peer.stage!=='DONE',stage:peer?.stage,expires:peer?.expires}
     return send(200,'application/json',JSON.stringify({projects:inboxStore.view(reports),profile:inboxProfile,transfer}))
    }catch{return send(503,'application/json',JSON.stringify({error:'Inbox unavailable'}))}
   }
   if(req.url==='/data')return send(200,'application/json',JSON.stringify({...db,busy,issue}))
   const asset=new Map([['/',['projects.html','text/html']],['/projects.js',['projects.js','text/javascript']],['/feed.js',['feed.js','text/javascript']],['/alerts.js',['alerts.js','text/javascript']],['/prism.css',['prism.css','text/css']],['/types.js',['modules/alienware-30/index.mjs','text/javascript']],['/time.js',['modules/legion-31/index.mjs','text/javascript']],['/style.css',['style.css','text/css']]]).get(req.url)
   if(req.url==='/accounts.js')return send(200,'text/javascript',fs.readFileSync(path.join(root,'app','accounts.js')))
   if(asset)return send(200,asset[1],fs.readFileSync(path.join(root,'app',asset[0])))
  }
  send(404,'text/plain','Unavailable')
 })
 server.on('error',e=>{board.close();buildsQueue.close();agent.close();console.warn('Project view',e.code)})
 server.on('close',()=>{board.close();buildsQueue.close();agent.close()})
 server.listen(47830,'127.0.0.1',()=>{
  if(db.end>Date.now())refresh()
  setInterval(()=>{if(db.end>Date.now()&&(!db.at||Date.now()-Date.parse(db.at)>=900000))refresh()},60000).unref()
 })
 return server
}
if(process.argv[1]&&path.resolve(process.argv[1])===here){
 if(process.argv[2]==='measure'){
  const {discover}=await import('../inventory/discover.mjs')

  console.log(JSON.stringify(discover(folders,{maxCheckouts:80,maxDepth:2,exclude:['buffer','workers']})))
 }else serve()
}
