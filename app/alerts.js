import {alertType} from '/types.js'
import {windowLeft} from '/time.js'
const $=id=>document.getElementById(id)
let previous,disabled=localStorage.getItem('quiet')==='yes',enabled=localStorage.getItem('notify')==='yes'
const supported='Notification' in window && isSecureContext
let hide
function sync(){
 $('quiet').checked=disabled
 $('desktop').textContent=enabled?'Turn off desktop alerts':'Enable desktop alerts'
 $('desktop').disabled=!supported
 $('permission').textContent=!supported?'In-app alerts only on this browser.':Notification.permission==='denied'?'Notifications are blocked in browser settings.':enabled?'Desktop alerts on while this page is open.':'In-app alerts while this page is open.'
 $('bell').classList.toggle('muted',disabled)
}
$('bell').onclick=()=>{$('preferences').showModal();sync()}
$('quiet').onchange=e=>{disabled=e.target.checked;localStorage.setItem('quiet',disabled?'yes':'no');sync()}
$('desktop').onclick=async()=>{
 try{enabled=!enabled&&await Notification.requestPermission()==='granted'}catch{enabled=false}
 localStorage.setItem('notify',enabled?'yes':'no');sync()
}
sync()
export function announce(rows){
 const states=new Map(rows.map(r=>[r.key,r.state+'-'+r.at]))
 const changed=previous?rows.filter(r=>alertType(r.state)&&previous.get(r.key)!==states.get(r.key)):[]
 previous=states
 if(!changed.length||disabled)return
 const r=changed.find(x=>alertType(x.state)==='attention')||changed[0]
 const title=r.source+' · '+r.label
 const message=r.title+(changed.length>1?' +'+(changed.length-1)+' more':'')
 const jump=()=>{window.focus();window.dispatchEvent(new CustomEvent('show-entry',{detail:r.key}))}
 const notice=$('notice')
 notice.querySelector('b').textContent=title
 notice.querySelector('span').textContent=message
 notice.onclick=()=>{jump();notice.hidden=true}
 clearTimeout(hide);notice.hidden=false;hide=setTimeout(()=>notice.hidden=true,8000)
 if(supported&&enabled&&Notification.permission==='granted'&&document.hidden){
  try{
   const n=new Notification(title,{tag:'deebuff-'+r.key,body:message})
   n.onclick=()=>{jump();n.close()}
  }catch{}
 }
}
window.addEventListener('fleet-update',({detail})=>{
 const online=detail.filter(d=>d.writer?.online&&d.status==='open')
 $('connected').textContent=online.length+' / '+detail.length+' writers'
 $('countdown').textContent=online.length?windowLeft(Math.min(...online.map(d=>d.expires))-Date.now())+' left':'No active writers'
})


if(window.lastFleet)window.dispatchEvent(new CustomEvent('fleet-update',{detail:window.lastFleet}))
