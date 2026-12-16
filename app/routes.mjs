import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
const board='127.0.0.1:47831'
export function trusted(req,root){
 const local='127.0.0.1:47830'
 const host=req.headers.host
 if(host!==local){
  if(!/^[a-z0-9-]+\.[a-z0-9]+\.devtunnels\.ms$/.test(host||''))return false
  try{
   const allowed=JSON.parse(fs.readFileSync(path.join(root,'.git/deebuff/remote.json')))
   if(allowed.host!==host)return false
  }catch{return false}
 }
 const origin=(host===local?'http://':'https://')+host
 return req.headers.origin===origin||(!req.headers.origin&&req.method==='GET')
}
export function boardRoute(req,res){
 const route=req.url
 if(!/^\/(board|action|events|preview|ui\.js|legion|devices\/(legion|alienware)|diff\/\d{2})$/.test(route))return false
 if(!['POST','GET'].includes(req.method)||req.method==='POST'&&req.headers['content-type']!=='application/json'){
  res.writeHead(403);res.end();return true
 }
 const headers={host:board,origin:'http://'+board}
 if(req.method==='POST')headers['content-type']='application/json'
 const proxy=http.request({host:'127.0.0.1',port:47831,path:route==='/board'?'/':route,method:req.method,headers},up=>{
  res.writeHead(up.statusCode,up.headers)
  up.on('error',()=>res.destroy())
  up.pipe(res)
 })
 res.on('close',()=>proxy.destroy())
 proxy.on('error',()=>{if(!res.headersSent)res.writeHead(503);res.end()})
 req.pipe(proxy)
 return true
}
