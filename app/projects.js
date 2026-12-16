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
 $('summary').textContent=data.issue||(data.busy?'Refreshing…':'This PC · '+rows.filter(r=>!r.missing).length+' checkouts seen · '+date(data.at))+(watching?' · Checking every 15 min until '+date(data.end):' · Watch off')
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
  const link=(name,label)=>'<a class="projects" href="http://127.0.0.1:47831/#'+name+'?project='+esc(encodeURIComponent(title))+'&amp;counts='+encodeURIComponent(totals)+'">'+label+' ↗</a>'
  return '<article class="stack"><div class="row"><h2>'+esc(title)+'</h2><span class="fill"></span><small>'+(g.length>1?g.length+' related checkouts':'')+'</small></div>'+g.map(r=>{
   const counts=r.trackedChanges==null?'Status unknown':(r.trackedChanges+' tracked · '+r.untrackedFiles+' new')
   return '<div class="callout stack"><small>'+esc(data.roots?.[r.rootIndex]?.name)+' / '+esc(r.relativePath||r.name)+'</small><b>'+esc(r.branch||r.head?.slice(0,8)||'No commits')+'</b><span class="'+(r.missing||dirty(r)?'gold':'green')+'">'+(r.missing?'Missing from scan · '+date(r.observedAt):counts+(r.unpushedCommits==null?' · Push unknown':' · '+r.unpushedCommits+' ahead'))+'</span><small>Commit · '+date(r.lastCommitAt)+(r.changedAt?' · Change seen '+date(r.changedAt):'')+'</small></div>'
  }).join('')+'<input aria-label="Next step for '+esc(title)+'" data-note="'+id+'" maxlength="350" placeholder="Remember a next step on this browser…" value="'+esc(note(id))+'"><div class="row"><small>Draft for</small>'+link('alienware','Alienware')+link('legion-desktop','Legion')+'</div></article>'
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
setInterval(()=>load(),4000)
