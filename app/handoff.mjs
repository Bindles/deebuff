import path from 'node:path'
export function handoff(id,j,root){
const name='deebuff_'+id
const command=process.execPath,args=[path.join(root,'bridge.mjs'),id,path.basename(j.dir)]
return {'Open this project in Freebuff Desktop':j.dir,'Server name':name,'Command':command,'Argument 1':args[0],'Argument 2':args[1],'Argument 3':args[2],'Start the session with this prompt':`First confirm your current working directory is exactly ${j.dir}. If it differs, stop and report both paths. Require ${name} and call deebuff_brief via MCP. If unavailable, stop and report missing tools. Never substitute coordinator commands. Confirm DB-${id} is active and that this project is its exact checkout. If either check fails, stop. Read AGENTS.md. Work only inside ${j.scope}/. Before editing use deebuff_report to send "MCP connected, correct checkout". Complete just this card, test it, make one scoped local commit and call deebuff_submit with evidence and unverified items. If blocked, call deebuff_block and stop. Never merge or push.`}
}
