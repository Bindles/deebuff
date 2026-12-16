const $=id=>document.getElementById(id)
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const date=s=>s?new Date(s).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Unknown'
const key=r=>r.repoId||r.checkoutId
const note=id=>localStorage.getItem('next-'+id)||''
const dirty=r=>r.dirty||r.untracked||r.unpushedCommits>0
let data,tab='All',last=''
function render(){
 if(!data)return
 const watching=data.end>Date.now(),rows=data.rows
 $('watch').textContent=watching?'Stop watch':'Watch for 6 hours'
 $('scan').disabled=data.busy
 $('summary').textContent=data.issue||(data.busy?'Refreshing…':'This PC · '+rows.filter(r=>!r.missing).length+' checkouts seen · '+date(data.at))+(watching?' · Git refresh every 15 min until '+date(data.end):' · Watch off')
 $('coverage').textContent='Git status only · C:\\project and Documents/ChatGPT · Two levels deep'+(data.roots?.some(r=>r.truncated)?' · Deeper folders skipped':'')+(data.errors?' · '+data.errors+' scan issues':'')
 const groups=new Map()
 for(const r of rows){
  if(!groups.has(key(r)))groups.set(key(r),[])
  groups.get(key(r)).push(r)
 }
 const all=[...groups.values()]
 const filters={'All':()=>true,'Local work':g=>g.some(r=>!r.missing&&dirty(r)),'Next steps':g=>!!note(key(g[0])),'Multiple copies':g=>g.length>1,'Last seen':g=>g.some(r=>r.missing)}
 $('tabs').innerHTML=Object.keys(filters).map(k=>'<button class="'+(tab===k?'selected':'')+'" data-tab="'+k+'">'+k+'<span>'+all.filter(filters[k]).length+'</span></button>').join('')
 const q=$('search').value.trim().toLowerCase()
 const time=g=>Math.max(...g.map(r=>Date.parse(r.changedAt||r.lastCommitAt)||0))
 const visible=all.filter(filters[tab]).filter(g=>[note(key(g[0])),...g.flatMap(r=>[r.name,r.relativePath,r.branch])].join(' ').toLowerCase().includes(q)).sort((a,b)=>Number(b.some(dirty))-Number(a.some(dirty))||time(b)-time(a))
 $('wall').innerHTML=visible.map(g=>{
  const id=key(g[0]),title=g[0].name
  const seen=g.filter(r=>!r.missing)
  const totals=seen.map(r=>[r.trackedChanges,r.untrackedFiles,r.unpushedCommits].map(n=>n??'?').join('/')).join(',')
  const link=(name,label)=>'<a class="projects" href="/board#'+name+'?project='+esc(encodeURIComponent(title))+'&amp;counts='+encodeURIComponent(totals)+'">'+label+' ↗</a>'
  return '<article class="stack"><div class="row"><h2>'+esc(title)+'</h2><span class="fill"></span><small>'+(g.length>1?g.length+' related checkouts':'')+'</small></div>'+g.map(r=>{
   const counts=r.trackedChanges==null?'Status unknown':(r.trackedChanges+' tracked · '+r.untrackedFiles+' new')
   return '<div class="callout stack"><small>'+esc(data.roots?.[r.rootIndex]?.name)+' / '+esc(r.relativePath||r.name)+'</small><b>'+esc(r.branch||r.head?.slice(0,8)||'No commits')+'</b><span class="'+(r.missing||dirty(r)?'gold':'green')+'">'+(r.missing?'Missing from scan · '+date(r.observedAt):counts+(r.unpushedCommits==null?' · Push unknown':' · '+r.unpushedCommits+' ahead'))+'</span><small>Commit · '+date(r.lastCommitAt)+(r.changedAt?' · Change seen '+date(r.changedAt):'')+'</small></div>'
  }).join('')+'<input aria-label="Next step for '+esc(title)+'" data-note="'+id+'" maxlength="350" placeholder="Remember a next step on this browser…" value="'+esc(note(id))+'"><div class="row"><button data-assign="'+esc(seen[0]?.checkoutId)+'" '+(seen.length?'':'disabled')+'>Delegate</button>'+link('alienware','Alienware')+link('legion-desktop','Legion')+'</div></article>'
 }).join('')||'<p>No matching projects.</p>'
}
async function load(action){
 try{
  if(action)await fetch('/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
  const result=await fetch('/data').then(r=>r.json())
  const token=[result.at,result.busy,result.end>Date.now(),result.issue].join()
  if(token!==last&&!document.activeElement.matches('[data-note]')){last=token;data=result;render()}
 }catch{$('summary').textContent='Project view offline. Retrying…';last=''}
}
$('tabs').onclick=e=>{const b=e.target.closest('button');if(b){tab=b.dataset.tab;render()}}
$('wall').oninput=e=>{if(e.target.dataset.note){localStorage.setItem('next-'+e.target.dataset.note,e.target.value);last=''}}
$('search').oninput=render
$('scan').onclick=()=>load('scan')
$('watch').onclick=()=>load(data?.end>Date.now()?'stop':'watch')
load()
window.addEventListener('focus',()=>load())
setInterval(()=>{if(!document.hidden)load()},120000)
let pulse,notice
function toast(text){
 $('toast').textContent=text;$('toast').hidden=false;clearTimeout(notice);notice=setTimeout(()=>$('toast').hidden=true,5500)
}
async function post(body){
 const r=await fetch('/delegate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const v=await r.json()
 if(!r.ok)throw Error(v.error)
 return v
}
const latestTime=t=>new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'})
function station(title,badge,text,meta,color){
 const art={
  'This PC':'<path d="M16 1l4 10 11 5-11 4-4 11-4-11-11-4 11-5z"/><circle cx="26" cy="5" r="2"/>',
  Alienware:'<path d="M3 13Q4 1 16 2t13 11Q29 23 16 30 3 23 3 13Z"/><path d="M8 13q6 1 6 7-6 0-6-7Zm16 0q-6 1-6 7 6 0 6-7Z" fill="currentColor"/>',
  Legion:'<path d="M4 5l8 4 4 10 4-10 8-4-3 15-9 9-9-9z"/><path d="m4 5 12 7L28 5M16 19v10"/>'
 }
 const icon='<span class="sigil"><svg width="29" height="29" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">'+art[title]+'</svg></span>'
 return '<div class="row">'+icon+'<b>'+esc(title)+'</b><span class="fill"></span><small class="'+color+'">'+esc(badge)+'</small></div><p>'+esc(text)+'</p><small>'+esc(meta)+'</small>'
}
async function fleet(){
 try{
  const devices=await (await fetch('/fleet')).json()
  if(!devices.length)throw Error()
  $('capList').innerHTML=devices.map(d=>{
   const c=d.capabilities
   const tools=c?['git','node','cli'].filter(k=>c[k]).map(k=>({node:'Node.js',git:'Git',cli:'Freebuff CLI'})[k]).join(' · '):''
   return '<div class="callout"><b>'+esc(d.name==='legion'?'Legion':'Alienware')+'</b><p>'+esc(tools||'No tools reported')+'</p><small>'+esc(c?.threads?c.threads+' threads':'Unknown CPU')+' · '+(d.status==='open'?'Transfer open':'Transfer closed')+'</small></div>'
  }).join('')+'<small>Tools run on their host. Shared builds are not enabled yet.</small>'
  window.lastFleet=devices;window.dispatchEvent(new CustomEvent('fleet-update',{detail:devices}))
  $('remotes').innerHTML=devices.map(d=>{
   const waiting=d.stage==='Ready to fetch'
   const label=d.name==='alienware'?'Alienware':'Legion'
   const w=d.writer
   if(w?.card){
    const ready=w.state==='review'&&d.delivery==='review'
    const merged=d.delivery==='done'
    const phase=d.status!=='open'&&!ready?'Transfer closed':merged?(w.online?'Ready for work':'Offline'):ready?'Review code':!w.armed?'Stopped':d.status!=='open'?'Window closed':w.state==='blocked'?'Blocked':!w.online?(w.seen?'Disconnected':'Start once'):{queued:'Queued',writing:'Writing code',generating:'Generating',review:'Idle'}[w.state]||w.state
    const meta=d.status!=='open'&&!ready?'Open Remote project to connect':w.error||(ready?'Open diff to verify':!w.armed?'Session ended':w.online?'Last contact · '+w.age:'In Desktop, type '+(d.name==='legion'?'Deebuff':'/deebuff'))
    return '<article class="worker"><a href="/board#DB-'+esc(w.card)+'">'+station(label,phase,(merged?'✓ ':'')+w.title.replace(/^Implement (\w+)\([^)]*\).*/,(_,name)=>name.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase())),'DB-'+w.card+'  ·  '+meta,w.online||ready?'green':'gold')+'</a><div class="row"><div class="meter '+(w.online?'connected':'')+'"><span></span><span></span><span></span></div><span class="fill"></span>'+(w.armed?'<button data-stop="'+d.name+'">Stop writer</button>':'')+'</div></article>'
   }
   const state=d.status!=='open'?'Closed':waiting?'Needs Desktop start':d.stage
   const meta=(d.last?'Last report '+d.last.kind+' · '+latestTime(d.last.at)+'   /   ':'')+d.queued+' more queued'
   return '<a href="/board#'+(d.name==='legion'?'legion-desktop':'alienware')+'">'+station(label,state,d.title||'No assignment',meta,waiting||state==='BLOCKED'?'gold':'green')+'</a>'
  }).join('')
  const jobs=await (await fetch('/builds')).json()
  $('backlog').hidden=!jobs.length
  $('backlog').innerHTML=jobs.map(j=>'<div class="row"><small class="gold">'+(j.state==='waiting'?'Waiting for a free writer':j.state==='blocked'?'Check board · DB-'+esc(j.id):'Assigning')+'</small><b>'+esc(j.task.slice(0,76))+'</b><span class="fill"></span>'+(j.state==='waiting'?'<button data-remove="'+j.key+'">Remove</button>':'')+'</div>').join('')
 }catch{$('connected').textContent='Coordinator offline';$('countdown').textContent='';$('remotes').textContent='Desktop coordinator offline'}
}
async function activity(){
 const d=await (await fetch('/pulse')).json()
 pulse=d
 const active=d.jobs.find(j=>j.state==='running'),count=d.jobs.filter(j=>j.state==='queued').length
 $('pause').textContent=d.paused?'Resume reviews':'Pause reviews'
 $('local').innerHTML=station('This PC',active?'Running':d.paused?'Paused':count?'Queued':d.jobs.some(j=>j.state==='waiting for game')?'Game priority':'Idle',active?.task||'Qwen · Local review',count+' queued   /   No paid API calls','green')
 const opened=new Set([...document.querySelectorAll('#activity details[open]')].map(e=>e.id))
 $('usage').textContent=d.jobs.filter(j=>j.state==='done').length+' local reviews'
 $('activity').innerHTML=d.jobs.map(j=>{
  const busy=['queued','running','waiting for game'].includes(j.state)
  return '<details id="job-'+j.key+'" '+(opened.has('job-'+j.key)?'open':'')+'><summary><span class="'+(j.state==='blocked'?'gold':'green')+'">'+esc(j.state)+'</span> '+esc(j.project)+' · '+esc(j.task.length>62?j.task.slice(0,62)+'…':j.task)+'</summary><small>'+date(j.at)+(j.bytes?' · Diff excerpt':'')+(j.rechecked?' · Recheck queued':'')+(j.tokens?' · '+j.tokens+' tokens':'')+'</small><p>'+esc(j.task)+'</p><p>'+esc(j.answer||'')+'</p>'+(j.newer?'<small class="gold">Newer edits available.</small>':'')+(busy?'<button data-cancel="'+j.key+'">Cancel</button>':'<button data-retry="'+j.key+'">Review again</button>')+'</details>'
 }).join('')||'<small>No reviews yet. Select Delegate to start.</small>'
 $('watching').textContent=d.watching+' checkouts · v'+d.seq
 $('changes').innerHTML=d.events.map(e=>'<div class="change"><time>'+latestTime(e.at)+'</time><b>'+esc(e.project)+'</b><span>'+esc(e.files[0])+(e.count>1?' +'+(e.count-1):'')+'</span></div>').join('')||'<small>Waiting for source edits…</small>'
}
function compose(id,task='',diff=false){
 $('diffOpt').checked=diff;$('follow').checked=true
 if(!data)return
 const rows=data.rows.filter(r=>!r.missing)
 $('project').innerHTML=rows.map(r=>'<option value="'+esc(r.checkoutId)+'">'+esc(r.name)+' · '+esc(r.branch||r.head?.slice(0,7)||'new')+(rows.filter(x=>x.name===r.name).length>1?' · '+esc(r.relativePath):'')+'</option>').join('')
 $('project').value=id||rows.find(r=>r.name.toLowerCase()==='deebuff')?.checkoutId||rows[0]?.checkoutId
 $('target').value='local';$('task').value=task;$('problem').textContent='';mode()
 $('composer').showModal();$('task').focus()
}
function mode(){
 const auto=$('target').value==='local'
 $('options').hidden=!auto
 $('submit').textContent=auto?'Start automatic review':'Queue Desktop brief'
 $('mode').textContent=auto?'Uses your prompt, Git status and recent filenames. No file edits. Pausing holds new reviews.':'Only the project name and prompt travel. Freebuff needs a person to start this assignment on Desktop.'
}
$('target').onchange=mode
$('assign').onclick=()=>compose()
$('close').onclick=()=>$('composer').close()
$('wall').onclick=e=>{if(e.target.dataset.assign)compose(e.target.dataset.assign)}
$('useNote').onclick=()=>{$('task').value=note(key(data.rows.find(r=>r.checkoutId===$('project').value)))}
$('quick').onclick=()=>{$('target').value='local';mode();$('task').value='Use the supplied Git counts and recent filenames to suggest the next two review steps. Flag unknowns. Do not assume file contents.'}
$('send').onsubmit=async e=>{
 e.preventDefault()
 $('submit').disabled=true
 try{
  const result=await post({target:$('target').value,id:$('project').value,task:$('task').value,diff:$('diffOpt').checked,follow:$('follow').checked})
  $('composer').close();toast(result.state==='queued'?'Review queued locally.':'Queued for the next Desktop request.');fleet()
 }catch(err){$('problem').textContent=err.message}
 finally{$('submit').disabled=false}
}
$('pause').onclick=()=>post({action:pulse?.paused?'resume':'pause'}).catch(e=>toast(e.message))
$('activity').onclick=e=>{
 const {cancel,retry}=e.target.dataset
 if(cancel)post({action:'cancel',key:cancel}).catch(e=>toast(e.message))
 if(retry){const j=pulse.jobs.find(j=>j.key===retry);compose(j.id,j.task,j.diff)}
}
const live=new EventSource('/live')
live.onmessage=()=>{window.dispatchEvent(new Event('refresh-feed'));$('network').textContent='●  Live';activity().catch(()=>{$('network').textContent='Reconnecting'})}
live.onerror=()=>{$('network').textContent='Offline · retrying'}
fleet()
live.addEventListener('inventory',()=>load())
live.addEventListener('devices',()=>{fleet();if($('inboxBox').open&&!inboxBusy)inboxLoad()})
live.addEventListener('board',()=>{fleet();window.dispatchEvent(new Event('refresh-feed'));if($('inboxBox').open&&!inboxBusy)inboxLoad()})
setInterval(()=>{if(!document.hidden)fleet()},60000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)fleet()})
$('build').onclick=()=>{$('buildError').textContent='';$('buildBox').showModal()}
$('dismiss').onclick=()=>$('buildBox').close()
$('buildForm').onsubmit=async e=>{
 e.preventDefault()
 $('queueBuild').disabled=true
 try{
  await post({action:'newBuild',task:$('goal').value.trim(),proof:$('proof').value.trim(),symbol:$('symbol').value.trim()})
  $('buildForm').reset();$('buildBox').close();toast('Feature added to the build queue.');fleet()
 }catch(err){$('buildError').textContent=err.message}
 finally{$('queueBuild').disabled=false}
}
$('backlog').onclick=async e=>{
 if(e.target.dataset.remove)try{await post({action:'removeBuild',key:e.target.dataset.remove});fleet()}catch(err){toast(err.message)}
}
$('remotes').onclick=async e=>{
 if(e.target.dataset.stop&&confirm('Stop this writer? Starting again requires Desktop on that PC.'))try{await post({action:'stopBuild',peer:e.target.dataset.stop});fleet()}catch(err){toast(err.message)}
}
let inboxBusy=false
async function inboxRequest(body){
 const r=await fetch('/inbox',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined)
 const text=await r.text()
 let data
 try{data=JSON.parse(text)}catch{throw Error(text.trim().slice(0,160)||'Inbox unavailable')}
 if(!r.ok)throw Error(data.error||'Inbox unavailable')
 return data
}
function inboxMode(){
 $('inboxSend').textContent=$('inboxProject').value==='__new'?'Queue project on Legion':'Queue task on Legion'
 $('inboxNameRow').hidden=$('inboxProject').value!=='__new'
}
function inboxShow(projects){
 const ids=new Set(projects.map(p=>p.id)),current=$('inboxProject').value
 $('inboxList').innerHTML=projects.length?projects.map(p=>'<div class="callout stack"><b>'+esc(p.name)+'</b>'+p.jobs.map(j=>{
  const state=j.state==='delivered'?'<span class="green">Delivered · '+esc(String(j.sha||'').slice(0,7))+'</span>':j.state==='blocked'?'<span class="gold">Blocked · '+esc(j.issue||'')+'</span>':'<span>Queued</span>'
  return '<div>'+state+'<p>'+esc(j.text)+'</p></div>'
 }).join('')+'</div>').join(''):'<small>No projects in the inbox yet.</small>'
 $('inboxProject').innerHTML='<option value="__new">＋ New project…</option>'+projects.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')
 $('inboxProject').value=ids.has(current)?current:'__new'
 inboxMode()
}
function showTransfer(t){
 const open=t.status==='open',starting=t.status==='starting'
 $('transferStatus').textContent=starting?'Waiting for Windows approval':!open?'Transfer closed · requests stay queued':'Transfer open until '+new Date(t.expires).toLocaleTimeString()
 $('transferHint').textContent=starting?'Approve the temporary transfer on Z760.':!open?'Open the six-hour window on Z760 for both paired PCs.':t.setup?(t.stage==='Fetched'?'Legion fetched setup. Waiting for a receipt.':'In the Legion Remote comm chat, send Deebuff once and supervise startup.'):'Check the receipts below. An open transfer alone does not confirm delivery.'
 $('openTransfer').hidden=location.host!=='127.0.0.1:47830'||open||starting
 $('inboxSetup').hidden=t.setup||!open
}
$('openTransfer').onclick=async()=>{
 $('openTransfer').disabled=true
 try{await inboxRequest({action:'openWindow'});await inboxLoad()}
 catch(e){$('inboxError').textContent=e.message}
 finally{$('openTransfer').disabled=false}
}
async function inboxLoad(){
 try{
  const data=await inboxRequest()
  inboxErrorClear()
  if(data.transfer)showTransfer(data.transfer)
  inboxShow(data.projects||[])
 }catch(err){$('inboxList').innerHTML='';$('inboxError').textContent=err.message}
}
function inboxErrorClear(){$('inboxError').textContent=''}
$('inboxOpen').onclick=()=>{inboxErrorClear();$('inboxBox').showModal();inboxLoad()}
$('inboxClose').onclick=()=>$('inboxBox').close()
$('inboxProject').onchange=inboxMode
$('inboxForm').onsubmit=async e=>{
 e.preventDefault()
 if(inboxBusy)return
 const id=$('inboxProject').value,text=$('inboxText').value,name=$('inboxName').value
 inboxBusy=true;$('inboxSend').disabled=true;inboxErrorClear()
 try{
  const result=await inboxRequest(id==='__new'?{action:'project',name,text}:{action:'task',id,text})
  $('inboxText').value='';$('inboxName').value=''
  window.dispatchEvent(new Event('refresh-feed'))
  toast('Task '+result.state+' for the project inbox.')
  await inboxLoad()
 }catch(err){$('inboxError').textContent=err.message}
 finally{inboxBusy=false;$('inboxSend').disabled=false}
}
$('inboxSetup').onclick=async()=>{
 if(inboxBusy)return
 inboxBusy=true;$('inboxSetup').disabled=true;inboxErrorClear()
 try{
  await inboxRequest({action:'setup'})
  toast('Inbox brief queued for Legion.')
  await inboxLoad()
 }catch(err){$('inboxError').textContent=err.message}
 finally{inboxBusy=false;$('inboxSetup').disabled=false}
}

