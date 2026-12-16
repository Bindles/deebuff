const url='http://127.0.0.1:47830'
const [project,mode='status',...words]=process.argv.slice(2)
async function get(route,body){
 const res=await fetch(url+route,{redirect:'error',signal:AbortSignal.timeout(8000),...(body?{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
 const data=await res.json()
 if(!res.ok)throw Error(data.error||'Unavailable')
 return data
}
async function run(){
 if(!project)throw Error('Usage: node app/delegate.mjs PROJECT status | changes CURSOR | local TASK | diff TASK | alienware TASK | legion TASK')
 const {rows}=await get('/data')
 const found=rows.filter(r=>!r.missing&&(r.checkoutId===project||r.name.toLowerCase()===project.toLowerCase()))
 if(found.length!==1)throw Error(found.length?'Choose checkout ID from '+found.map(r=>r.checkoutId+' '+r.branch).join(', '):'Project not found in local inventory')
 const id=found[0].checkoutId
 if(mode==='changes')return get('/delta?id='+id+'&since='+(Number(words[0])||0))
 if(mode==='status'){
  const {jobs,seq,paused}=await get('/pulse')
  return {seq,paused,jobs:jobs.filter(j=>j.id===id).slice(0,3).map(({key,state,answer,tokens,newer})=>({key,state,answer,tokens,newer}))}
 }
 if(!['local','diff','alienware','legion'].includes(mode))throw Error('Unsupported target')
 const {state,key,waiting}=await get('/delegate',{target:mode==='diff'?'local':mode,id,task:words.join(' '),diff:mode==='diff',follow:true})
 return {state,key,waiting}
}
try{console.log(JSON.stringify(await run()))}catch(e){console.error(e.message);process.exitCode=1}
