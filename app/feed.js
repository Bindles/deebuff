import {mountAccounts} from '/accounts.js'
import {announce} from './alerts.js'
const $=id=>document.getElementById(id)
const safe=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const clock=t=>new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'})
const date=t=>new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const needs=r=>['review','blocked'].includes(r.state)
let serial=0,rows=[],mode='Latest',limit=5,version='',stale=false
const projects=()=>rows.filter(r=>!$('scope').value||r.project.toLowerCase()===$('scope').value)
const seen=()=>Number(localStorage.getItem('seen/'+$('scope').value)||0)
let desktop=[],delivery=[]
const filters={'Latest':()=>true,'Chats':r=>!!r.slot,'Needs me':needs,'Builds':r=>r.kind==='Build','New':r=>Date.parse(r.at)>seen()}
function draw(){
 const all=projects(),newCount=all.filter(filters.New).length
 const focus=all.filter(needs).length
 $('fresh').textContent=stale?'Offline · last known activity':focus?focus+' need attention':newCount?newCount+' new':'Caught up'
 document.title=(focus?'('+focus+') ':'')+'Deebuff · Control room'
 $('catchup').disabled=!newCount
 $('brief').disabled=!all.some(r=>!r.slot)||stale
 $('views').innerHTML=Object.entries(filters).map(([label,f])=>'<button aria-pressed="'+(mode===label)+'" data-mode="'+label+'">'+label+' <span>'+all.filter(f).length+'</span></button>').join('')
 const list=all.filter(filters[mode])
 const open=new Set([...$('stream').querySelectorAll('details[open]')].map(d=>d.dataset.key))
 $('stream').innerHTML=list.slice(0,limit).map(r=>{
  const action=r.slot?'Show account':r.kind==='Project inbox'?'View delivery':r.link==='#backlog'?'View queue':r.kind==='Local review'?'View review':r.state==='review'?'Review code':r.kind==='Desktop'?'Open inbox':'Open card'
  const facts=[r.project,r.id?'DB-'+r.id:r.kind,r.duration,r.sha].filter(Boolean).map(safe).join('  ·  ')
  const decide=r.id&&['review','blocked','active'].includes(r.state)?'<button class="primary" data-decide="'+safe(r.id)+'">'+(r.state==='review'?'Review diff':'Respond')+'</button> ':''
  return '<details class="entry '+(needs(r)?'attention':'')+'" data-key="'+safe(r.key)+'" '+(open.has(r.key)?'open':'')+'><summary><span class="person"><i class="avatar '+(r.source==='Legion'?'purple':r.source==='Alienware'?'blue':'')+'">'+safe(r.source?.[0])+'</i>'+safe(r.source)+'</span><span class="subject"><b>'+safe(r.title)+'</b><small>'+facts+'</small></span><span class="stage ' + (r.state==='done'?'completed':'')+'">'+safe(r.label)+'</span><time>'+(r.slot?'Seen ':'')+safe(date(r.at))+'</time><span class="arrow">⌄</span></summary><div class="story"><p>'+safe(r.description)+'</p>'+r.events.map(e=>'<div class="step"><time>'+safe(clock(e.at))+'</time><b>'+safe(e.label)+'</b><span>'+safe(e.text)+'</span></div>').join('')+decide+'<a class="projects" href="'+safe(r.link.replace('http://127.0.0.1:47831/','/board'))+'">'+action+' ↗</a></div></details>'
 }).join('')||'<p class="empty">'+(mode==='Needs me'?'No decisions waiting.':mode==='New'?'You’re caught up.':'No activity yet.')+'</p>'
 $('moreRows').hidden=list.length<=limit
}
async function refresh(){
 try{
  const seq=++serial,res=await fetch('/updates')
  if(!res.ok)throw Error()
  const next=await res.json(),v=JSON.stringify(next)
  if(seq!==serial)return
  if(v===version&&!stale)return
  version=v;stale=false;delivery=next;announce(delivery);combine()
 }catch{stale=true;$('fresh').textContent='Offline · last known activity';$('brief').disabled=true}
}
function combine(){
  rows=[...delivery,...desktop].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
  const chosen=$('scope').value
  const names=new Map(rows.map(r=>[r.project.toLowerCase(),r.project]))
  $('scope').innerHTML='<option value="">All projects</option>'+[...names].map(([k,v])=>'<option value="'+safe(k)+'">'+safe(v)+'</option>').join('')
  $('scope').value=names.has(chosen)?chosen:''
  draw()
}
$('views').onclick=e=>{const b=e.target.closest('button');if(b){mode=b.dataset.mode;limit=5;draw()}}
$('scope').onchange=()=>{limit=5;draw()}
$('catchup').onclick=()=>{localStorage.setItem('seen/'+$('scope').value,String(Math.max(...projects().map(r=>Date.parse(r.at)))));draw()}
$('moreRows').onclick=()=>{limit+=10;draw()}
$('stream').onclick=e=>{
 const a=e.target.closest('a')
 if(a?.hash==='#inboxOpen'){e.preventDefault();$('inboxOpen').click();return}
 if(a?.hash.startsWith('#profile-')){$(a.hash.slice(1)).open=true;return}
 if(!a?.hash.startsWith('#job-'))return
 $('tools').open=true
 const detail=$(a.hash.slice(1))
 if(detail)detail.open=true
}
$('brief').onclick=async()=>{
 const all=projects().filter(r=>!r.slot),items=[...new Set([...all.filter(needs),...all])].slice(0,6)
 const text=items.map(r=>[r.project,r.id?'DB-'+r.id:r.kind,r.source,r.label,r.title,r.sha].filter(Boolean).join(' · ')).join('\n')
 try{await navigator.clipboard.writeText(text);$('brief').textContent='Copied ✓';setTimeout(()=>$('brief').textContent='Copy update',1800)}
 catch{$('fresh').textContent='Clipboard unavailable'}
}
mountAccounts(events=>{desktop=events;combine()})
refresh()
window.addEventListener('refresh-feed',refresh)
setInterval(()=>{if(!document.hidden)refresh()},60000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
window.addEventListener('show-entry',({detail})=>{
 $('scope').value='';mode='Latest';limit=Math.max(5,rows.findIndex(r=>r.key===detail)+1);draw()
 const element=Array.from(document.querySelectorAll('.entry')).find(d=>d.dataset.key===detail)
 if(element){element.open=true;element.scrollIntoView({block:'center'})}
})
let pinned
$('dismissDecision').onclick=()=>$('decision').close()
$('stream').addEventListener('click',async e=>{
 const id=e.target.dataset.decide
 if(!id)return
 pinned=null
 $('decision').showModal()
 $('decisionTitle').textContent='DB-'+id
 $('patch').hidden=true;$('evidenceText').textContent='Loading…'
 $('inspectCard').href='/board#DB-'+id;$('confirmDecision').disabled=true
 $('reason').value='';$('decisionError').textContent=''
 try{
  const item=await window.post({action:'decision',decision:{action:'inspect',id}})
  if(!$('decision').open||$('inspectCard').hash!=='#DB-'+id)return
  $('decisionTitle').textContent='DB-'+id+' · '+item.status
  $('evidenceText').textContent=[item.title,item.note,item.proof].filter(Boolean).join('\n')
  $('patch').hidden=!item.patch;$('patch').textContent=item.patch||''
  const action=item.status==='review'?'accept':item.status==='blocked'?'revise':'reply'
  $('confirmDecision').textContent={accept:'Accept and integrate',revise:'Reply and resume',reply:'Save reply'}[action]
  pinned={action,id,sha:item.sha,version:item.version}
  $('confirmDecision').disabled=false
 }catch(err){$('decisionError').textContent=err.message}
})
$('confirmDecision').onclick=async()=>{
 if(!pinned||!$('reason').value.trim()){$('decisionError').textContent='Add evidence or feedback first.';return}
 if(pinned.action==='accept'&&!confirm('Integrate this exact commit into local main?'))return
 $('confirmDecision').disabled=true
 try{
  await window.post({action:'decision',decision:{...pinned,message:$('reason').value}})
  $('decision').close();refresh()
 }catch(err){$('decisionError').textContent=err.message;$('confirmDecision').disabled=false}
}
