import {receiver,digest} from './index.mjs'
import {once} from 'node:events'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
const ticket='0123456789abcdef01234567'
const p=receiver(ticket,true)
p.stderr.pipe(process.stderr)
try{
 const lines=createInterface({input:p.stdout})
 const [line]=await once(lines,'line',{signal:AbortSignal.timeout(6000)})
 const url='http://127.0.0.1:'+line.split(' ')[1]+'/'+ticket+'/'
 assert.equal((await fetch(url+'wrong/12/1/0')).status,400)
 const receipt=once(lines,'line',{signal:AbortSignal.timeout(6000)})
 assert.equal((await fetch(url+digest(ticket)+'/12/1/0')).status,200)
 assert.equal((await receipt)[0],'RECEIPT 12 1 0')
 console.log('PASS: Windows loopback, rejected bad digest and accepted valid result')
}finally{p.kill()}
