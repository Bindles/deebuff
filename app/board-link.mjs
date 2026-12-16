import {createInterface} from 'node:readline'
import {Readable} from 'node:stream'
const origin='http://127.0.0.1:47831'
export function boardLink(wake){
 const stop=new AbortController()
 let snapshot,retry
 async function connect(){
  try{
   const res=await fetch(origin+'/events',{signal:stop.signal,redirect:'error'})
   if(!res.ok)throw Error('Board unavailable')
   for await(const line of createInterface({input:Readable.fromWeb(res.body)})){
    if(!line.startsWith('data: '))continue
    const next=JSON.parse(line.slice(6))
    const changed=!snapshot||next.version!==snapshot.version||next.reports[0]?.at!==snapshot.reports[0]?.at
    snapshot=next
    wake(changed?'board':'devices')
   }
  }catch{}finally{
   snapshot=null
   if(!stop.signal.aborted){wake('board');retry=setTimeout(connect,3000)}
  }
 }
 connect()
 return {
  async read(){
   if(snapshot)return snapshot
   const r=await fetch(origin+'/state',{redirect:'error',signal:AbortSignal.timeout(2500)})
   if(!r.ok)throw Error('Board offline')
   return r.json()
  },
  close(){stop.abort();clearTimeout(retry)}
 }
}
export async function reviewAction(body){
 const {action,id,sha,message,version}=body
 if(!/^[0-9]{2}$/.test(id)||!['inspect','accept','revise','reply'].includes(action))throw Error('Unknown action')
 const get=async url=>{
  const r=await fetch(origin+url,{redirect:'error',signal:AbortSignal.timeout(5000)})
  if(!r.ok)throw Error('Card changed. Reopen it.')
  return r.json()
 }
 const state=await get('/state')
 const item=state.items.find(i=>i.id===id)
 if(!item||!['active','blocked','review'].includes(item.status))throw Error('Card already closed.')
 const patch=item.status==='review'?await get('/diff/'+id):{}
 if(action==='inspect')return {id,title:item.title,task:item.task,status:item.status,proof:item.proof,note:item.note,version:state.version,...patch}
 if(version!==state.version||sha!==patch.sha)throw Error('Board changed. Review the current card before deciding.')
 if(typeof message!=='string'||!message.trim()||message.length>1200)throw Error('Add evidence or a short reply.')
 if(action==='revise'&&item.owner?.startsWith('writer-'))throw Error('Use the delivery board to reopen a writer checkout.')
 const r=await fetch(origin+'/action',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({action,id,version,sha,message}),redirect:'error',signal:AbortSignal.timeout(30000)})
 const out=await r.json()
 if(!r.ok)throw Error(out.error||'Decision could not be saved')
 return {id}
}
