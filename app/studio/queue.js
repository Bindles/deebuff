// Plain text survives the existing Linux note protocol and manual handoff.
export function unpack(text){
 const match=/^\[Account ([ABC])\]\n/.exec(text)
 return {account:match?.[1]||'',body:text.slice(match?.[0].length||0)}
}
export function prepare(tasks,account,text){
 const body=text.trim()
 if(!body||unpack(body).account)throw Error('Enter a task without an account header.')
 if(account&&!['A','B','C'].includes(account))throw Error('Unknown account label.')
 const normalize=s=>s.trim().replace(/\s+/g,' ').toLowerCase()
 if(tasks.some(t=>t.state!=='done'&&normalize(unpack(t.text).body)===normalize(body)))
  throw Error('This project already has that task open. Check the shared queue.')
 const note=account?'[Account '+account+']\n'+body:body
 if(note.length>3000)throw Error('Shorten the task to fit its account label.')
 return note
}
