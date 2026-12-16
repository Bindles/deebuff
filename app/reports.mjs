import assert from 'node:assert/strict'
const base='http://127.0.0.1:47831'
const [project,device='all']=process.argv.slice(2)
assert(['all','alienware','legion'].includes(device),'Use device all, alienware or legion')
const names=device==='all'?['alienware','legion']:[device]
const windows={},reports=[]
for(const name of names){
 const res=await fetch(base+'/devices/'+name,{signal:AbortSignal.timeout(3000)})
 assert(res.ok,'Result receiver unavailable')
 const state=await res.json()
 assert(Array.isArray(state.reports),'Result receiver unavailable')
 windows[name]={window:state.status,activeProject:state.brief?.project,desktopRequestedAt:state.brief?.desktopAt}
 reports.push(...state.reports.map(r=>({...r,device:name})))
}
const latest=reports.filter(r=>!project||r.project.toLowerCase()===project.toLowerCase()).sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,5)
console.log(JSON.stringify({devices:windows,latest},null,2))
