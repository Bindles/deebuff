import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'project-client-'))
const run=(cmd,args)=>execFileSync(cmd,args,{cwd:tmp,windowsHide:true,encoding:'utf8',timeout:12000})
const source=fs.readFileSync('app/pair/projects.sh','utf8').replaceAll('\r\n','\n')
const client=source.replace('root=/c/project','root="$PWD/repos"\nmock="$PWD"').replace('sleep 10','untilSec=0').replace(/^get\(\).*$/m,'get(){ if [[ "$1" == --data-binary ]]; then cat > "$mock/receipt"; else cp "$mock/job" "$3"; fi; }')
fs.writeFileSync(path.join(tmp,'client.sh'),client)
function send(act,slug,job,text){
 const line='PROJECT_V1 '+act+' '+'a'.repeat(32)+' '+slug+' '+job.repeat(32)+' '+Buffer.from(text).toString('base64')
 fs.writeFileSync(path.join(tmp,'job'),'Project\n'+line+'\nhttps://10.0.0.184:47832/result/'+'a'.repeat(32)+'\n')
 run('C:/Program Files/Git/bin/bash.exe',['client.sh'])
 return fs.readFileSync(path.join(tmp,'receipt'),'utf8')
}
const receipt=send('create','Test','b','first')
assert.match(receipt,/DONE/)
// The previous client exited on the first idle reply after a delivery.
const idle=client.replace('cp "$mock/job" "$3"', 'if [[ "$1" == */desktop ]]; then echo "Already reported." > "$3"; else cp "$mock/job" "$3"; fi')
fs.writeFileSync(path.join(tmp,'idle.sh'),idle+'\necho survived\n')
assert.match(run('C:/Program Files/Git/bin/bash.exe',['idle.sh']),/survived/)
assert.equal(send('create','Test','b','first'),receipt)
assert.match(send('task','Test','c','test $(echo unsafe) 🌈'),/DONE/)
assert.equal(fs.readFileSync(path.join(tmp,'repos/Test/tasks/'+'c'.repeat(32)+'.md'),'utf8'),'test $(echo unsafe) 🌈')
assert.equal(run('git',['-C','repos/Test','rev-list','--count','HEAD']).trim(),'2')
fs.mkdirSync(path.join(tmp,'repos/Taken'))
assert.match(send('create','Taken','d','no'),/BLOCKED/)
console.log('PASS two scoped commits, replay, literal content and existing directory refusal')
