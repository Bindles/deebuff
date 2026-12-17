import {prepare,unpack} from './queue.js'
const $=id=>document.getElementById(id)
const labels={all:'All',queued:'Queued',review:'Review',done:'Done'}
const modal=document.querySelector('dialog')
const form=document.querySelector('form')
let data,filter='all',busy=false,project=null,online=false
const open=new Set()
function el(tag,text,cls){
 const n=document.createElement(tag)
 if(text)n.textContent=text
 if(cls)n.className=cls
 return n
}
function button(text,onclick){
 const n=el('button',text)
 n.type='button'
 n.onclick=onclick
 return n
}
function compose(name){
 project=name
 form.reset()
 $('account').value=$('scope').value
 $('nameField').hidden=!!name
 $('name').disabled=!!name
 $('formTitle').textContent=name?'New task · '+name:'New project'
 $('problem').textContent=''
 $('save').textContent=name?'Save task':'Create on Alienware'
 modal.showModal()
}
function draw(){
 const box=$('projects'),nav=$('filters')
 box.replaceChildren()
 nav.replaceChildren()
 if(!data)return
 const query=$('search').value.trim().toLowerCase()
 const matches=t=>!$('scope').value||unpack(t.text).account===$('scope').value
 const all=data.projects.flatMap(p=>p.tasks).filter(matches)
 for(const [key,label] of Object.entries(labels)){
  const t=button(label+' '+(key==='all'?all.length:all.filter(j=>j.state===key).length),()=>{filter=key;draw()})
  t.setAttribute('aria-pressed',filter===key)
  nav.append(t)
 }
 const latest=p=>Math.max(0,...p.tasks.map(t=>t.at))
 for(const p of [...data.projects].sort((a,b)=>latest(b)-latest(a))){
  const tasks=p.tasks.filter(t=>matches(t)&&(filter==='all'||t.state===filter)&&(p.name+' '+t.text).toLowerCase().includes(query)).sort((a,b)=>b.at-a.at)
  if(!tasks.length&&(filter!=='all'||query||$('scope').value))continue
  const row=el('details')
  row.open=open.has(p.name)||!!query||filter!=='all'||!!$('scope').value
  row.ontoggle=()=>{if(!query&&filter==='all')row.open?open.add(p.name):open.delete(p.name)}
  const head=el('summary','','line')
  const add=button('＋ Task',e=>{e.preventDefault();compose(p.name)})
  add.disabled=!online||busy
  head.append(el('strong',p.name),el('small',tasks.length+' tasks · '+(p.commit||'New Git repo')),el('span','','space'),add)
  row.append(head)
  for(const t of tasks){
   const item=el('div','','line task')
   const select=el('select','',t.state)
   select.setAttribute('aria-label','State of '+t.text.slice(0,50))
   for(const s of ['queued','review','done'])select.add(new Option(labels[s],s,false,s===t.state))
   select.disabled=!online||busy
   select.onchange=()=>{open.add(p.name);sync({action:'decision',name:p.name,id:t.id,state:select.value})}
   const {account,body}=unpack(t.text)
   if(account)item.append(el('b',account,'badge '+account))
   item.append(el('p',body),el('time',new Date(t.at).toLocaleString()),select)
   row.append(item)
  }
  box.append(row)
 }
 if(!box.children.length)box.append(el('div',data.projects.length?'No matching tasks.':'Ready for your first project on Alienware.','panel'))
}
async function sync(q={action:'list'}){
 if(busy)return
 busy=true
 $('error').hidden=true
 $('problem').textContent=''
 $('refresh').disabled=$('create').disabled=$('save').disabled=true
 $('status').textContent='Connecting…'
 try{
  const res=await fetch('/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(q)})
  const result=await res.json()
  if(!res.ok)throw Error(result.error||'Request failed')
  if(!data&&result.projects.length===1)open.add(result.projects[0].name)
  data=result
  online=true
  $('status').textContent='● Connected'
  $('machine').textContent=result.machine+' · ~/Deebuff · '+(result.free/2**30).toFixed(1)+' GiB free RAM · '+new Date().toLocaleTimeString()
  $('tools').replaceChildren(...result.tools.map(tool=>el('span',tool)))
  if(q.name){open.add(q.name);filter='all';$('search').value='';$('scope').value=''}
  if(modal.open)modal.close()
 }catch(e){
  online=false
  $('status').textContent=data?'Last snapshot':'Setup needed'
  $('error').hidden=false
  $('problem').textContent=$('error').textContent=e.message
 }finally{
  busy=false
  $('status').classList.toggle('online',online)
  $('save').disabled=$('refresh').disabled=false
  $('create').disabled=!online
  draw()
 }
}
$('refresh').onclick=()=>sync()
$('create').onclick=()=>compose(null)
$('search').oninput=draw
$('close').onclick=()=>modal.close()
$('scope').onchange=draw
form.onsubmit=e=>{
 e.preventDefault()
 const name=project||$('name').value.trim()
 const existing=data.projects.find(p=>p.name.toLowerCase()===name.toLowerCase())
 try{
  if(!project&&existing)throw Error('Project already exists. Use + Task on '+existing.name+'.')
  const text=prepare(existing?.tasks||[],$('account').value,$('text').value)
  sync({action:project?'task':'create',name,text})
 }catch(err){$('problem').textContent=err.message}
}
sync()

const events=new EventSource('/reports')
let handoff
events.onmessage=e=>{
 const h=handoff=JSON.parse(e.data)
 $('handoff').hidden=!h
 if(!h)return
 $('card').textContent=h.name.split('-').slice(0,2).join('-')+' · Freebuff Remote'
 const done=h.report?.kind==='DONE', ready=h.status==='open'&&!done
 $('stage').textContent=done?'Report received · needs review':h.stage+' · receiver '+h.status
 $('guidance').textContent=done?'Check the code and test evidence before accepting.':h.issue||
  (ready?'Send the prompt in a supervised Freebuff Remote chat on Alienware. Stay in the session. Results appear here.':
  'Windows will request approval for the paired Alienware and Legion transfer window. No agent starts automatically.')
 $('report').textContent=h.report?h.report.kind+' · '+h.report.text:''
 $('receive').hidden=done||h.status!=='closed'
 $('receive').disabled=false
 $('copy').hidden=!ready
}
events.onerror=()=>{
 if(!handoff)return
 $('stage').textContent='Live reporting disconnected'
 $('receive').hidden=$('copy').hidden=true
}
$('receive').onclick=async()=>{
 $('receive').disabled=true
 try{
  const r=await fetch('/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'receive',name:handoff.name})})
  if(!r.ok)throw Error((await r.json()).error)
 }catch(e){$('guidance').textContent=e.message;$('receive').disabled=false}
}
$('copy').onclick=async()=>{
 const prompt='On Alienware only, fetch the paired brief once with curl -q -fsS --max-time 15 -K "$HOME/.config/deebuff/alienware.curl" https://10.0.0.184:47832/desktop . Only proceed if the assignment is '+handoff.name+'. Follow the scoped coding brief, run tests and send the paired report. Never display credentials. Stop after reporting.'
 try{await navigator.clipboard.writeText(prompt);$('copy').textContent='Copied · send in Remote'}
 catch{$('guidance').textContent=prompt}
}
