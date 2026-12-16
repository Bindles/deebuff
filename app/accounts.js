const $=id=>document.getElementById(id)
const slots=[...'ABCD']
function el(tag,text,cls){
 const node=document.createElement(tag)
 node.textContent=text
 if(cls)node.className=cls
 return node
}
export function collect(previous,data,now){
 return slots.map((slot,i)=>{
  const matches=data.filter(d=>d.slot===slot)
  const old=previous[i]
  const live=matches.length===1&&matches[0].rows.length>0
  const status=!now?'Unchecked':live?'':matches.length>1?'Multiple windows':matches.length?'Sidebar unavailable':'No window'
  const key=r=>JSON.stringify([r.project,r.title,r.lane])
  const before=new Map(old?.rows.map(r=>[key(r),r.at])||[])
  const rows=live?matches[0].rows.map(r=>({...r,at:before.get(key(r))||now})):old?.rows||[]
  return {slot,status,rows,checked:live?now:old?.checked}
 })
}
export function mountAccounts(update){
 if(location.host!=='127.0.0.1:47830')return
 $('accounts').hidden=false
 let profiles=collect([],[],null)
 const names={A:'Legion',B:'Profile B',C:'Alienware',D:'Profile D'}
 const label=s=>localStorage.getItem('profile/'+s)||names[s]
 const time=t=>new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
 function draw(sync=true){
  const query=$('findChat').value.toLowerCase().trim()
  const opened=new Set([...$('profiles').querySelectorAll('details[open]')].map(n=>n.id))
  $('profiles').replaceChildren()
  const events=[]
  for(const {slot,rows,status,checked} of profiles){
   const title=label(slot)
   const list=rows.filter(r=>[title,r.project,r.title,r.lane].join(' ').toLowerCase().includes(query))
   const box=el('details','')
   box.id='profile-'+slot
   box.open=query?!!list.length:opened.has(box.id)
   const top=el('summary','')
   top.append(el('i',slot),el('b',title),el('small',status||(list.length+' chats')),el('span','⌄'))
   const body=el('div','','profile-body')
   const edit=el('input','')
   edit.value=title
   edit.maxLength=26
   edit.setAttribute('aria-label','Profile '+slot+' label')
   const form=el('form','','row')
   form.append(edit,el('button','Rename'))
   form.onsubmit=e=>{
    e.preventDefault()
    if(edit.value.trim())localStorage.setItem('profile/'+slot,edit.value.trim())
    draw()
   }
   body.append(form,el('small',checked?(status?'Last seen ':'Sidebar checked ')+time(checked):status==='No window'?'Open a Desktop profile, then refresh.':'Show the project sidebar, then refresh.'))
   for(const row of list){
    const b=el('button','')
    b.append(el('small',row.project+' · '+row.lane),el('span',row.title))
    b.onclick=()=>{$('views').querySelector('[data-mode=Chats]')?.click();$('scope').value=row.project.toLowerCase();$('scope').dispatchEvent(new Event('change'));$('stream').scrollIntoView({block:'nearest'})}
    body.append(b)
   }
   box.append(top,body)
   $('profiles').append(box)
   if(sync)rows.forEach((r,index)=>events.push({
    source:title,kind:'Freebuff',slot,at:r.at,key:'sidebar-'+slot+'-'+index+'-'+r.at,
    project:r.project,title:r.title,label:status?'Last seen':r.lane,state:'observed',events:[],
    description:'Sidebar checked at '+time(checked)+'. The feed shows when this chat first appeared in this section. Execution and completion are unverified.',
    link:'#'+box.id
   }))
  }
  if(sync)update(events)
 }
 async function scan(){
  $('syncAccounts').disabled=true
  $('snapshot').textContent='Reading Desktop sidebars…'
  try{
   const res=await fetch('/sidebar',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
   if(!res.ok)throw Error()
   profiles=collect(profiles,await res.json(),new Date().toISOString())
   $('snapshot').textContent=profiles.filter(p=>!p.status).length+' of 4 readable · '+time(Date.now())+' · Manual refresh'
   draw()
  }catch{$('snapshot').textContent='Refresh failed · showing previous snapshot'}
  finally{$('syncAccounts').disabled=false}
 }
 $('syncAccounts').onclick=scan
 $('findChat').oninput=()=>draw(false)
 draw()
 $('snapshot').textContent='Refresh to read open sidebars · No background scans'
}
