// Bounded, process-local rooms. The directory never receives private room metadata.
import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {visitor,share} from './visitor.mjs'
const derive=promisify(scrypt)
const limit=3
export function sessions(mode,geo,create){
 const rooms=new Map()
 const starts=[]
 // One visitor cannot take every room, or every place in the queue.
 const owned=share(limit-1),waiting=share(4)
 let pending=0,tail=Promise.resolve()
 const route='/v1/play/'+mode+'?session='
 function allows(url){
  return pending<8&&(url===route+'new'||rooms.has(url))
 }
 function hash(password,salt,ws){
  // Serialize memory-heavy verification within the bounded admission queue.
  const task=tail.then(()=>{
   if(ws.readyState!==1)throw Error('Disconnected')
   return derive(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024})
  })
  tail=task.then(()=>{},()=>{})
  return task
 }
 function accept(ws,req,host,wifi){
  if(!allows(req.url))return ws.close(4003)
  const who=visitor(req),leave=waiting.take(who)
  if(!leave)return ws.close(4005)
  pending++
  const deadline=setTimeout(()=>ws.terminate(),6000)
  const release=()=>{clearTimeout(deadline);leave();pending--}
  ws.on('error',()=>ws.terminate())
  ws.once('close',release)
  ws.once('message',async raw=>{
   try{
    const data=JSON.parse(raw.toString())
    const password=data.password??''
    if(data.geo!==geo||typeof password!=='string'||password.length>64)return ws.close(4003)
    let entry=rooms.get(req.url)
    if(req.url===route+'new'){
     const name=data.roomName
     if(typeof name!=='string'||!name.trim()||name.length>32||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(name)||
        password&&password.trim().length<8)return ws.close(4003)
     if(rooms.size>=limit||!owned.has(who))return ws.close(4004)
     const now=performance.now()
     while(starts.length&&starts[0]<now-60000)starts.shift()
     if(starts.length>=12)return ws.close(4005)
     starts.push(now)
     const salt=randomBytes(16)
     const verifier=password?await hash(password,salt,ws):null
     if(ws.readyState!==1)return
     const done=rooms.size<limit&&owned.take(who)
     if(!done)return ws.close(4004)
     const id=mode+'-'+randomBytes(16).toString('hex')
     const key=route+id
     entry={salt,verifier}
     rooms.set(key,entry)
     try{
      entry.sim=await create({id,name:name.trim(),private:!!verifier},()=>{rooms.delete(key);done()})
     }catch(error){rooms.delete(key);done();throw error}
     if(ws.readyState!==1){rooms.delete(key);done();entry.sim.dispose();return}
    }else{
     if(!entry?.sim)return ws.close(4003)
     // Someone returning to a seat they still hold has shown the password already.
     if(entry.verifier&&!entry.sim.holds?.(data.resume)){
      if(!password||!timingSafeEqual(entry.verifier,await hash(password,entry.salt,ws)))return ws.close(4003)
      if(rooms.get(req.url)!==entry||ws.readyState!==1)return ws.close(4003)
     }
    }
    ws.off('close',release)
    release()
    entry.sim.accept(ws,req,host,wifi)
    if(ws.readyState===1)ws.emit('message',JSON.stringify({geo,resume:data.resume}))
   }catch{ws.close(4005)}
  })
 }
 return {allows,accept}
}
