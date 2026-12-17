const base='http://127.0.0.1:47831'
const match=name=>/^DB-\d+-[a-f0-9]{8}$/.test(name)
export function summary(state){
 const device=state.devices.find(d=>d.name==='alienware')
 if(!device||!match(device.project))return null
 const report=state.reports.find(r=>r.device==='alienware'&&r.project===device.project)
 return {name:device.project,status:device.status,stage:device.stage,issue:device.issue,
  report:report?{kind:report.kind,text:report.text.slice(0,2000),at:report.at}:null}
}
export async function relay(res){
 const ctrl=new AbortController()
 res.on('close',()=>ctrl.abort())
 res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'})
 res.write('retry: 15000\n\n')
 try{
  const response=await fetch(base+'/events',{signal:ctrl.signal,redirect:'error'})
  if(!response.ok)throw Error()
  let buffer=''
  for await(const chunk of response.body.pipeThrough(new TextDecoderStream())){
   buffer+=chunk
   let i
   while((i=buffer.indexOf('\n\n'))>=0){
    const line=buffer.slice(0,i)
    buffer=buffer.slice(i+2)
    if(line.startsWith('data: '))res.write('data: '+JSON.stringify(summary(JSON.parse(line.slice(6))))+'\n\n')
   }
  }
 }catch{}finally{ctrl.abort();res.end()}
}
export async function receive(name){
 const url=base+'/devices/alienware'
 const d=await (await fetch(url,{signal:AbortSignal.timeout(4000)})).json()
 if(!match(name)||d.brief?.project!==name||!d.paired||d.status!=='closed')throw Error('Check the current assignment in Multi-PC controls.')
 const response=await fetch(url,{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({action:'start'}),signal:AbortSignal.timeout(8000)})
 if(!response.ok)throw Error('Could not open the private receiver.')
}
