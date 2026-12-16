import assert from 'node:assert/strict'
import {updates,summary} from './updates.mjs'
import {eventLabel} from './modules/alienware-28/index.mjs'
import {elapsedLabel} from './modules/legion-29/index.mjs'
for(const [a,b] of Object.entries({claim:'Assigned',create:'Queued',submit:'Submitted code',accept:'Integrated',block:'Blocked',revise:'Revision requested',release:'Released',report:'Progress',reply:'Feedback',park:'Parked',constructor:'Updated'}))assert.equal(eventLabel(a),b)
assert.equal(eventLabel(null),'Updated')
for(const [n,s] of [[-1,''],[Infinity,''],[null,''],[0,'0s'],[59999,'59s'],[60000,'1m 0s'],[98765,'1m 38s'],[3600000,'60m 0s']])assert.equal(elapsedLabel(n),s)
const at='2026-01-01T12:00:00Z'
const items=[
 {id:'02',events:[{at,cmd:'park'}],title:'Need a decision',parked:true,status:'blocked'},
 {id:'23',owner:'writer-alienware',status:'done',title:'Build',integrated:'abcdef123',events:[{at,cmd:'claim'},{at:'2026-01-01T12:01:01Z',cmd:'accept'}]}]
const reports=['DONE','UPDATE'].map(kind=>({id:'report',kind,at,device:'legion',project:'Other',text:'Reported'}))
const rows=updates({devices:[],items,reports},[],[{state:'waiting',task:'Next',at:123,key:'a'}])
assert.equal(rows.length,4)
assert.equal(rows[0].duration,'1m 1s')
assert.equal(rows[0].sha,'abcdef1')
assert.match(summary(rows),/1 need attention · 1 active or queued/)
assert(!summary(rows).includes('Legion'))
assert.match(summary(rows,'other'),/Reported/)
if(process.argv.includes('--live')){
 const r=await fetch('http://127.0.0.1:47830/updates')
 assert.equal(r.status,200)
 assert(Array.isArray(await r.json()))
 const status=await fetch('http://127.0.0.1:47830/status')
 assert.match(await status.text(),/Deebuff/)
}
console.log('PASS activity labels, durations, parked decisions, queue and per-project receipts')
