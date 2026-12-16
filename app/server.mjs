import {assigned} from './pair/build.mjs'
import {linux} from './pair/linux.mjs'
import os from 'node:os'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {setup as inboxSetup} from './workspace.mjs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {handoff} from './handoff.mjs'
import {pairing} from './pair/index.mjs'
const exec=promisify(execFile)
const root=fileURLToPath(new URL('../',import.meta.url))
const file=p=>path.join(root,p)
const store=file('.git/deebuff')
if(!fs.existsSync(file('.git/HEAD')))throw Error('Start from the primary checkout')
fs.mkdirSync(store,{recursive:true})
const legion=pairing(store)
const devicesDir=process.env.DEEBUFF_DEVICES_DIR||path.join(process.env.LOCALAPPDATA||os.homedir(),'Deebuff','devices')
const deviceTest=process.env.DEEBUFF_DEVICE_SELFTEST==='1'
const desktops={alienware:linux(path.join(devicesDir,'alienware'),deviceTest,notify),legion:linux(path.join(devicesDir,'legion'),deviceTest,notify,'legion')}
const alien=desktops.alienware
function deviceView(name){
  const d=desktops[name].view()
  if(name==='legion'&&alien.view().duo){
    const {status,expires,issue}=alien.view()
    return {...d,status,expires,issue,duo:true}
  }
  return d
}
function snapshot(){
  const ledger=path.join(store,'queue.json')
  const db=fs.existsSync(ledger)?JSON.parse(fs.readFileSync(ledger)):{jobs:{},events:[]}
  const cards=[...JSON.parse(fs.readFileSync(file('cards.json'))),...(db.extra||[])]
  const items=cards.map(([id,,role,title,req,task,proof,scope])=>{
    const j=db.jobs[id], missing=req.split(' ').filter(k=>k&&db.jobs[k]?.status!=='done')
    const status=j?.status??(missing.length?'waiting':'ready')
    const events=db.events.filter(e=>e.id===id).map(({cmd,at,arg,reason,job})=>({
      cmd,at,by:job?.owner,channel:job?.channel,text:cmd==='create'?'':reason||arg
    }))
    return {id,role,title,task,proof,scope,missing,status,events,...j,
      setup:j?.owner.startsWith('freebuff-')&&status==='active'?handoff(id,j,root):null}
  })
  const reports=Object.entries(desktops).flatMap(([device,d])=>d.latest().map(r=>({...r,device}))).sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,30)
  const devices=Object.keys(desktops).map(name=>{
    const {status,expires,at,brief,reports,issue,capabilities}=deviceView(name)
    return {writer:desktops[name].writer.view(),name,status,expires,at,issue,capabilities,project:brief?.project,title:brief?.task.startsWith('PROJECT_V1 ')?'Project inbox delivery':brief?.task.split('\n')[0],queued:brief?.next?.length||0,
      stage:reports.find(r=>r.id===brief?.id)?.kind||(brief?.desktopAt?'Fetched':brief?'Ready to fetch':at?'Paired':'Unpaired')}
  })
  return {items,reports,devices,version:db.events.length,helper:db.helper,slots:2-Number(!!db.helper)-items.filter(i=>['active','review','blocked'].includes(i.status)&&!i.parked).length}
}
const clients=new Set()
let last=''
function notify(){
  const body=JSON.stringify(snapshot())
  if(body!==last)for(const res of clients)res.write('data: '+body+'\n\n')
  last=body
}
let pending
fs.watch(store,(_,name)=>{
  if(name&&name!=='queue.json')return
  clearTimeout(pending);pending=setTimeout(()=>{try{notify()}catch{last=''}},90)
})
setInterval(()=>{if(clients.size)try{notify()}catch{last=''}},10000).unref()
const port=Number(process.env.DEEBUFF_PORT||47831)
const host='127.0.0.1:'+port,origin='http://'+host
const options={cwd:root,windowsHide:true,maxBuffer:2**21}
const dispatch=(args,version)=>exec(process.execPath,[file('dispatch.mjs'),...args],{...options,env:{...process.env,DEEBUFF_VERSION:String(version)}})
const server=http.createServer(async(req,res)=>{
  const send=(status,data,type='application/json')=>{
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8'})
    res.end(type==='application/json'?JSON.stringify(data):data)
  }
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
  res.setHeader('X-Content-Type-Options','nosniff')
  if(req.headers.host!==host||req.headers.origin&&req.headers.origin!==origin)return send(403,{error:'Local access only'})
  try{
    const url=req.url
    if(req.method==='GET'){
      if(url==='/alienware')return send(200,alien.view())
      const device=/^\/devices\/(alienware|legion)$/.exec(url)
      if(device)return send(200,deviceView(device[1]))
      if(url==='/legion')return send(200,legion.read())
      if(url==='/preview'){
        res.setHeader('Content-Security-Policy',"sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
        return send(200,fs.readFileSync(file('artex.html')),'text/html')
      }
      const assets=new Map([['/',['app/index.html','text/html']],['/ui.js',['app/ui.js','text/javascript']],['/style.css',['app/style.css','text/css']]])
      if(assets.has(url)){const [p,type]=assets.get(url);return send(200,fs.readFileSync(file(p)),type)}
      if(url==='/events'){
        res.writeHead(200,{'Content-Type':'text/event-stream'})
        res.write('data: '+JSON.stringify(snapshot())+'\n\n')
        clients.add(res);res.on('close',()=>clients.delete(res));return
      }
      if(url==='/state')return send(200,snapshot())
      if(/^\/diff\/\d\d$/.test(url)){
        const item=snapshot().items.find(i=>i.id===url.slice(-2))
        if(item?.status!=='review')throw Error('No pending submission')
        const {stdout}=await exec('git',['-C',item.dir,'show','--no-ext-diff','--no-textconv','--stat','--patch',item.sha],options)
        return send(200,{sha:item.sha,patch:stdout})
      }
      return send(404,{error:'Unknown view'})
    }
    if(req.method!=='POST'||!(url==='/action'||url==='/legion'||url==='/alienware'||/^\/devices\/(alienware|legion)$/.test(url))||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{error:'Invalid request'})
    let body='';req.setEncoding('utf8')
    for await(const part of req){body+=part;if(body.length>12000)throw Error('Input too long')}
    const {action,id,message,version,card,sha}=JSON.parse(body)
    const device=/^\/devices\/(alienware|legion)$/.exec(url)
    if(url==='/alienware'||device){
      const name=device?device[1]:'alienware'
      if(action==='build'||action==='stopBuild'){
        const w=desktops[name].writer
        if(action==='stopBuild')w.stop()
        else{
          if(deviceTest||!desktops[name].view().at)throw Error('Pair this PC first')
          w.arm(assigned(name,card.id,card.symbol))
        }
        notify()
        return send(200,w.view())
      }
      const other=desktops[name==='legion'?'alienware':'legion']
      if(action==='start'&&['starting','open'].includes(other.view().status))return send(409,{error:'Close the other device transfer window first.'})
      if(action==='inboxSetup'&&name==='legion'){
        desktops.legion.control('inboxSetup',inboxSetup())
      }else if(action==='start'&&alien.view().at&&desktops.legion.view().at){
        alien.control('start',{partner:desktops.legion})
      }else{
        if(alien.view().duo&&name==='legion'&&['stop','forget'].includes(action))alien.control('stop')
        desktops[name].control(action,action==='publish'?card:undefined)
      }
      notify()
      return send(200,deviceView(name))
    }
    if(url==='/legion')return send(200,legion.control(action,message))
    const state=snapshot()
    if(state.version!==version)throw Error('Queue changed. Check current status first.')
    const item=state.items.find(i=>i.id===id)
    let args
    if(action==='create'){
      const next=String(Math.max(...state.items.map(i=>+i.id))+1)
      args=['create',next,JSON.stringify(card)]
    }else{
      if(!item)throw Error('Unknown card')
      if(action==='claim')args=['claim',id,'freebuff-db'+id]
      else{
        if(!['reply','revise','accept','release'].includes(action)||typeof message!=='string'||!message.trim()||message.length>1200||message.includes('\0'))throw Error('Provide a short decision or reply')
        if(action==='accept'&&(!sha||sha!==item.sha))throw Error('Review the current submission')
        args=action==='accept'?[action,id,'local-reviewer',message]:[action,id,message]
      }
    }
    await dispatch(args,version)
    notify()
    send(200,{id:args[1],state:snapshot()})
    exec(process.execPath,[file('dispatch.mjs'),'board'],options).catch(()=>console.warn('Snapshot refresh pending'))
  }catch(e){send(409,{error:(e.stderr||e.message).trim().slice(0,500)})}
})
server.listen(port,'127.0.0.1',()=>{
  console.log(origin)
  if(!deviceTest&&port===47831&&!process.env.DEEBUFF_SEPARATE_PROJECTS)import('./projects.mjs').then(m=>m.serve()).catch(()=>console.warn('Project view unavailable'))
})
