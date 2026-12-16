const follow=process.argv.includes('--follow')
let last
async function show(){
 try{
  const r=await fetch('http://127.0.0.1:47830/status',{signal:AbortSignal.timeout(3500),redirect:'error'})
  if(!r.ok)throw Error()
  const text=await r.text()
  if(text!==last)console.log(text)
  last=text
 }catch{
  if(last!==null)console.error('Deebuff coordinator unreachable on this PC.')
  last=null
  if(!follow)process.exitCode=1
 }
}
await show()
if(follow)setInterval(show,5000)
