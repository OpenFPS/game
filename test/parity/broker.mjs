// Passes messages between friends like peers.mjs in the server browser repository, whose own tests
// run this same match through the real one.
import {WebSocketServer} from 'ws'
import {once} from 'node:events'
export async function broker(){
 const hub=new WebSocketServer({port:0,host:'127.0.0.1'}),guests=new Map();let owner
 await once(hub,'listening')
 const say=(s,m)=>s.send(JSON.stringify(m))
 hub.on('connection',s=>{
  let id
  s.on('message',raw=>{
   const m=JSON.parse(raw)
   if(id==null){
    if(m.key==='new'){id=0;owner=s;return say(s,{created:'a'.repeat(48)})}
    id=guests.size+1;guests.set(id,s);say(s,{accepted:true});return say(owner,{joined:id})
   }
   const to=id?owner:guests.get(m.to)
   if(m.signal)say(to,{from:id,signal:m.signal})
   else if(m.relay)say(to,{from:id,relay:true})
   else if(m.data)say(to,{from:id,data:m.data,frame:m.frame===true})
  })
 })
 return {url:'ws://127.0.0.1:'+hub.address().port,close(){for(const s of hub.clients)s.terminate();hub.close()}}
}
