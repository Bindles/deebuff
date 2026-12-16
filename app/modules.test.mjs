import assert from 'node:assert/strict'
import {attentionRank} from './modules/alienware-23/index.mjs'
import {contactAge} from './modules/legion-24/index.mjs'
import {workSummary} from './modules/alienware-25/index.mjs'
import {shortTitle} from './modules/legion-27/index.mjs'
for(const [i,state] of ['blocked','review','waiting','running','done','unknown','constructor','__proto__','toString'].entries()){
 assert.equal(attentionRank(Object.freeze({state})),Math.min(i,5))
}
assert.equal(attentionRank(null),5)
assert.equal(attentionRank(),5)
for(const n of [-1,NaN,Infinity,'1',null,undefined])assert.equal(contactAge(n),'Unknown')
for(const [n,s] of [[0,'Just now'],[59999,'Just now'],[60000,'1m ago'],[3599999,'59m ago'],[3600000,'1h ago'],[7200000,'2h ago']])assert.equal(contactAge(n),s)
for(const t of [null,'x',[],[1,'constructor']])assert.deepEqual(workSummary(t),{active:0,needsMe:0,done:0,waiting:0})
assert.deepEqual(workSummary(Object.freeze(['running','blocked','review','waiting','done','queued','x'])),{active:1,needsMe:2,waiting:2,done:1})
assert.equal(shortTitle(' status   is  good '),'status is good')
assert.equal(shortTitle(null),'Untitled')
assert.equal(shortTitle('   '),'Untitled')
for(const n of [49,50,51,52,53,54])assert.equal(shortTitle('😀'.repeat(n)),n>52?'😀'.repeat(49)+'...':'😀'.repeat(n))
console.log('PASS 37 cases across four integrated writer modules')
