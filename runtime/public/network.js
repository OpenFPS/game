import {open} from './packing.js'
import {receiver} from './delta.js'
// The server keeps a seat this long after its connection breaks. See server.mjs.
const patience=20000,retries=[250,750,1500,3000]
export function connect(geo,receive,notice,endpoint,admission){
 let address=endpoint||'ws://'+location.host
 const send=(c,o)=>c.send(JSON.stringify(o))
 let ws,pc,control,motion,timer,join,joined=false,transport='',ping
 const updates=receiver()
 let told=0
 let lastPong=0,jitter=0,missed=0
 let deadline,over=false
 // Live rooms: whether the server offers a data channel, and the one in use.
 let fast=false,swift=null,attempts=0,again
 // Set once seated. It claims the same seat again after a break.
 let seat=null,lostAt=0,tries=0,redial
 function watch(message,ms=5000){
  clearTimeout(deadline)
  deadline=setTimeout(()=>seat?drop():finish(message),ms)
 }
 // Close quietly. The code tells the server whether to keep the seat.
 function hush(code){
  clearTimeout(deadline);clearTimeout(timer);clearTimeout(redial);clearTimeout(again)
  clearInterval(swift?.watch);swift=null
  updates.clear()
  const oldSocket=ws,oldPeer=pc
  ws=pc=null
  if(oldSocket&&oldSocket.readyState<2)code?oldSocket.close(code):oldSocket.close()
  oldPeer?.close()
 }
 function finish(message){
  if(over)return
  over=true
  clearInterval(pulse);hush();notice(message,true)
 }
 function drop(){
  if(over)return
  hush(4100)
  joined=false;transport='';missed=0
  lostAt||=performance.now()
  if(performance.now()-lostAt>patience)return finish('Disconnected. Refresh to rejoin.')
  redial=setTimeout(dial,retries[Math.min(tries++,retries.length-1)])
 }
 const direct=()=>{
  watch('No response from the WebSocket server.')
  clearTimeout(timer)
  const old=pc;pc=null;old?.close()
  if(ws?.readyState===1)send(ws,{direct:true})
 }
 function ready(kind){
  clearTimeout(timer);transport=kind
  watch('Team selection timed out. Retry the connection.')
  if(!seat)notice('Joining via '+kind+'…')
  send(control,seat?{resume:seat,pack:true,delta:true}:{...join,pack:true,delta:true})
 }
 // Packed snapshots take a moment to open. Keep them in order.
 let queue=Promise.resolve()
 function take({data},from){
  if(typeof data==='string')return handle(JSON.parse(data),from)
  queue=queue.then(async()=>{
   const text=await open(data)
   if(from===ws||from===pc)handle(JSON.parse(text),from)
  }).catch(()=>{})
 }
 function handle(obj,from=ws){
  if(obj.n){
   obj=updates.read(obj)
   if(!obj)return
   // Commands confirm it along the way. Without any, say so.
   if(performance.now()-told>100)confirm({})
  }
  if(obj.lobby&&!join||obj.players||obj.busy)clearTimeout(deadline)
  if(obj.pong){
   lastPong=performance.now();missed=0
   if(from===pc&&swift)swift.missed=0
   else if(swift?.open)return
   const sample=Math.round(lastPong-obj.pong)
   if(ping!=null)jitter=.7*jitter+.3*Math.abs(sample-ping)
   ping=sample
   return
  }
  if(obj.lobby){
   fast=obj.fast===true
   // A room made just now goes by its own address from here on.
   if(obj.session?.id&&endpoint){
    const url=new URL(address)
    url.searchParams.set('session',obj.session.id)
    address=url.href
   }
   if(seat){if(!transport)direct();return}
  }
  if(obj.team!=null){
   watch('No match data received. Retry with WebSocket.')
   joined=true;missed=0;lastPong=performance.now();seat=obj.resume??null
  }
  if(obj.team!=null&&fast&&endpoint&&join.mode!=='ws')hasten()
  if(obj.players)lostAt=tries=0
  receive(obj)
 }
 function confirm(i){
  if(![1,'open'].includes(motion?.readyState)||motion.bufferedAmount>=8192)return
  if(updates.newest){i={...i,got:updates.newest};told=performance.now()}
  send(motion,i)
 }
 async function rtc(){
  const peer=pc=new RTCPeerConnection({iceServers:[]})
  control=peer.createDataChannel('control')
  motion=peer.createDataChannel('motion',{ordered:false,maxRetransmits:0})
  for(const channel of [control,motion]){
   channel.binaryType='arraybuffer'
   channel.onopen=()=>{if(pc===peer&&control.readyState==='open'&&motion.readyState==='open'&&!transport)ready('WebRTC')}
   channel.onmessage=e=>{if(pc===peer)take(e,peer)}
   channel.onclose=()=>{if(pc===peer&&transport)seat?drop():finish('Disconnected. Refresh to rejoin.')}
  }
  await peer.setLocalDescription(await peer.createOffer())
  for(let i=0;i<40&&peer===pc&&peer.iceGatheringState!=='complete';i++)await new Promise(r=>setTimeout(r,40))
  if(peer===pc&&ws?.readyState===1)send(ws,{offer:peer.localDescription})
 }
 // Seated on the WebSocket, which stalls when a packet is lost. Try for a data channel meanwhile,
 // for commands and snapshots only, and come back here if it falls silent either way.
 async function hasten(){
  if(swift||typeof RTCPeerConnection!=='function')return
  const mine=swift={open:false,missed:0},current=()=>swift===mine
  const slow=()=>{
   if(!current())return
   clearInterval(mine.watch);swift=null
   const old=pc;pc=null;motion=ws;transport='WebSocket'
   old?.close()
   if(ws?.readyState!==1)return
   send(ws,{slow:true})
   // Often one lost packet. After that, less and less eager.
   if(++attempts<4)again=setTimeout(hasten,[2000,10000,30000][attempts-1])
  }
  try{
   const peer=pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]})
   const channel=peer.createDataChannel('motion',{ordered:false,maxRetransmits:0})
   channel.binaryType='arraybuffer'
   channel.onmessage=e=>{if(current())take(e,peer)}
   channel.onclose=slow
   channel.onopen=()=>{
    if(!current())return
    mine.open=true;motion=channel;transport='WebRTC';ping=undefined;jitter=0
    mine.watch=setInterval(()=>{
     if(++mine.missed>5||channel.readyState!=='open')return slow()
     channel.send(JSON.stringify({ping:performance.now()}))
    },250)
   }
   mine.slow=slow;setTimeout(()=>{if(!mine.open)slow()},8000)
   const addressed=new Promise(resolve=>{
    const check=()=>{if(peer.iceGatheringState==='complete'||/ typ srflx/.test(peer.localDescription?.sdp))resolve()}
    peer.addEventListener('icecandidate',check)
    peer.addEventListener('icegatheringstatechange',check)
    mine.check=check;setTimeout(resolve,2000)
   })
   await peer.setLocalDescription(await peer.createOffer())
   mine.check()
   await addressed
   if(current()&&ws?.readyState===1)send(ws,{offer:{type:'offer',sdp:peer.localDescription.sdp}})
  }catch{slow()}
 }
 function failed(){
  if(transport||over)return
  if(join.mode==='auto'){notice('Trying WebSocket…');direct()}
  else finish('WebRTC unavailable. Retry with WebSocket.')
 }
 function dial(){
  if(over)return
  watch('No lobby response. Check that the match server is running.')
  const socket=ws=new WebSocket(address)
  socket.binaryType='arraybuffer'
  socket.onopen=()=>{
   if(socket!==ws)return
   send(ws,{code:endpoint?'':location.hash.slice(1),geo,...seat?{resume:seat}:admission})
   admission=undefined
  }
  socket.onmessage=e=>{
   if(socket!==ws)return
   if(typeof e.data!=='string')return take(e,socket)
   const obj=JSON.parse(e.data)
   if(obj.failed)return failed()
   if(obj.refused)return swift?.slow()
   if(obj.answer){pc?.setRemoteDescription(obj.answer).catch(()=>swift?0:failed());return}
   if(obj.direct){control=motion=ws;ready('WebSocket');return}
   handle(obj)
  }
  socket.onclose=e=>{
   if(socket!==ws)return
   if(seat&&[1006,1012,4100].includes(e.code))return drop()
   finish(e.code===4003?'Incorrect password or expired invite. Retry or ask your host.':
    e.code===4004?'Room limit reached. Join an open game or try later.':
    e.code===4005?'Room service busy. Retry in a moment.':e.code===4002?'Lobby timed out. Reload to reconnect.':
    e.code===4007?'The match stopped after an error on the host. Refresh to start again.':
    e.code===4008?'You were away, so your seat went to somebody else. Refresh to play.':
    e.code===4006?'Your seat is gone. Refresh to join again.':
    e.code===4001?'Map or invite mismatch. Refresh or check the host’s link.':'Disconnected. Refresh to rejoin.')
  }
 }
 const pulse=setInterval(()=>{
  if(!joined||ws?.readyState!==1||![1,'open'].includes(control.readyState))return
  // Count unanswered pings, not time: browsers slow this clock down in hidden tabs.
  if(seat&&missed>=5)return drop()
  missed++
  send(control,{ping:performance.now()})
 },1500)
 addEventListener('pagehide',()=>finish('Disconnected. Refresh to rejoin.'),{once:true})
 dial()
 return {
  customize(change){if(ws?.readyState===1)send(ws,{customize:change})},
  join(data){
   join=data
   if(over||ws?.readyState!==1)return
   if(transport)return ready(transport)
   if(endpoint||join.mode==='ws')return direct()
   notice('Connecting WebRTC…')
   timer=setTimeout(failed,6500)
   rtc().catch(failed)
  },
  command(i){if(joined&&[1,"open"].includes(control.readyState))send(control,i)},
  input(i){if(joined)confirm(i)},
  quality(){
   if(lostAt||joined&&performance.now()-lastPong>4500)return 'stalled'
   if(ping>=180||jitter>=65)return 'poor'
   if(ping>=90||jitter>=30)return 'fair'
   return 'good'
  },
  info(){
   if(lostAt)return 'Reconnecting…'
   if(this.quality()==='stalled')return 'No ping reply'
   return transport+(ping!=null?' · '+ping+' ms':'')+(jitter>=30?' · Unstable':'')
  }
 }
}
