const $=id=>document.getElementById(id)
if(location.port==='47831')$('homeLink').href='http://127.0.0.1:47830/'
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const groups={'In flight':['review','active','blocked'],'Needs me':['blocked','review'],Ready:['ready'],Completed:['done'],All:['review','blocked','active','ready','waiting','done','superseded']}
const labels={superseded:'Superseded',review:'Needs review',active:'Assigned',blocked:'Blocked',ready:'Ready',waiting:'Waiting',done:'Integrated'}
const verbs={park:'Parked',claim:'Assigned',reply:'Your reply',submit:'Submitted',report:'Worker update',revise:'Returned to worker',block:'Blocked',release:'Released',accept:'Integrated',create:'Added to queue',helper:'Helper reserved',return:'Helper returned'}
let state,selected,filter='In flight',notice,busy=false,pinned
const drafts=new Map()
function toast(text){
 $('toast').textContent=text;$('toast').hidden=false;clearTimeout(notice);notice=setTimeout(()=>$('toast').hidden=true,5500)
}
const current=()=>state.items.find(i=>i.id===selected)
const pill=i=>'<span class="pill '+i.status+'">'+(i.status==='active'&&i.channel?'Reported':labels[i.status])+'</span>'
const stamp=e=>e?new Date(e.at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):''
const button=(name,label,style='')=>'<button data-action="'+name+'" class="'+style+'">'+label+'</button>'
function render(){
 if(!state)return
 $('fleet').innerHTML=(state.devices||[]).map(d=>'<button data-peer="'+d.name+'"><div class=row><b>'+ (d.name==='legion'?'Legion':'Alienware')+'</b><span class=fill></span><small class="'+(d.status==='open'?'green':'')+'">'+(d.status==='open'?'Open until '+new Date(d.expires).toLocaleTimeString():d.status==='starting'?'Opening…':'Window closed')+'</small></div><p>'+esc(d.writer?.armed?d.writer.title:d.title||'No assignment')+'</p><small class="'+(['BLOCKED','Ready to fetch','Unpaired'].includes(d.stage)?'gold':'green')+'">'+esc(d.writer?.armed?(d.writer.online?'Writer connected':'Awaiting writer'):d.issue||(d.stage==='Ready to fetch'&&d.status==='open'?(d.name==='legion'?'Type Deebuff in Desktop':'Type /deebuff in Desktop'):d.stage))+'</small> · '+d.queued+' Desktop tasks queued behind current</button>').join('')
 $('fleet').onclick=e=>{const peer=e.target.closest('[data-peer]');if(peer)openLinux(peer.dataset.peer)}
 const result=state.reports?.[0]
 if(result){
  const device=result.device==='legion'?'legion':'alienware'
  $('lastReport').innerHTML='<button id="reportJump" class="row"><span class=green>'+(device==='legion'?'Legion':'Alienware')+' · '+esc(result.kind)+'</span><b>'+esc(result.project)+'</b><span class="summary">'+esc(result.text)+'</span><small>'+stamp(result)+' →</small></button>'
  $('reportJump').onclick=()=>{openLinux(device);$('inbox').open=true;setTimeout(()=>$('inbox').scrollIntoView(),200)}
 }
 const old=$('message'),focused=old&&document.activeElement===old,pos=old?.selectionStart
 const opened=new Set([...document.querySelectorAll('details[open]')].map(d=>d.id))
 $('capacity').textContent=(2-state.slots)+' of 2 slots reserved'
 $('filters').innerHTML=Object.entries(groups).map(([k,v])=>'<button class="'+(k===filter?'selected':'')+'" data-filter="'+k+'">'+k+'<span>'+state.items.filter(i=>v.includes(i.status)).length+'</span></button>').join('')
 const order=groups[filter],search=$('search').value.trim().toLowerCase()
 const items=state.items.filter(i=>order.includes(i.status)&&['DB-'+i.id,i.title,i.owner,i.scope,i.task].join(' ').toLowerCase().includes(search)).sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status))
 if(!items.some(i=>i.id===selected))selected=items[0]?.id
 $('list').innerHTML=items.map(i=>'<button data-id="'+i.id+'" class="'+(selected===i.id?'selected':'')+'"><div class=row><span class=mono>DB-'+i.id+'</span><span class=fill></span>'+pill(i)+'</div><h3>'+esc(i.title)+'</h3><small>'+esc(i.owner||i.role)+' · '+esc(i.channel||stamp(i.events.at(-1))||i.scope)+'</small></button>').join('')||'<p>No matching cards. Try All.</p>'
 const i=current()
 if(!i){$('detail').replaceChildren();return}
 const {status:s}=i
 let actions=''
 if(s==='ready')actions=state.slots?button('claim','Prepare Freebuff handoff','primary'):'Both slots are reserved. Review a submission or release an assignment first.'
 if(s==='superseded')actions=esc(i.events.at(-1).text)
 if(s==='waiting')actions='Depends on '+i.missing.map(k=>button('jump'+k,'DB-'+k)).join(' ')
 if(s==='done')actions='<b class=green>✓ Integrated</b><p>'+esc(i.verification)+'</p><code>'+esc(i.integrated)+'</code>'
 if(s==='review')actions='<h3 class=gold>Ready for your review</h3><p>'+esc(i.note)+'</p><div class=row>'+button('diff','Review changes','primary')+(i.id==='04'?'<a href="/preview" target="_blank" rel="noopener">Try prototype ↗</a>':'')+'</div>'
 if(s==='blocked')actions='<h3 class=gold>'+(i.parked?'Parked · waiting for input':'Worker needs input')+'</h3><p>'+esc(i.note)+'</p>'
 if(s==='active')actions='<h3>'+(i.channel?esc(i.channel)+' · Latest report':'Waiting for first worker report')+'</h3><p>'+esc(i.note||'The checkout is reserved. No work has been confirmed yet.')+'</p>'
 if(i.setup){
 const entries=Object.entries(i.setup)
 const copy=k=>'<div class=copy><div class=row><small>'+esc(entries[k][0])+'</small><span class=fill></span><button data-copy="'+k+'">Copy</button></div><code>'+esc(entries[k][1])+'</code></div>'
 actions+='<details id="setup-'+i.id+'" '+(!i.channel?'open':'')+'><summary>Freebuff handoff</summary>'+copy(0)+'<details id="settings-'+i.id+'"><summary>MCP settings · Integrations → Custom</summary>'+[1,2,3,4,5].map(copy).join('')+'</details>'+copy(6)+'</details>'
 }
 if(s==='ready')actions+='<button id=linuxTest>Ask Alienware</button><button id=legionTest>Ask Legion</button>'
 if(['review','active','blocked'].includes(s)){
 actions+='<div><textarea id=message maxlength=1200 aria-label="Decision or feedback" placeholder="'+(s==='active'?'Leave a reply for the next brief…':'Explain what should happen next…')+'"></textarea><div class=row>'+(s==='active'?button('reply','Save reply'):button('revise',s==='review'?'Request changes':'Reply and resume'))+'<span class=fill></span>'+button('release','Release slot','quiet')+'</div></div>'
 }
 $('detail').innerHTML='<div class="pad stack"><div class=row><span class=mono>DB-'+i.id+' / '+esc(i.scope)+'</span><span class=fill></span>'+pill(i)+'</div><h2>'+esc(i.title)+'</h2><p>'+esc(i.task)+'</p><div class="callout stack">'+actions+'</div><details id="criteria-'+i.id+'"><summary>Acceptance criteria</summary><p>'+esc(i.proof)+'</p></details></div>'+(i.events.length?'<div class="pane pad stack"><h3>Activity</h3>'+i.events.slice().reverse().map(e=>'<div class=event><div class=row><b>'+esc(verbs[e.cmd]||e.cmd)+'</b><small>'+esc(e.channel)+'</small><time>'+stamp(e)+'</time></div><p>'+esc(e.text)+'</p></div>').join('')+'</div>':'')
 for(const id of opened)if($(id))$(id).open=true
 if($('message')){
 $('message').value=drafts.get(i.id)||''
 $('message').oninput=e=>drafts.set(i.id,e.target.value)
 if(focused){$('message').focus({preventScroll:true});$('message').setSelectionRange(pos,pos)}
 }
}
async function request(url,options){
 const res=await fetch(url,options),data=await res.json()
 if(!res.ok)throw Error(data.error)
 return data
}
function update(next){
 if(!state||next.version>=state.version){for(const i of next.items){const e=i.events.at(-1);if(i.status==='ready'&&e?.cmd==='release'&&/Superseded by DB-\d+/.test(e.text))i.status='superseded'}state=next;render()}
}
async function act(action,extra={}){
 if(busy)return
 const id=selected
 busy=true
 try{
 const data=await request('/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,version:state.version,action,message:drafts.get(id),...extra})})
 drafts.delete(id);$('search').value='';selected=data.id
 filter=action==='accept'?'Completed':['release','create'].includes(action)?'Ready':'In flight'
 update(data.state)
 document.querySelector('dialog[open]')?.close()
 toast(({reply:'Saved for the worker’s next brief.',claim:'Checkout prepared. Open the Freebuff handoff.',accept:'Integrated into local main.',release:'Slot released. Checkout preserved.',revise:'Feedback saved. Worker can read it on the next brief.',create:'Card added.'})[action])
 }catch(e){
 const output=$('review').open?'reviewError':$('create').open?'createError':null
 if(output)$(output).textContent=e.message;else toast(e.message)
 }finally{busy=false}
}
$('new').onclick=()=>{$('form').reset();$('createError').textContent='';$('create').showModal()}
$('form').onsubmit=e=>{e.preventDefault();act('create',{card:Object.fromEntries(new FormData(e.target))})}
$('accept').onclick=()=>{if(pinned&&confirm('Integrate the reviewed DB-'+pinned.id+' commit into local main?'))act('accept',{...pinned,message:$('evidence').value})}
$('search').oninput=()=>{if($('search').value)filter='All';render()}
document.onkeydown=e=>{if(e.key==='/'&&!e.target.matches('input,textarea')&&!document.querySelector('dialog[open]')){e.preventDefault();$('search').focus()}}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return
 const {id,filter:f,action,copy}=b.dataset
 if(b.hasAttribute('data-close'))return b.closest('dialog').close()
 if(f){filter=f;$('search').value='';render()}
 if(id){selected=id;render();if(innerWidth<790)$('detail').scrollIntoView()}
 if(copy!==undefined){
 try{await navigator.clipboard.writeText(Object.values(current().setup)[copy]);toast('Copied.')}catch{toast('Select the text and copy manually.')}
 }
 if(!action)return
 if(action.startsWith('jump')){selected=action.slice(4);filter='All';$('search').value='';return render()}
 if(action==='diff'){
 const reviewId=selected,version=state.version
 $('review').showModal();$('diff').textContent='Loading…';$('reviewError').textContent='';$('accept').disabled=true;$('evidence').value='';pinned=null
 try{
 const {patch,sha}=await request('/diff/'+reviewId)
 $('diff').textContent=patch;pinned={id:reviewId,version,sha};$('accept').disabled=false
 }catch(e){$('diff').textContent=e.message}
 return
 }
 if(action==='release'&&!confirm('Retire this assignment and return the card to Ready? The checkout stays on disk.'))return
 if(action==='release'&&!drafts.get(selected)?.trim())return toast('Enter a release reason in the feedback field first.')
 act(action)
})
const events=new EventSource('/events')
events.onmessage=e=>{const next=JSON.parse(e.data);if(!state&&!next.items.some(i=>groups[filter].includes(i.status)))filter='Ready';update(next);$('live').className='ok';$('live').textContent='● Local queue live'}
events.onerror=()=>{$('live').className='';$('live').textContent='Offline · retrying'}
function openLinkedCard(){
 const match=/^#DB-(\d\d)$/.exec(location.hash)
 if(!match)return
 selected=match[1]
 filter='All'
 $('search').value=''
 render()
}
window.addEventListener('hashchange',openLinkedCard)
openLinkedCard()

let poll, lastTest
async function checkLegion(action){
 clearTimeout(poll)
 try{
  const data=await request('/legion',action?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,message:$('receipt').value.trim()})}:undefined)
  const s=data.status
  $('pairError').textContent=''
  if(s!==lastTest||action){
   lastTest=s
   $('receiptBox').hidden=!data.prompt
   let html=''
   if(s==='verified')html='<h3 class="green">✓ '+esc(data.method)+' result verified</h3><p>'+esc(data.threads)+' logical processors · Git '+(data.git?'available':'missing')+' · Node '+(data.node?'available':'missing')+'</p><small>'+esc(new Date(data.at).toLocaleString())+' · Test finished</small>'
   if(s==='permission')html='<p>Waiting for Windows administrator approval on this PC…</p>'
   if(s==='waiting')html='<h3>Waiting for Legion</h3><p>One response accepted until '+esc(new Date(data.expires).toLocaleTimeString())+'.</p>'
   if(s==='failed'||s==='expired')html='<p class="gold">Network test '+s+'. Use the manual result below or start again.</p>'
   if(data.prompt)html+='<p>Paste this into Freebuff Desktop on Legion.</p><textarea readonly id="legionPrompt" rows="5" aria-label="Legion prompt">'+esc(data.prompt)+'</textarea><button class="primary" id="copyLegion">Copy prompt</button>'
   if(['permission','waiting','offline'].includes(s))html+='<button data-pair="stop">Stop test</button>'
   else html+='<p>Allow a one-time test from Legion (10.0.0.168) to this PC (10.0.0.184) on private TCP port 47832. Windows asks for administrator approval to temporarily allow the receiver for up to ten minutes.</p><button class="primary" data-pair="start">Start network test</button><button data-pair="offline">Use copy and paste only</button>'
   $('pairState').innerHTML=html
   if($('copyLegion'))$('copyLegion').onclick=async()=>{
    const p=$('legionPrompt')
    try{await navigator.clipboard.writeText(p.value);$('copyLegion').textContent='Copied'}catch{p.select()}
   }
  }
  if(['permission','waiting'].includes(s)&&$('legion').open)poll=setTimeout(()=>checkLegion(),1500)
 }catch(e){$('pairError').textContent=e.message}
}
$('pairState').onclick=e=>{if(e.target.dataset.pair)checkLegion(e.target.dataset.pair)}
$('verify').onclick=()=>checkLegion('manual')
$('devices').onclick=()=>{lastTest=null;$('legion').showModal();checkLegion()}
$('legion').onclose=()=>{clearTimeout(poll);if(location.hash==='#legion')history.replaceState(null,'',location.pathname)}
function showLegion(){if(location.hash==='#legion'&&!$('legion').open)$('devices').click()}
window.addEventListener('hashchange',showLegion)
showLegion()

const deviceDrafts=new Map()
let linuxTimer,linuxLast,linuxDevice='alienware'
async function linuxState(action){
 clearTimeout(linuxTimer)
 const device=linuxDevice,label=device==='legion'?'Legion':'Alienware'
 try{
 const call=act=>request('/devices/'+device,act?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:act,card:{project:$('projectName').value,task:$('projectTask').value}})}:undefined)
 let data=await call(action==='share'?'publish':action)
 if(device!==linuxDevice)return
 if(['publish','share'].includes(action))$('projectTask').value=''
 if(action==='share'&&data.status==='closed')data=await call('start')
 if(device!==linuxDevice)return
 const key=JSON.stringify(data)
 if(linuxLast!==key||action){
 linuxLast=key
 const cap=data.capabilities
 const recent=data.reports||[]
 $('reports').innerHTML=recent.map(r=>'<article class="event"><div class="row"><b>'+esc(r.project)+'</b><span class="pill '+(r.kind==='BLOCKED'?'blocked':'done')+'">'+esc(r.kind)+'</span><time>'+stamp(r)+'</time></div><small>'+esc(r.title)+'</small><p>'+esc(r.text)+'</p></article>').join('')||'<small>No reports received yet.</small>'
 $('inbox').querySelector('summary').textContent='Result inbox · '+recent.length
 const currentReport=recent.find(r=>r.id===data.brief?.id)
 const authenticated=data.at?'Authenticated · '+new Date(data.at).toLocaleString():data.paired?'Profile issued · waiting for first fetch':'Awaiting setup'
 const open=data.status==='open'
 const publish=document.querySelector('[data-linux="publish"],[data-linux="share"]')
 publish.dataset.linux=data.status==='closed'?'share':'publish'
 publish.textContent=(data.brief&&currentReport?.kind!=='DONE'?'Add to queue':'Share brief')+(data.status==='closed'?' and open window':'')
 let html='<b class="'+(data.at?'green':'gold')+'">'+esc(authenticated)+'</b>'
 if(cap)html+='<p>'+cap.threads+' logical processors · Git '+(cap.git?'✓':'missing')+' · Node '+(cap.node?'✓':'missing')+' · Freebuff '+(cap.cli?'✓':'not on PATH')+'</p>'
 if(data.brief){
 const fetched=data.brief.desktopAt
 html+='<small>Shared · '+esc(data.brief.project)+' · '+esc(new Date(data.brief.at).toLocaleString())+'</small><b class="'+(fetched?'green':'gold')+'">'+(currentReport?'Desktop report on file':fetched?'Desktop brief requested':'Waiting for Desktop to fetch')+'</b><details><summary>View shared instructions</summary><p class="shared-task">'+esc(data.brief.task)+'</p></details>'
 }
 if(data.brief?.next?.length)html+='<details><summary>Up next · '+data.brief.next.length+'</summary><ol>'+data.brief.next.map(b=>'<li>'+esc(b.project)+' · '+esc(b.task.split('\n')[0])+'</li>').join('')+'</ol></details>'
 if(currentReport)html+='<b class=green>'+esc(currentReport.kind)+' · Report received</b><p class="shared-task">'+esc(currentReport.text)+'</p>'
 if(data.status==='starting')html+='<p>Approve the temporary receiver in Windows.</p>'
 if(data.issue)html+='<p class=gold>'+esc(data.issue)+'</p>'
 if(open){
 const cmd=data.command||data.desktop
 const prompt='<textarea rows="5" readonly id="linuxCommand" aria-label="Desktop prompt">'+esc(cmd)+'</textarea><button class=primary id="copyLinux">Copy '+(data.command?'setup command':'Desktop prompt')+'</button>'
 html+='<small>Window open '+(data.duo?'for both PCs ':'')+'until '+esc(new Date(data.expires).toLocaleTimeString())+'</small>'
   html+=data.command?'<p>One-time pairing in a Bash terminal on '+label+'.</p>'+prompt:
   device==='legion'?'<p>In the configured Legion chat, type <code>Deebuff</code>.</p><details><summary>Set up a new chat</summary>'+prompt+'</details>':
   '<p>In the configured Alienware Desktop project, type <code>/deebuff</code> for one assignment. Results appear here.</p><details><summary>Alternative for a chat without the skill</summary>'+prompt+'</details>'
 }
 html+=data.status==='closed'?'<button data-linux="start" class=primary>'+(data.paired?'Open transfer window':'Pair '+label)+'</button>':'<button data-linux="stop">Close '+(data.duo?'both windows':'window')+'</button>'
 if(data.paired)html+='<button class=quiet data-linux="forget">Revoke device</button>'
 $('linuxStatus').innerHTML=html
 $('linuxBrief').hidden=!data.at
 if($('copyLinux'))$('copyLinux').onclick=async()=>{const p=$('linuxCommand');try{await navigator.clipboard.writeText(p.value);$('copyLinux').textContent='Copied'}catch{p.select()}}
 if(action)$('linuxError').textContent=''
 }
 if($('linuxBox').open&&data.status!=='closed')linuxTimer=setTimeout(()=>linuxState(),1400)
 }catch(e){$('linuxError').textContent=e.message}
}
function openLinux(device='alienware'){
 linuxDevice=device
 const draft=deviceDrafts.get(device)
 $('projectName').value=draft?.project||'Deebuff'
 $('projectTask').value=draft?.task||''
 $('linuxTitle').textContent=device==='legion'?'Legion':'Alienware'
 $('linuxSub').textContent=device==='legion'?'Freebuff Desktop · 10.0.0.168':'Freebuff Desktop · Omarchy · 10.0.0.157'
 linuxLast=null
 $('projectTask').placeholder='Describe one task for Desktop and the checks you want reported.'
 $('linuxBox').showModal()
 linuxState()
}
$('linuxBox').onclick=e=>{
 const a=e.target.dataset.linux
 if(a==='clear'&&!confirm('Remove this assignment and advance to the next one?'))return
 if(a&&(a!=='forget'||confirm('Revoke this device and clear its entire queue?')))linuxState(a)
}
$('linuxOpen').onclick=()=>openLinux('alienware')
$('legionOpen').onclick=()=>openLinux('legion')
document.addEventListener('click',e=>{if(['linuxTest','legionTest'].includes(e.target.id)){const i=current();openLinux(e.target.id==='legionTest'?'legion':'alienware');$('projectName').value='Deebuff';$('projectTask').value='DB-'+i.id+' · '+i.title+'\n'+i.task+'\nAcceptance: '+i.proof+'\nRead-only assessment only. No source changes without an assigned checkout. Report blockers and checks.'}})
$('linuxBox').onclose=()=>{deviceDrafts.set(linuxDevice,{project:$('projectName').value,task:$('projectTask').value});clearTimeout(linuxTimer);if(['#alienware','#legion-desktop'].includes(location.hash.split('?')[0]))history.replaceState(null,'',location.pathname)}
function linuxHash(){
 const hash=location.hash.split('?')[0],device=hash==='#legion-desktop'?'legion':hash==='#alienware'?'alienware':null
 if(device&&!$('linuxBox').open){
 openLinux(device)
 const params=new URLSearchParams(location.hash.split('?')[1])
 const project=params.get('project'),counts=params.get('counts')
 if(project){
  $('projectName').value=project.slice(0,90)
  $('projectTask').value=counts&&counts.length<1400&&/^[0-9?,/]+$/.test(counts)?
   'Review local work before continuing\nMain PC checkouts (tracked changes / new files / commits ahead, ? means unknown) '+counts+'. Based only on these counts, suggest the safest next check and one risk in under 60 words. No file access or changes.':''
  $('projectTask').focus()
 }
 }
}
window.addEventListener('hashchange',linuxHash)
linuxHash()
