import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'handoff test '))
const exec=(cwd,cmd,...args)=>execFileSync(cmd,args,{cwd,windowsHide:true,encoding:'utf8'}).trim()
const run=(...args)=>exec(root,process.execPath,'dispatch.mjs',...args)
const git=(cwd,...args)=>exec(cwd,'git',...args)
const identity=dir=>{git(dir,'config','user.name','Test');git(dir,'config','user.email','test@example.invalid')}
for(const file of ['bridge.mjs','dispatch.mjs','cards.json','.gitignore','roadmap.html'])
  fs.copyFileSync(new URL(file,import.meta.url),path.join(root,file))
fs.symlinkSync(path.resolve('node_modules'),path.join(root,'node_modules'),'junction')
git(root,'init','-b','main');identity(root);git(root,'add','.');git(root,'commit','-qm','base')
const dir=run('claim','01','freebuff-test')
const conf=JSON.parse(fs.readFileSync(path.join(dir,'.agents/mcp.json'))).mcpServers.deebuff_01
const client=new Client({name:'test-worker',version:'1'})
await client.connect(new StdioClientTransport({...conf,cwd:dir}))
const call=(suffix,message)=>client.callTool({name:'deebuff_'+suffix,arguments:message?{message}:{}})
try{
  const tools=(await client.listTools()).tools.map(t=>t.name).sort()
  assert.deepEqual(tools,['deebuff_block','deebuff_brief','deebuff_report','deebuff_submit'])
  assert.match((await call('brief')).content[0].text,/DB-01 active/)
  assert.ok((await call('submit','missing commit')).isError)
  await call('report','Need decision');assert.match(run('brief','01'),/Need decision/)
  assert.equal(JSON.parse(fs.readFileSync(path.join(root,'.git/deebuff/queue.json'))).jobs['01'].channel,'MCP bridge')
  run('reply','01','Use synthetic data')
  assert.match((await call('brief')).content[0].text,/Use synthetic data/)
  await call('block','Test wait');assert.match(run('list'),/01 blocked/)
  run('revise','01','Continue')
  identity(dir);fs.mkdirSync(path.join(dir,'fixtures/artex'),{recursive:true})
  fs.writeFileSync(path.join(dir,'fixtures/artex/test.txt'),'Synthetic')
  git(dir,'add','.');git(dir,'commit','-qm','test')
  assert.ok(!(await call('submit','Synthetic test')).isError)
  assert.match(run('list'),/01 review/)
  assert.ok((await call('block','late')).isError)
  run('release','01','retire test');run('claim','01','freebuff-new')
  assert.ok((await call('report','stale worker')).isError)
  console.log('PASS MCP discovery, round trip, block, resume, review, stale assignment')
}finally{await client.close()}
