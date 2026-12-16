import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {workspace,setup,inboxAction,profile} from './workspace.mjs'

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'deebuff-inbox-'))
const hash=s=>createHash('sha256').update(s).digest('hex')
const reserved='Reserved for the independent project inbox. Desktop should stop without executing, decoding or reporting this packet.'
function fake(){
 const calls=[]
 const send=async(action,card)=>{
  assert.equal(action,'publish')
  calls.push(card)
  if(!card.task.startsWith('PROJECT_V1 '))return {brief:{id:'setup',project:card.project,task:card.task}}
  const first=card.task.split('\n')[0]
  assert.match(first,/^PROJECT_V1 (create|task) [a-f0-9]{32} \S+ [a-f0-9]{32} [A-Za-z0-9+/=]+$/)
  const ticket=hash('/ticket/'+card.task).slice(0,32)
  return {brief:{id:'brief-'+calls.length,project:card.project,task:'starter brief',next:[{id:ticket,project:card.project,task:card.task}]}}
 }
 return {calls,send}
}
function packet(card){
 const lines=card.task.split('\n')
 const match=/^PROJECT_V1 (create|task) ([a-f0-9]{32}) (\S+) ([a-f0-9]{32}) ([A-Za-z0-9+/=]+)$/.exec(lines[0])
 assert.ok(match,'packet line')
 assert.equal(lines[1],reserved)
 assert.equal(lines.length,2)
 return {action:match[1],projectId:match[2],name:match[3],jobId:match[4],text:Buffer.from(match[5],'base64').toString('utf8')}
}
try{
 // Create a project and add a task.
 const file=path.join(tmp,'workspace.json')
 const box=fake()
 const ws=workspace(file,box.send)
 assert.equal(profile,'Legion project service')
 const created=await ws.add({name:'Weekend-Notes',text:'Write the first note'})
 assert.match(created.id,/^[a-f0-9]{32}$/)
 assert.deepEqual(created,{id:created.id,state:'queued'})
 assert.equal(box.calls.length,1)
 assert.equal(box.calls[0].project,'Weekend-Notes')
 const first=packet(box.calls[0])
 assert.equal(first.action,'create')
 assert.equal(first.projectId,created.id)
 assert.equal(first.name,'Weekend-Notes')
 assert.match(first.jobId,/^[a-f0-9]{32}$/)
 assert.equal(first.text,'Write the first note')
 let saved=JSON.parse(fs.readFileSync(file,'utf8'))
 assert.equal(saved.length,1)
 assert.equal(saved[0].id,created.id)
 assert.equal(saved[0].name,'Weekend-Notes')
 assert.equal(saved[0].jobs.length,1)
 assert.equal(saved[0].jobs[0].id,first.jobId)
 assert.equal(saved[0].jobs[0].action,'create')
 assert.equal(saved[0].jobs[0].text,'Write the first note')
 assert.equal(saved[0].jobs[0].state,'queued')
 assert.match(saved[0].jobs[0].ticket,/^[a-f0-9]{32}$/)

 const spaced='  Second task: keep $(echo unsafe) 🌈 & <tags>  '
 const added=await ws.add({id:created.id,text:spaced})
 assert.deepEqual(added,{id:created.id,state:'queued'})
 assert.equal(box.calls.length,2)
 assert.equal(box.calls[1].project,'Weekend-Notes')
 const second=packet(box.calls[1])
 assert.equal(second.action,'task')
 assert.equal(second.projectId,created.id)
 assert.equal(second.name,'Weekend-Notes')
 assert.notEqual(second.jobId,first.jobId)
 assert.equal(second.text,spaced.trim())
 saved=JSON.parse(fs.readFileSync(file,'utf8'))
 assert.deepEqual(saved[0].jobs.map(j=>j.id),[second.jobId,first.jobId])

 // Reject bad names, duplicate projects, bad text and unknown ids without saving.
 const before=fs.readFileSync(file,'utf8')
 for(const name of ['weekend-notes','WEEKEND-NOTES'])await assert.rejects(()=>ws.add({name,text:'x'}),/already exists/)
 for(const name of ['1weekend','weekend notes','a'.repeat(49),'CON','nul','COM1',''])await assert.rejects(()=>ws.add({name,text:'x'}),/Start with a letter/)
 await assert.rejects(()=>ws.add({name:42,text:'x'}),/Start with a letter/)
 await assert.rejects(()=>ws.add({text:'x'}),/Start with a letter/)
 for(const text of ['','   \n\t '])await assert.rejects(()=>ws.add({id:created.id,text}),/short brief/)
 await assert.rejects(()=>ws.add({id:created.id,text:'x'.repeat(3001)}),/short brief/)
 await assert.rejects(()=>ws.add({id:created.id,text:'é'.repeat(1501)}),/short brief/)
 await assert.rejects(()=>ws.add({id:created.id,text:123}),/short brief/)
 await assert.rejects(()=>ws.add({id:'f'.repeat(32),text:'x'}),/Unknown project/)
 assert.equal(fs.readFileSync(file,'utf8'),before)

 // 3000-byte boundary is accepted.
 const exact=path.join(tmp,'exact.json')
 const exactBox=fake()
 const exactWs=workspace(exact,exactBox.send)
 const long='a'.repeat(3000)
 assert.equal((await exactWs.add({name:'Limit_1',text:long})).state,'queued')
 assert.equal(packet(exactBox.calls[0]).text,long)
 await assert.rejects(()=>exactWs.add({id:JSON.parse(fs.readFileSync(exact,'utf8'))[0].id,text:long+'b'}),/short brief/)

 // One save at a time.
 const gate=path.join(tmp,'gate.json')
 let open
 const gateSend=(action,card)=>new Promise(resolve=>{open=()=>resolve({brief:{id:'ticket0',project:card.project,task:card.task}})})
 const gateWs=workspace(gate,gateSend)
 const pending=gateWs.add({name:'Gate',text:'Hold'})
 await assert.rejects(()=>gateWs.add({name:'Gate2',text:'x'}),/being saved/)
 open()
 assert.equal((await pending).state,'queued')

 // Delivery receipts update jobs and persist across reloads.
 const viewFile=path.join(tmp,'view.json')
 const vb=fake()
 const vw=workspace(viewFile,vb.send)
 const project=await vw.add({name:'Alpha',text:'First'})
 const firstPacket=packet(vb.calls[0])
 await vw.add({id:project.id,text:'Second'})
 const secondPacket=packet(vb.calls[1])
 const jobs=()=>JSON.parse(fs.readFileSync(viewFile,'utf8'))[0].jobs
 const ticketOf=id=>jobs().find(j=>j.id===id).ticket
 const ticket1=ticketOf(firstPacket.jobId),ticket2=ticketOf(secondPacket.jobId)
 assert.ok(vw.view([])[0].jobs.every(j=>j.state==='queued'))
 const done={id:ticket1,device:'legion',kind:'DONE',at:'2026-01-01T00:00:00.000Z',text:firstPacket.jobId+' create Alpha '+'a'.repeat(40)}
 let list=vw.view([done])
 let j1=list[0].jobs.find(j=>j.id===firstPacket.jobId)
 let j2=list[0].jobs.find(j=>j.id===secondPacket.jobId)
 assert.equal(j1.state,'delivered')
 assert.equal(j1.sha,'a'.repeat(40))
 assert.equal(j1.received,'2026-01-01T00:00:00.000Z')
 assert.equal(j2.state,'queued')
 const badReports=[
  {id:ticket2,device:'alienware',kind:'DONE',at:'2026-01-01T00:01:00.000Z',text:secondPacket.jobId+' task Alpha '+'b'.repeat(40)},
  {id:ticket2,device:'legion',kind:'DONE',at:'2026-01-01T00:02:00.000Z',text:secondPacket.jobId+' task Other '+'b'.repeat(40)},
  {id:ticket2,device:'legion',kind:'DONE',at:'2026-01-01T00:03:00.000Z',text:secondPacket.jobId+' task Alpha short'},
  {id:ticket2,device:'legion',kind:'DONE',at:'2026-01-01T00:04:00.000Z',text:secondPacket.jobId+' create Alpha '+'b'.repeat(40)},
  {id:ticket1,device:'legion',kind:'DONE',at:'2026-01-01T00:04:00.000Z',text:firstPacket.jobId+' task Alpha '+'c'.repeat(40)}
 ]
 for(const bad of badReports)assert.equal(vw.view([done,bad])[0].jobs.find(j=>j.id===secondPacket.jobId).state,'queued')
 const blocked={id:ticket2,device:'legion',kind:'BLOCKED',at:'2026-01-01T00:05:00.000Z',text:secondPacket.jobId+' Folder exists or does not belong to this project'}
 list=vw.view([done,blocked])
 j1=list[0].jobs.find(j=>j.id===firstPacket.jobId)
 j2=list[0].jobs.find(j=>j.id===secondPacket.jobId)
 assert.equal(j1.state,'delivered')
 assert.equal(j2.state,'blocked')
 assert.equal(j2.issue,'Folder exists or does not belong to this project')
 assert.equal(JSON.parse(fs.readFileSync(viewFile,'utf8'))[0].jobs.find(j=>j.id===secondPacket.jobId).state,'blocked')
 const late={id:ticket1,device:'legion',kind:'BLOCKED',at:'2026-01-01T00:06:00.000Z',text:firstPacket.jobId+' late block'}
 assert.equal(vw.view([done,blocked,late])[0].jobs.find(j=>j.id===firstPacket.jobId).state,'delivered')
 const reloaded=workspace(viewFile,vb.send)
 const again=reloaded.view([done,blocked,late])
 assert.equal(again[0].id,project.id)
 assert.equal(again[0].jobs.find(j=>j.id===secondPacket.jobId).issue,'Folder exists or does not belong to this project')
 assert.equal(vb.calls.length,2)

 // Starter brief embeds the checksum and script text.
 const starter=setup()
 assert.equal(starter.project,profile)
 const code=fs.readFileSync(path.join(root,'app/pair/projects.sh'),'utf8').replaceAll('\r\n','\n').trim()+'\n'
 assert.ok(starter.task.includes('echo "'+hash(code)+'  $d/projects.sh" | sha256sum -c -'),'checksum line')
 assert.ok(starter.task.includes('nohup bash projects.sh'))
 assert.ok(starter.task.endsWith(code),'script text')

 // Inbox actions.
 const actionFile=path.join(tmp,'action.json')
 const ab=fake()
 const a1=await inboxAction({action:'project',name:'Action',text:'First'},actionFile,ab.send)
 assert.deepEqual(a1,{id:a1.id,state:'queued'})
 assert.equal(packet(ab.calls[0]).action,'create')
 assert.equal(packet(ab.calls[0]).name,'Action')
 const a2=await inboxAction({action:'task',id:a1.id,text:'Second'},actionFile,ab.send)
 assert.deepEqual(a2,{id:a1.id,state:'queued'})
 assert.equal(packet(ab.calls[1]).action,'task')
 assert.equal(packet(ab.calls[1]).projectId,a1.id)
 const shared=workspace(actionFile,ab.send)
 const a3=await inboxAction({action:'task',id:a1.id,text:'Third'},shared)
 assert.deepEqual(a3,{id:a1.id,state:'queued'})
 assert.equal(shared.view([])[0].jobs.length,3)
 assert.equal(packet(ab.calls[2]).text,'Third')
 assert.deepEqual(await inboxAction({action:'setup'},actionFile,ab.send),{state:'queued'})
 assert.equal(ab.calls.length,4)
 assert.equal(ab.calls[3].project,profile)
 assert.ok(ab.calls[3].task.startsWith('Start the independent Deebuff project inbox on Legion'))
 await assert.rejects(()=>inboxAction({action:'nope'},actionFile,ab.send),/Unknown inbox action/)
 await assert.rejects(()=>inboxAction({},actionFile,ab.send),/Unknown inbox action/)
 await assert.rejects(()=>inboxAction(null,actionFile,ab.send),/Unknown inbox action/)
 assert.equal(ab.calls.length,4)
}finally{
 fs.rmSync(tmp,{recursive:true,force:true})
}
console.log('PASS project inbox packets, validation, receipts, persistence, setup and actions')
