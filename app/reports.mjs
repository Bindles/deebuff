import assert from 'node:assert/strict'
const url='http://127.0.0.1:47831/alienware'
const state=await (await fetch(url,{signal:AbortSignal.timeout(3000)})).json()
assert(Array.isArray(state.reports),'Result receiver unavailable')
const project=process.argv[2]
const reports=state.reports.filter(r=>!project||r.project.toLowerCase()===project.toLowerCase())
console.log(JSON.stringify({window:state.status,activeProject:state.brief?.project,desktopRequestedAt:state.brief?.desktopAt,latest:reports.slice(0,5)},null,2))
