import assert from 'node:assert/strict'
import {collect} from './accounts.js'
// Fictional sidebar snapshots. No Desktop client required.
const chat={title:'Example',project:'Demo',lane:'Active chats'}
const sample=(slot,rows=[chat])=>({slot,rows})
const initial=collect([],[],null)
assert.equal(initial.length,4)
assert.ok(initial.every(p=>p.status==='Unchecked'))
const first=collect(initial,[sample('C'),sample('A')],1)
assert.equal(first[1].status,'No window')
const second=collect(first,[sample('A',[{...chat,title:'New'},chat]),sample('C',[])],2)
assert.deepEqual(second[0].rows.map(r=>r.at),[2,1])
assert.equal(second[2].status,'Sidebar unavailable')
assert.equal(second[2].checked,1)
assert.equal(second[2].rows[0].at,1)
const third=collect(second,[sample('D'),sample('D'),sample('C',[{...chat,lane:'Settled'}])],3)
assert.equal(third[3].status,'Multiple windows')
assert.equal(third[2].rows[0].at,3)
console.log('PASS four slots, reordered chats, stale snapshots, ambiguous windows and lane changes')
