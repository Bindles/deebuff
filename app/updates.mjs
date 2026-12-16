import {eventLabel} from './modules/alienware-28/index.mjs'
import {elapsedLabel} from './modules/legion-29/index.mjs'
import {shortTitle} from './modules/legion-27/index.mjs'
const names={alienware:'Alienware',legion:'Legion'}
const plain=s=>String(s??'').replace(/[\x00-\x1f\x7f-\x9f]/g,' ').trim().slice(0,700)
export function updates({items,devices,reports},reviews=[],queue=[],projects=[]){
 const rows=[]
 const tickets=new Set()
 const closed=devices.find(d=>d.name==='legion')?.status!=='open'
 for(const p of projects)for(const j of p.jobs){
  tickets.add(j.ticket)
  const queued=j.state==='queued',create=j.action==='create'
  rows.push({key:'inbox-'+j.id,at:new Date(j.received||j.at).toISOString(),source:'Legion',kind:'Project inbox',project:p.name,
   title:(create?'New project · ':'Task · ')+plain(j.text).slice(0,90),
   state:queued&&closed?'blocked':j.state,label:queued?(closed?'Transfer closed':'Awaiting receipt'):j.state==='blocked'?'Blocked':create?'Creation reported':'Task saved',
   description:plain(j.issue||j.text),sha:j.sha?.slice(0,7),events:[],link:'#inboxOpen'})
 }
 for(const item of items){
  const last=item.events.at(-1)
  const owner=item.owner||last?.by
  if(!owner?.startsWith('writer-')){
   if(['blocked','review','active'].includes(item.status)&&last)rows.push({key:'DB-'+item.id,id:item.id,project:'Deebuff',kind:'Delivery',source:owner||'Coordinator',state:item.status,label:item.parked?'Parked · needs input':item.status==='review'?'Review requested':item.status==='blocked'?'Blocked':'Assigned',at:last.at,title:shortTitle(item.title),description:plain(item.note||item.task),events:[],link:'http://127.0.0.1:47831/#DB-'+item.id})
   continue
  }
  const peer=owner.slice(7),device=devices.find(d=>d.name===peer)
  const live=device?.writer?.card===item.id?device.writer:null
  const events=item.events.filter(e=>e.cmd!=='create').map(e=>({
   at:e.at,label:eventLabel(e.cmd),text:e.cmd==='claim'?'':plain(e.text)
  }))
  let state=item.status==='ready'?'released':item.status
  let label=state==='released'&&/Superseded by/.test(last.text)?'Superseded':eventLabel(last?.cmd)
  if(state==='active'&&live){
   if(!live.armed||!live.online||live.state==='blocked'||device.status!=='open'){
    state='blocked';label=live.error||(!live.armed?'Stopped':device.status!=='open'?'Window closed':'Waiting for worker')
   }else label=({generating:'Generating locally',writing:'Awaiting commit',queued:'Queued'})[live.state]||label
  }
  const title=plain(item.title).replace(/^Implement (\w+)\([^)]*\).*$/,(_,name)=>name.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase()))
  rows.push({key:'DB-'+item.id,id:item.id,project:'Deebuff',kind:'Build',source:names[peer]||peer,state,label,at:last.at,
   title:shortTitle(title),description:plain(item.task),events,sha:item.integrated?.slice(0,7),duration:['done','released'].includes(state)?elapsedLabel(Date.parse(last.at)-Date.parse(events[0]?.at)):'',
   link:'http://127.0.0.1:47831/#DB-'+item.id})
 }
 for(const q of queue){
  if(q.id&&rows.some(r=>r.id===q.id))continue
  rows.push({key:q.key,at:new Date(q.at||0).toISOString(),project:'Deebuff',source:'Queue',kind:'Build',title:shortTitle(q.task),description:plain(q.proof),events:[],state:q.state==='blocked'?'blocked':'queued',label:q.state==='blocked'?'Assignment blocked':'Waiting for writer',link:'#backlog'})
 }
 for(const r of reports){
  if(tickets.has(r.id)||r.title?.startsWith('PROJECT_V1 '))continue
  const key='report-'+r.id
  if(rows.some(x=>x.key===key))continue
  rows.push({key,at:r.at,source:names[r.device],kind:'Desktop',title:shortTitle(r.title),project:r.project,
   state:r.kind==='BLOCKED'?'blocked':r.kind==='DONE'?'reported':'active',label:r.kind==='DONE'?'Reported':r.kind==='UPDATE'?'Progress':'Blocked',
   description:plain(r.text),events:[],link:'http://127.0.0.1:47831/#'+(r.device==='legion'?'legion-desktop':'alienware')})
 }
 for(const j of reviews){
  rows.push({key:j.key,at:new Date(j.finished||j.started||j.at).toISOString(),source:'This PC',kind:'Local review',project:j.project,title:shortTitle(j.task),state:j.state,
   label:j.state==='done'?'Reviewed':j.state,description:plain(j.answer||j.task),events:[],link:'#job-'+j.key})
 }
 return rows.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
}
export function summary(rows,project='Deebuff'){
 const selected=rows.filter(r=>r.project.toLowerCase()===project.toLowerCase())
 const needs=selected.filter(r=>['blocked','review'].includes(r.state))
 const active=selected.filter(r=>['active','running','queued'].includes(r.state))
 const line=r=>[r.id?'DB-'+r.id:r.kind,r.source,r.label,r.title,r.sha,r.link].filter(Boolean).join(' · ')
 return [project+' · '+needs.length+' need attention · '+active.length+' active or queued',
  ...[...new Set([...needs,...active,...selected])].slice(0,6).map(line)].join('\n')
}
