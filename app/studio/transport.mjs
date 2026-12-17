import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import ssh2 from 'ssh2'

const address='10.0.0.157'
let active,idle
function trustedHost(){
 const lines=execFileSync('ssh-keygen',['-F',address],{encoding:'utf8',windowsHide:true,timeout:2500})
 const keys=lines.split(/\r?\n/).filter(l=>l&&!l.startsWith('#')&&!l.startsWith('@')).map(l=>l.split(/\s+/)[2]).filter(Boolean)
 if(!keys.length)throw Error('Verify Alienware in OpenSSH first.')
 return raw=>keys.includes(raw.toString('base64'))
}
function disconnect(client){
 if(active===client)active=null
 client.destroy()
}
async function connect(username,key){
 if(active)return active
 const client=new ssh2.Client()
 const hostVerifier=trustedHost()
 const privateKey=fs.readFileSync(key)
 return new Promise((resolve,reject)=>{
  const fail=e=>{
   if(active===client)active=null
   const auth=e?.level==='client-authentication'
   reject(Error(auth?'Waiting for one-time key pairing on Alienware.':'Unable to connect to Alienware. Refresh to reconnect.'))
  }
  client.on('error',fail).on('close',fail)
  client.once('ready',()=>{active=client;resolve(client)})
  client.connect({host:address,username,privateKey,hostVerifier,readyTimeout:8000,keepaliveInterval:30000,keepaliveCountMax:2})
 })
}
// Calls are serialized by the local studio. Never replay a write after a dropped connection.
export async function exchange(username,key,q){
 clearTimeout(idle)
 const client=await connect(username,key)
 idle=setTimeout(()=>disconnect(client),120000).unref()
 return new Promise((resolve,reject)=>{
  let out='',finished=false
  const timer=setTimeout(failed,15000)
  function finish(){
   finished=true
   clearTimeout(timer)
   client.off('close',failed)
   client.off('error',failed)
  }
  function failed(){
   if(finished)return
   finish()
   disconnect(client)
   reject(Error('Connection lost. Refresh and check the project before resending.'))
  }
  client.once('close',failed).once('error',failed)
  client.exec('deebuff-projects',(err,ch)=>{
   if(err||finished)return failed()
   ch.setEncoding('utf8')
   ch.on('data',part=>{out+=part;if(out.length>4000000)failed()})
   ch.on('error',failed)
   ch.on('close',code=>{
    if(finished)return
    if(code!==0)return failed()
    finish()
    resolve(out)
   })
   ch.end(JSON.stringify(q))
  })
 })
}
