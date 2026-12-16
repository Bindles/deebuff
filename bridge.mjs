import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {z} from 'zod'

const [id,assignment]=process.argv.slice(2)
if(!/^\d{2}$/.test(id)||!/^\d{2}-[0-9a-f]{8}$/.test(assignment)||!assignment.startsWith(id+'-'))
  throw Error('Use the arguments generated in the assigned checkout.')
const script=fileURLToPath(new URL('./dispatch.mjs',import.meta.url))
const server=new McpServer({name:'deebuff-'+id,version:'0.1.0'})
function run(action,message){
  const result=spawnSync(process.execPath,[script,action,...(action==='board'?[]:[id]),...(message?[message]:[])],{
    env:{...process.env,DEEBUFF_ASSIGNMENT:action==='board'?'':assignment},
    encoding:'utf8',windowsHide:true,timeout:20000
  })
  if(result.status!==0)throw Error(result.stderr?.trim()||'Coordinator unavailable. Check status before retrying.')
  return result.stdout.trim()
}
for(const [action,description] of Object.entries({
  brief:'Read this assignment and the latest coordinator reply. Only work if active and in the exact assigned directory.',
  report:'Record a short progress update or question. Do not include secrets.',
  block:'Pause this active assignment with a blocker for the coordinator.',
  submit:'Submit one clean scoped commit for independent review. Include test evidence. This never merges changes.'
})){
  const read=action==='brief'
  server.registerTool('deebuff_'+action,{
    description:'DB-'+id+' · '+description,
    inputSchema:read?{}:{message:z.string().trim().min(1).max(1200).refine(s=>!s.includes('\0'))},
    annotations:{readOnlyHint:read,destructiveHint:false,openWorldHint:false}
  },async(args)=>{
    const result=run(action,read?undefined:args.message)
    let text=result||'Recorded '+action
    if(!read)try{run('board')}catch{text+=' (snapshot refresh pending)'}
    return {content:[{type:'text',text}]}
  })
}
await server.connect(new StdioServerTransport())
