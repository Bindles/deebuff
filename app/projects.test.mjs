import assert from 'node:assert/strict'
import {merge} from './projects.mjs'
const a={checkoutId:'a',name:'Iron',head:'first',trackedChanges:1}
const b={...a,checkoutId:'b'}
const next=(rows,...checkouts)=>merge(rows,{generatedAt:'now',checkouts})
const initial=next([],a,b)
assert.equal(initial.length,2)
assert.equal(initial[0].changedAt,null)
const changed=next(initial,{...a,trackedChanges:2})
assert.equal(changed[0].changedAt,'now')
assert.equal(changed[1].missing,true)
assert.equal(changed[1].checkoutId,'b')
const restored=next(changed,a,b)
assert(!restored[1].missing)
assert.equal(restored.length,2)
console.log('PASS checkout identity, changes and recovery after missing scans')
