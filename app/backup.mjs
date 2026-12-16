import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'

const here=path.resolve(fileURLToPath(import.meta.url))
const defaultSource=path.join(path.dirname(path.dirname(here)),'.git','deebuff')
export const allow=Object.freeze(['queue.json','build-queue.json','workspace.json','projects.json','pulse.json','deferred-parser.json'])
const hash=data=>createHash('sha256').update(data).digest('hex')
const stat=file=>{try{return fs.lstatSync(file)}catch(e){if(e.code==='ENOENT')return null;throw e}}
function regular(file,label){
 const st=stat(file)
 if(!st)throw Error(label+' is missing')
 if(st.isSymbolicLink()||!st.isFile())throw Error(label+' must be a regular file')
 return st
}
function directory(dir,label){
 const st=stat(dir)
 if(!st)throw Error(label+' is missing')
 if(st.isSymbolicLink()||!st.isDirectory())throw Error(label+' must be a directory')
 return st
}
const byName=(a,b)=>a.name<b.name?-1:a.name>b.name?1:0

export function create(target,source=defaultSource){
 directory(source,'State folder')
 const dest=path.resolve(target)
 const existing=stat(dest)
 if(existing){
  if(existing.isSymbolicLink()||!existing.isDirectory())throw Error('Target must be a new or empty directory')
  if(fs.readdirSync(dest).length)throw Error('Target directory is not empty')
 }
 const files=[]
 for(const name of allow){
  const file=path.join(source,name),st=stat(file)
  if(!st)continue
  if(st.isSymbolicLink()||!st.isFile())throw Error(name+' must be a regular file')
  files.push({name,data:fs.readFileSync(file)})
 }
 files.sort(byName)
 if(!files.length)throw Error('No allowlisted state files found in '+source)
 if(!existing)fs.mkdirSync(dest,{recursive:true})
 const written=[]
 try{
  for(const f of files){
   fs.writeFileSync(path.join(dest,f.name),f.data,{flag:'wx',mode:0o600})
   written.push(f.name)
  }
  const manifest={version:1,createdAt:new Date().toISOString(),files:files.map(f=>({name:f.name,bytes:f.data.length,sha256:hash(f.data)}))}
  fs.writeFileSync(path.join(dest,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600})
  return {files:files.map(f=>f.name),bytes:files.reduce((n,f)=>n+f.data.length,0)}
 }catch(e){
  for(const name of [...written,'manifest.json']){try{fs.unlinkSync(path.join(dest,name))}catch{}}
  throw e
 }
}

function load(backup){
 const dir=path.resolve(backup)
 directory(dir,'Backup folder')
 const manifestFile=path.join(dir,'manifest.json'),st=stat(manifestFile)
 if(st?.isSymbolicLink())throw Error('manifest.json must not be a symlink')
 regular(manifestFile,'manifest.json')
 let manifest
 try{manifest=JSON.parse(fs.readFileSync(manifestFile,'utf8'))}catch{throw Error('manifest.json is not valid JSON')}
 if(!manifest||typeof manifest!=='object'||Array.isArray(manifest)||manifest.version!==1||!Array.isArray(manifest.files))throw Error('Unsupported manifest')
 if(typeof manifest.createdAt!=='string'||Number.isNaN(Date.parse(manifest.createdAt)))throw Error('Manifest createdAt is invalid')
 const names=new Set(),entries=[]
 for(const entry of manifest.files){
  if(!entry||typeof entry!=='object'||Array.isArray(entry))throw Error('Invalid manifest entry')
  const {name,bytes,sha256}=entry
  if(typeof name!=='string'||!allow.includes(name)||/[/\\]/.test(name))throw Error('Unsafe file name in manifest: '+String(name))
  if(names.has(name))throw Error('Duplicate file in manifest: '+name)
  if(!Number.isSafeInteger(bytes)||bytes<0)throw Error('Invalid size for '+name)
  if(typeof sha256!=='string'||!/^[a-f0-9]{64}$/.test(sha256))throw Error('Invalid checksum for '+name)
  names.add(name);entries.push({name,bytes,sha256})
 }
 const unlisted=fs.readdirSync(dir).filter(n=>n!=='manifest.json'&&!names.has(n))
 if(unlisted.length)throw Error('Unexpected entry in backup: '+unlisted.sort()[0])
 const files=new Map()
 for(const entry of entries){
  const file=path.join(dir,entry.name)
  regular(file,entry.name)
  const data=fs.readFileSync(file)
  if(data.length!==entry.bytes)throw Error('Size mismatch for '+entry.name)
  if(hash(data)!==entry.sha256)throw Error('Checksum mismatch for '+entry.name)
  files.set(entry.name,data)
 }
 return {entries,files}
}

export function verify(backup){
 const {entries}=load(backup)
 return {files:entries.map(e=>e.name),bytes:entries.reduce((n,e)=>n+e.bytes,0)}
}

export function restore(backup,source=defaultSource,force=false){
 const {entries,files}=load(backup)
 const dest=path.resolve(source)
 const existing=stat(dest)
 if(existing){
  if(existing.isSymbolicLink()||!existing.isDirectory())throw Error('State target must be a directory')
  if(!force){
   const present=allow.filter(n=>stat(path.join(dest,n)))
   if(present.length)throw Error('State folder already has '+present[0]+'. Use --force to replace.')
  }
 }
 for(const entry of entries){
  const st=stat(path.join(dest,entry.name))
  if(st&&(st.isSymbolicLink()||!st.isFile()))throw Error(entry.name+' in the state folder must be a regular file')
 }
 fs.mkdirSync(dest,{recursive:true})
 const staged=[]
 try{
  for(const entry of entries){
   const tmp=path.join(dest,'.'+entry.name+'.'+process.pid+'.tmp')
   fs.writeFileSync(tmp,files.get(entry.name),{flag:'wx',mode:0o600})
   staged.push([tmp,path.join(dest,entry.name)])
  }
 }catch(e){
  for(const [tmp] of staged){try{fs.unlinkSync(tmp)}catch{}}
  throw e
 }
 for(const [tmp,target] of staged)fs.renameSync(tmp,target)
 return {files:entries.map(e=>e.name),bytes:entries.reduce((n,e)=>n+e.bytes,0)}
}

function parse(args){
 let source=defaultSource,force=false
 const given={source:false,force:false},positional=[]
 for(let i=0;i<args.length;i++){
  const a=args[i]
  if(a==='--source'){
   const v=args[++i]
   if(!v||v.startsWith('--'))throw Error('--source needs a folder')
   source=path.resolve(v);given.source=true
  }else if(a==='--force'){force=true;given.force=true}
  else if(a.startsWith('--'))throw Error('Unknown option '+a)
  else positional.push(a)
 }
 return {source,force,given,positional}
}

export function main(argv){
 const [cmd,...rest]=argv
 const {source,force,given,positional}=parse(rest)
 if(cmd==='create'){
  if(positional.length!==1||given.force)throw Error('Usage: node app/backup.mjs create <target> [--source <stateDir>]')
  const out=create(positional[0],source)
  console.log('Created backup: '+out.files.length+' files, '+out.bytes+' bytes')
 }else if(cmd==='verify'){
  if(positional.length!==1||given.source||given.force)throw Error('Usage: node app/backup.mjs verify <backupDir>')
  const out=verify(positional[0])
  console.log('PASS backup verified: '+out.files.length+' files, '+out.bytes+' bytes')
 }else if(cmd==='restore'){
  if(positional.length!==1)throw Error('Usage: node app/backup.mjs restore <backupDir> [--source <stateDir>] [--force]')
  const out=restore(positional[0],source,force)
  console.log('Restored backup: '+out.files.length+' files, '+out.bytes+' bytes')
 }else throw Error('Usage: node app/backup.mjs create|verify|restore ...')
}

const invoked=process.argv[1]?path.resolve(process.argv[1]):''
const same=process.platform==='win32'?invoked.toLowerCase()===here.toLowerCase():invoked===here
if(same){
 try{main(process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=1}
}
