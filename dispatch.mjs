import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'

const root=path.dirname(fileURLToPath(import.meta.url))
const file=name=>path.join(root,name)
const cards=JSON.parse(fs.readFileSync(file('cards.json')))
const [cmd='list',id,arg,reason]=process.argv.slice(2)
function check(ok,msg){ if(!ok) throw Error(msg) }
function git(cwd,...args){
  return execFileSync('git',args,{cwd,encoding:'utf8',windowsHide:true}).trimEnd()
}
const main=(...args)=>git(root,...args)
const storage=file('.git/deebuff')
check(fs.existsSync(file('.git/HEAD')),'Use the primary repository.')
fs.mkdirSync(storage,{recursive:true})
const lock=storage+'/lock', record=storage+'/queue.json'
const deps=c=>c[4].split(' ').filter(Boolean)
const find=k=>cards.find(c=>c[0]===k)
const busy=j=>['active','review','blocked'].includes(j.status)
const overlap=(a,b)=>[a,b].some((s,i)=>[b,a][i].toLowerCase().startsWith(s.toLowerCase()+'/'))||a.toLowerCase()===b.toLowerCase()
function run(){
  const db=fs.existsSync(record)?JSON.parse(fs.readFileSync(record)):{jobs:{},events:[]}
  if(process.env.DEEBUFF_VERSION!==undefined)
    check(String(db.events.length)===process.env.DEEBUFF_VERSION,'Queue changed. Review the latest update first.')
  cards.push(...(db.extra||[]))
  const jobs=db.jobs, c=find(id), job=jobs[id]
  if(process.env.DEEBUFF_ASSIGNMENT){
    check(job && path.basename(job.dir)===process.env.DEEBUFF_ASSIGNMENT && job.owner.startsWith('freebuff-'),'Assignment expired')
    check(['brief','report','block','submit'].includes(cmd),'Worker command denied')
  }
  const missing=c=>deps(c).filter(k=>jobs[k]?.status!=='done')
  const status=c=>jobs[c[0]]?.status??(missing(c).length?'waiting':'ready')
  const seen=new Set()
  function visit(c,stack=[]){
    check(c&&!stack.includes(c[0]),'Missing or cyclic dependency')
    if(seen.has(c[0]))return
    deps(c).forEach(k=>visit(find(k),[...stack,c[0]]));seen.add(c[0])
  }
  for(const c of cards){
    check(/^[0-9]{2}$/.test(c[0])&&/^[a-z0-9_-]+(\/[a-z0-9_-]+)*$/.test(c[7]),'Unsafe task or scope')
    visit(c)
  }
  check(seen.size===cards.length,'Duplicate card')
  const occupied=Object.values(jobs).filter(j=>busy(j)&&!j.parked).length+Number(Boolean(db.helper))
  if(cmd==='list'){
    if(db.helper) console.log('Read-only helper',db.helper)
    for(const c of cards)console.log(c[0],status(c).padEnd(8),c[3],jobs[c[0]]?.owner||missing(c).join(' '))
    return
  }
  if(cmd==='board'){
    const template=fs.readFileSync(file('roadmap.html'),'utf8')
    const state=Object.fromEntries(Object.entries(jobs).map(([k,j])=>[k,{status:j.status[0].toUpperCase()+j.status.slice(1),note:[j.owner,j.channel,j.note,j.sha,j.verification].filter(Boolean).join(' · ')}]))
    const snapshot=template.replace(/const cards=\[[\s\S]*?\];/,()=> 'const cards='+JSON.stringify(cards).replaceAll('<','\\u003c')+';')
      .replace('application/json">{}</script>',()=> 'application/json">'+JSON.stringify({id:randomUUID(),state}).replaceAll('<','\\u003c')+'</script>')
      .replace('Planning sandbox','Coordinator snapshot · '+new Date().toLocaleString()).replace('Astra week\';','All cards\';')

      .replace("view='Astra week'","view='All cards'")
      .replace('select.onchange=',"if(state[id]?.note){const info=document.createElement('p');info.textContent=state[id].note.split(' · ').slice(0,2).join(' · ');a.querySelector('small').after(info)}select.disabled=true;note.readOnly=true;select.onchange=")
      .replace('Status changes here are private what-if notes. Only coordinator claims assign work.','Read only · Refresh with node dispatch.mjs board.')
    fs.writeFileSync(file('progress.html'),snapshot)
    return
  }
  if(cmd==='create'){
    const {title,scope,task,proof}=JSON.parse(arg)
    check([title,scope,task,proof].every(v=>typeof v==='string'&&v.trim()&&v.length<=1200&&!/[<>\x00]/.test(v)),'Fill every field without angle brackets.')
    check(title.length<=100&&scope.length<=80&&/^[a-z0-9_-]+(\/[a-z0-9_-]+)*$/.test(scope),'Use a short title and relative lowercase folder.')
    const next=String(1+Math.max(...cards.map(c=>Number(c[0])))).padStart(2,'0')
    check(next===id&&next.length===2,'Invalid next card number')
    ;(db.extra??=[]).push([id,1,'Builder',title,'',task,proof,scope])
  }else check(c,'Pass a two-digit card ID')
  if(cmd==='brief'){
    console.log('DB-'+id,status(c),c[3],job?.dir||'Unassigned',c[7],c[5],c[6],...deps(c).map(k=>k+' '+(jobs[k]?.note||'pending')),'Read AGENTS.md. Return evidence and one scoped commit.',job?.note||'',job?.reply||'')
    return
  }
  if(cmd==='create'){
    console.log(id)
  }else if(cmd==='helper'){
    check(job?.status==='active'&&occupied<2&&!db.helper,'No helper slot')
    check(arg&&arg!==job.owner&&reason,'Provide a different helper and one bounded question')
    db.helper={id,owner:arg,question:reason}
  }else if(cmd==='return'){
    check(db.helper?.id===id&&arg,'Supply helper result for its parent')
    job.helperResult=arg
    delete db.helper
  }else if(cmd==='claim'){
    check(status(c)==='ready','Unavailable or missing prerequisites')
    check(/^[a-zA-Z0-9_-]{1,40}$/.test(arg||''),'Supply a worker label')
    const running=Object.values(jobs).filter(busy)
    check(occupied<2,'Two workspaces already reserved')
    check(!running.some(j=>overlap(j.scope,c[7])||j.owner===arg),'Scope or worker already occupied')
    const base=main('rev-parse','HEAD')
    check(!main('status','--porcelain','--untracked-files=no'),'Commit coordinator changes first')
    const bridge=arg.startsWith('freebuff-')
    const dir=path.join(bridge?file('workers'):storage+'/jobs',id+'-'+randomUUID().slice(0,8))
    main('clone','--quiet','--no-hardlinks','--single-branch',root,dir)
    git(dir,'remote','remove','origin')
    git(dir,'switch','-q','-c','codex/db-'+id)
    if(bridge){
      const config={mcpServers:{['deebuff_'+id]:{command:process.execPath,args:[file('bridge.mjs'),id,path.basename(dir)]}}}
      fs.mkdirSync(path.join(dir,'.agents'),{recursive:true})
      fs.appendFileSync(path.join(dir,'.git/info/exclude'),'\n/.agents/mcp.json\n')
      fs.writeFileSync(path.join(dir,'.agents/mcp.json'),JSON.stringify(config,null,2),{flag:'wx'})
    }
    jobs[id]={dir,owner:arg,scope:c[7],base,status:'active'}
    console.log(dir)
  }else{
    check(db.helper?.id!==id,'Return helper first')
    check(job&&busy(job),'No open claim')
    const {dir,scope,base}=job
    if(cmd==='park'){
      check(job.status==='blocked'&&arg,'Only blocked jobs can be parked')
      job.parked=true
    }else if(cmd==='report'||cmd==='reply'){
      check(arg?.trim()&&arg.length<=1200,'Supply a short message')
      check(cmd==='reply'||job.status==='active','Assignment is not active')
      job[cmd==='reply'?'reply':'note']=arg
    }else if(cmd==='block'||cmd==='release'||cmd==='revise'){
      if(cmd==='block')check(job.status==='active','Assignment is not active')
      check(arg,'Explain the decision')
      check(cmd!=='revise'||job.status!=='active','Already active')
      if(cmd==='revise'&&job.parked){
        check(occupied<2,'Two workspaces already reserved')
        delete job.parked
      }
      if(cmd==='release') delete jobs[id]
      else if(cmd==='block')Object.assign(job,{status:'blocked',note:arg})
      else Object.assign(job,{status:'active',reply:arg})
    }else if(cmd==='submit'||cmd==='accept'){
      const approving=cmd==='accept'
      check(job.status===(approving?'review':'active'),'Invalid stage')
      check(approving?arg?.trim()&&arg.toLowerCase()!==job.owner.toLowerCase()&&reason?.trim():arg?.trim(),'Provide evidence or an independent reviewer and test result')
      check(!git(dir,'status','--porcelain'),'Worker must commit all intended edits')
      const sha=git(dir,'rev-parse','HEAD')
      check(git(dir,'rev-list','--parents','-1',sha)===sha+' '+base,'Provide exactly one commit on the assigned base')
      const files=git(dir,'diff','--no-renames','--name-only','-z',base,sha).split('\0').filter(Boolean)
      check(files.length&&files.every(f=>f.startsWith(scope+'/')),'Changes outside assigned area or empty commit')
      check(!/^(120000|160000) /m.test(git(dir,'ls-tree','-r',sha,'--',scope)),'No symlinks or nested repositories')
      console.log(sha,files)
      if(!approving)Object.assign(job,{status:'review',note:arg,sha})
      else{
        check(sha===job.sha,'Changed since submission')
        check(main('branch','--show-current')==='main'&&!main('status','--porcelain','--untracked-files=no'),'Primary main must be clean')
        check(!main('status','--porcelain','--ignored','--untracked-files=all','--',scope),'Untracked work in target directory')
        check(!main('diff','--name-only',base,'HEAD','--',scope),'Target changed. Reconcile separately.')
        main('merge-base','--is-ancestor',base,'HEAD')
        main('fetch','--quiet','--no-tags',dir,sha)
        main('cherry-pick','-x',sha)
        Object.assign(job,{status:'done',reviewer:arg,verification:reason,integrated:main('rev-parse','HEAD')})
      }
    }else throw Error('Unknown action')
  }
  if(jobs[id] && ['submit','report','block'].includes(cmd)){
    jobs[id].channel=process.env.DEEBUFF_ASSIGNMENT?'MCP bridge':'Direct CLI'
  }
  db.events.push({at:new Date().toISOString(),cmd,id,arg,reason,job:jobs[id]||job})
  fs.writeFileSync(record+'.tmp',JSON.stringify(db,null,2))
  fs.renameSync(record+'.tmp',record)
}
try{
  const deadline=Date.now()+3000
  const pause=new Int32Array(new SharedArrayBuffer(4))
  while(true){
    try{fs.mkdirSync(lock);break}
    catch(e){
      if(e.code!=='EEXIST'||Date.now()>=deadline)throw e
      Atomics.wait(pause,0,0,40)
    }
  }
  try{run()}finally{fs.rmdirSync(lock)}
}catch(e){console.error(e.message);process.exitCode=1}
