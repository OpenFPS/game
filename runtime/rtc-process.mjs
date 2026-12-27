// Holds the server's WebRTC connections, in a process of its own. webrtc.mjs starts it.
// The native library can crash when a channel closes while something is sent on it: its thread lets
// go of the channel without telling ours. Here that costs a moment on the WebSocket, not the match.
import wrtc from '@roamhq/wrtc'
const peers=new Map()
const post=message=>{if(process.connected)process.send(message)}
process.once('disconnect',()=>process.exit())
async function open({id,ice,offer,labels,relayed,patience}){
 const pc=new wrtc.RTCPeerConnection(ice),channels=new Map(),found=[]
 peers.set(id,{pc,channels})
 pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState))post({id,ended:true})}
 pc.ondatachannel=({channel:c})=>{
  const {label}=c
  if(!labels.includes(label)||channels.has(label))return c.close()
  channels.set(label,c)
  // No command is binary or this long. The server ends connections that send such.
  c.onmessage=({data})=>post({id,label,data:typeof data==='string'&&data.length<=1024?data:null})
  c.onclose=()=>post({id,label,closed:true})
  post({id,label,opened:true})
 }
 // Reading the description while the connection still finds addresses can crash as well. So collect them here
 // for an early answer. Once it is complete the description is safe, and has them all: the events come later.
 const addressed=new Promise(resolve=>{
  pc.onicecandidate=({candidate})=>{
   if(!candidate?.candidate)return
   found.push('a='+candidate.candidate)
   if(relayed&&/ typ relay/.test(candidate.candidate))resolve()
  }
  pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')resolve()}
  setTimeout(resolve,patience)
 })
 await pc.setRemoteDescription(offer)
 const answer=await pc.createAnswer()
 await pc.setLocalDescription(answer)
 await addressed
 post({id,answer:pc.iceGatheringState==='complete'?pc.localDescription.sdp:answer.sdp+found.map(line=>line+'\r\n').join('')})
}
process.on('message',message=>{
 const {id,label,data}=message
 if(message.offer)return void open(message).catch(error=>post({id,failed:String(error?.message)}))
 const peer=peers.get(id)
 if(!peer)return
 if(message.close){
  if(!label){peers.delete(id);return peer.pc.close()}
  return peer.channels.get(label)?.close()
 }
 const c=peer.channels.get(label)
 if(c?.readyState!=='open'||message.spare&&c.bufferedAmount>=65536)return
 try{c.send(data)}catch{}
})
post({ready:true})
