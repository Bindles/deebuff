import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const cli=path.join(root,'app','backup.mjs')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'deebuff-backup-'))
const run=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',windowsHide:true})
const hash=b=>createHash('sha256').update(b).digest('hex')
const write=(dir,name,data)=>{fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,name),data)}
let n=0
const fresh=label=>{const d=path.join(tmp,String(++n)+'-'+label);fs.mkdirSync(d,{recursive:true});return d}
const ok=(result,label)=>{assert.equal(result.status,0,label+': '+result.stderr);return result}
const fails=(result,label)=>{assert.notEqual(result.status,0,label);return result}

try{
 const source=fresh('source')
 const content={'queue.json':'{"jobs":{"01":{"status":"done"}},"events":[]}\n','build-queue.json':'[]\n','workspace.json':'[{"name":"Demo"}]\n','projects.json':'{"rows":[]}\n','pulse.json':'{"jobs":[]}\n'}
 for(const [name,text] of Object.entries(content))write(source,name,text)
 write(source,'lock','lock marker\n')
 write(source,'remote.json','{"host":"tunnel.invalid"}\n')
 write(source,'legion.json','{"status":"verified"}\n')
 write(source,'unknown.json','{"keep":"out"}\n')
 write(path.join(source,'jobs'),'job.txt','private checkout\n')

 const names=Object.keys(content).sort()
 const backup=path.join(tmp,'new-backup')
 const created=ok(run('create',backup,'--source',source),'create')
 assert.match(created.stdout,/Created backup: 5 files/)
 const manifest=JSON.parse(fs.readFileSync(path.join(backup,'manifest.json'),'utf8'))
 assert.equal(manifest.version,1)
 assert.ok(!Number.isNaN(Date.parse(manifest.createdAt)))
 assert.deepEqual(manifest.files.map(f=>f.name),names)
 assert.equal(fs.existsSync(path.join(backup,'deferred-parser.json')),false)
 for(const name of ['lock','remote.json','legion.json','unknown.json','jobs','job.txt'])assert.equal(fs.existsSync(path.join(backup,name)),false,name)
 const total=manifest.files.reduce((sum,f)=>sum+f.bytes,0)
 for(const f of manifest.files){
  const data=fs.readFileSync(path.join(source,f.name))
  assert.equal(f.bytes,data.length)
  assert.equal(f.sha256,hash(data))
  assert.deepEqual(fs.readFileSync(path.join(backup,f.name)),data)
 }
 const verified=ok(run('verify',backup),'verify')
 assert.match(verified.stdout,new RegExp('PASS backup verified: 5 files, '+total+' bytes'))
 const copy=()=>{const d=fresh('copy');fs.cpSync(backup,d,{recursive:true});return d}

 const tampered=copy()
 fs.writeFileSync(path.join(tampered,'queue.json'),'{"jobs":{"01":{"status":"lost"}},"events":[]}\n')
 fails(run('verify',tampered),'tampered content')
 const missing=copy()
 fs.unlinkSync(path.join(missing,'build-queue.json'))
 fails(run('verify',missing),'missing file')
 const extra=copy()
 fs.writeFileSync(path.join(extra,'extra.txt'),'unexpected\n')
 fails(run('verify',extra),'extra file')
 const noManifest=fresh('no-manifest')
 write(noManifest,'queue.json','{}\n')
 fails(run('verify',noManifest),'missing manifest')
 const badJson=copy()
 fs.writeFileSync(path.join(badJson,'manifest.json'),'{not json')
 fails(run('verify',badJson),'invalid manifest JSON')

 const unsafe=copy()
 const unsafeManifest=JSON.parse(fs.readFileSync(path.join(unsafe,'manifest.json'),'utf8'))
 unsafeManifest.files[0].name='../x.json'
 fs.writeFileSync(path.join(unsafe,'manifest.json'),JSON.stringify(unsafeManifest))
 fails(run('verify',unsafe),'traversal name')
 const slash=copy()
 const slashManifest=JSON.parse(fs.readFileSync(path.join(slash,'manifest.json'),'utf8'))
 slashManifest.files[0].name='sub/queue.json'
 fs.writeFileSync(path.join(slash,'manifest.json'),JSON.stringify(slashManifest))
 fails(run('verify',slash),'separator name')
 const duplicate=copy()
 const duplicateManifest=JSON.parse(fs.readFileSync(path.join(duplicate,'manifest.json'),'utf8'))
 duplicateManifest.files.push({...duplicateManifest.files[0]})
 fs.writeFileSync(path.join(duplicate,'manifest.json'),JSON.stringify(duplicateManifest))
 fails(run('verify',duplicate),'duplicate name')

 const safeTarget=fresh('fresh-target')
 const good=ok(run('restore',backup,'--source',safeTarget),'restore')
 assert.match(good.stdout,/Restored backup: 5 files/)
 for(const [name,text] of Object.entries(content)){
  assert.equal(fs.readFileSync(path.join(safeTarget,name),'utf8'),text)
 }
 assert.equal(fs.existsSync(path.join(safeTarget,'manifest.json')),false)
 assert.equal(fs.existsSync(path.join(safeTarget,'lock')),false)
 assert.equal(fs.existsSync(path.join(safeTarget,'jobs')),false)
 assert.deepEqual(fs.readdirSync(safeTarget).sort(),names)

 const unsafeTarget=fresh('unsafe-target')
 fails(run('restore',unsafe,'--source',unsafeTarget),'restore refuses unsafe manifest')
 assert.equal(fs.existsSync(path.join(tmp,'x.json')),false)
 assert.deepEqual(fs.readdirSync(unsafeTarget),[])

 const existing=fresh('existing')
 write(existing,'queue.json','{"old":true}\n')
 const refused=fails(run('restore',backup,'--source',existing),'restore refuses existing')
 assert.match(refused.stderr,/already has queue.json/)
 assert.equal(fs.readFileSync(path.join(existing,'queue.json'),'utf8'),'{"old":true}\n')
 assert.deepEqual(fs.readdirSync(existing),['queue.json'])
 ok(run('restore',backup,'--source',existing,'--force'),'restore force')
 for(const [name,text] of Object.entries(content))assert.equal(fs.readFileSync(path.join(existing,name),'utf8'),text)
 assert.equal(fs.existsSync(path.join(existing,'manifest.json')),false)

 const emptySource=fresh('empty-source')
 write(emptySource,'lock','lock\n')
 write(emptySource,'other.json','{}\n')
 const emptyBackup=path.join(tmp,'empty-backup')
 fails(run('create',emptyBackup,'--source',emptySource),'create refuses source with no state files')
 assert.equal(fs.existsSync(emptyBackup),false)
 const nonempty=fresh('nonempty')
 write(nonempty,'keep.txt','keep\n')
 fails(run('create',nonempty,'--source',source),'create refuses non-empty target')
 assert.deepEqual(fs.readdirSync(nonempty),['keep.txt'])
 const noSource=path.join(tmp,'no-source-backup')
 fails(run('create',noSource,'--source',path.join(tmp,'missing-state')),'create refuses missing source')
 assert.equal(fs.existsSync(noSource),false)

 for(const args of [[],['bogus'],['create'],['verify'],['restore'],['create',backup,'--source',source,'--force'],['create',path.join(tmp,'x'),'--bogus'],['verify',backup,'--force'],['restore',backup,'--source']]){
  fails(run(...args),'bad usage '+JSON.stringify(args))
 }
 console.log('PASS backup create, verify, tamper detection, safe restore and refusal cases')
}finally{
 fs.rmSync(tmp,{recursive:true,force:true})
}
