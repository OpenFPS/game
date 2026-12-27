// WebRTC for the server. The library runs in rtc-process.mjs. If that stops, its connections end,
// the players go on over the WebSocket, and the next one who asks starts it again.
import {fork} from 'node:child_process'
import {fileURLToPath} from 'node:url'
let helper=null,count=0
function start(){
 if(helper)return helper
 const child=fork(fileURLToPath(new URL('rtc-process.mjs',import.meta.url)),[],{serialization:'advanced',execArgv:[],env:{}})
 const mine=helper={child,peers:new Map()}
 mine.post=message=>{if(child.connected)child.send(message,()=>{})}
 mine.ready=new Promise((resolve,reject)=>{
  mine.stop=why=>{
   if(helper===mine)helper=null
   reject(Error(why))
   const {peers}=mine;mine.peers=new Map()
   for(const peer of peers.values())peer.end(why)
  }
  child.on('message',message=>message.ready?resolve():mine.peers.get(message.id)?.take(message))
 })
 mine.ready.catch(()=>{})
 child.once('error',error=>mine.stop(error.message))
 child.once('exit',(code,signal)=>{
  if(code||signal)console.error('WebRTC stopped ('+(signal||code)+'). Players go on over the WebSocket')
  mine.stop('WebRTC stopped')
 })
 // It does not keep a finished server running.
 child.unref();child.channel.unref()
 return mine
}
// Resolves if this computer can do WebRTC.
export const ready=()=>start().ready
// Answers a browser's offer. Its channels, only those with these labels, arrive at onchannel.
export function connect({ice,offer,labels,relayed=false,patience}){
 const {peers,post,child}=start(),id=++count,channels=new Map()
 let answered,refused
 const peer={
  onchannel(){},onend(){},
  answer:new Promise((resolve,reject)=>{answered=resolve;refused=reject}),
  close(){if(peers.delete(id))post({id,close:true});clearTimeout(late);refused(Error('Closed'));shut()},
  end(why){peers.delete(id);clearTimeout(late);refused(Error(why));shut();peer.onend()},
  take(message){
   const {label}=message
   if(message.answer!=null){clearTimeout(late);return answered(message.answer)}
   if(message.failed!=null){clearTimeout(late);return refused(Error(message.failed))}
   if(message.ended)return peer.onend()
   if(message.opened)return add(label)
   const c=channels.get(label)
   if(!c)return
   if(message.closed){channels.delete(label);c.readyState='closed';c.onclose()}
   else if(c.readyState==='open')c.onmessage({data:message.data})
  }
 }
 // Without a word in all this time, the library hangs.
 const late=setTimeout(()=>child.kill('SIGKILL'),patience+7000).unref()
 peer.answer.catch(()=>{})
 function add(label){
  const c={label,readyState:'open',onmessage(){},onclose(){},
   send(data){if(c.readyState==='open')post({id,label,data})},
   // Left out if the connection cannot keep up: a newer one follows.
   update(data){if(c.readyState==='open')post({id,label,data,spare:true})},
   close(){if(c.readyState==='open'){c.readyState='closing';post({id,label,close:true})}}}
  channels.set(label,c)
  peer.onchannel(c)
 }
 function shut(){for(const c of channels.values())c.readyState='closed'}
 peers.set(id,peer)
 post({id,ice,offer,labels,relayed,patience})
 return peer
}
