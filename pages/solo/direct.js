// Friends without a server in between. Two short codes, sent any way they like, replace the
// introduction: the host's comes in a link, the guest's goes back. After that both browsers talk
// to each other only. For friends() in peers.js this looks like a socket to the room service.
import {toText,fromText} from './packing.js'
// Both only tell a browser its own public address. Either will do.
const stun=[{urls:['stun:stun.cloudflare.com:3478','stun:stun.l.google.com:19302']}]
const mostGuests=9,wait=ms=>new Promise(r=>setTimeout(r,ms))
const base64=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
// The few parts of a session description that differ between two browsers.
export function encode(type,id,sdp){
  const get=name=>sdp.match(new RegExp('^a='+name+':(.*?)\\r?$','m'))?.[1]
  const print=get('fingerprint').split(' ')[1].split(':').map(h=>parseInt(h,16)),found=[]
  for(const line of sdp.split(/\r?\n/)){
    const [,,protocol,,address,port,,kind]=line.split(' ')
    if(line.startsWith('a=candidate:')&&protocol.toLowerCase()==='udp'&&['host','srflx'].includes(kind)&&found.length<12)found.push([address,+port,kind==='host'?0:1])
  }
  return base64(new TextEncoder().encode(JSON.stringify([1,type==='offer'?0:1,id,get('ice-ufrag'),get('ice-pwd'),base64(print),found])))
}
// Everything here was typed or pasted by somebody. Only known shapes go into the description.
export function decode(text,type){
  try{
    const code=String(text).trim().split('#').pop()
    if(code.length>4000||!/^[\w-]+$/.test(code))throw 0
    const plain=atob(code.replaceAll('-','+').replaceAll('_','/')),[version,kind,id,name,secret,print,found]=JSON.parse(new TextDecoder().decode(Uint8Array.from(plain,c=>c.charCodeAt(0))))
    const bytes=atob(print.replaceAll('-','+').replaceAll('_','/'))
    if(version!==1||kind!==(type==='offer'?0:1)||!/^[a-f0-9]{8}$/.test(id)||!/^[\w+/]{4,64}$/.test(name)||!/^[\w+/]{22,64}$/.test(secret)||bytes.length!==32||
      !Array.isArray(found)||found.length>12)throw 0
    const candidates=found.map(([address,port,seen],j)=>{
      if(typeof address!=='string'||!/^[\w.:-]{2,64}$/.test(address)||!Number.isInteger(port)||port<1||port>65535||seen!==0&&seen!==1)throw 0
      return 'candidate:'+(j+1)+' 1 udp '+((seen?1686052607:2122260223)-j)+' '+address+' '+port+' typ '+(seen?'srflx raddr 0.0.0.0 rport 0':'host')
    })
    return {id,candidates,sdp:['v=0','o=- 1 1 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE 0','m=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',
      'a=ice-ufrag:'+name,'a=ice-pwd:'+secret,'a=fingerprint:sha-256 '+Array.from(bytes,c=>c.charCodeAt(0).toString(16).padStart(2,'0').toUpperCase()).join(':'),
      'a=setup:'+(type==='offer'?'actpass':'active'),'a=mid:0','a=sctp-port:5000','a=max-message-size:262144',...candidates.map(c=>'a='+c),''].join('\r\n')}
  }catch{throw Error(type==='offer'?'This invite is incomplete. Ask your friend for a new link.':'That is not a complete reply code. Copy all of it.')}
}
async function gathered(pc){
  for(let n=0;n<60&&pc.iceGatheringState!=='complete';n++)await wait(50)
  return pc.localDescription.sdp
}
const channels={control:{},motion:{ordered:false,maxRetransmits:0}}
// Commands and lobby on the one channel, movement and match updates on the other.
function carry(link,{data,frame}){
  if(!frame)return pass(link.control,JSON.stringify({data}))
  if(link.motion.bufferedAmount<=65536)pass(link.motion,data.startsWith('z:')?fromText(data):data)
}
function pass(channel,data){
  if(channel.readyState==='open')channel.send(data)
}
function listen(link,heard,ended){
  link.control.onmessage=({data})=>{
    if(typeof data!=='string'||data.length>120000)return ended()
    try{heard(JSON.parse(data))}catch{ended()}
  }
  link.motion.onmessage=({data})=>heard({data:typeof data==='string'?data:toText(data),frame:true})
  link.control.onclose=ended
  link.pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(link.pc.connectionState))ended()}
}
const socket=()=>({readyState:0,bufferedAmount:0,say(m){this.onmessage?.({data:JSON.stringify(m)})},shut(code){if(this.readyState!==3){this.readyState=3;this.onclose?.({code})}}})
export function host(){
  const room=socket(),guests=new Map(),asked=new Map(),early=new Set()
  let mode,build,next=1
  room.send=text=>{
    const m=JSON.parse(text)
    if(m.key==='new'&&!mode){
      ({mode,build}=m);room.say({created:'direct'})
      // Friends who said hello while this page was still loading.
      for(const g of early)admit(g,g.hello)
      return early.clear()
    }
    if(m.end){
      for(const g of guests.values())pass(g.control,'{"over":4016}')
      return room.shut(4016)
    }
    const g=guests.get(m.to)
    if(g&&typeof m.data==='string')carry(g,m)
  }
  room.close=()=>{room.readyState=3;for(const g of [...guests.values(),...asked.values()])g.pc.close()}
  function admit(g,m){
    if(m.mode!==mode||m.build!==build){pass(g.control,'{"over":4013}');return g.fail('Your game versions differ. Both refresh the page and use a new link.')}
    if(guests.size>=mostGuests){pass(g.control,'{"over":4012}');return g.fail('The room is full.')}
    const id=g.id=next++
    guests.set(id,g)
    pass(g.control,'{"ok":true}')
    room.say({joined:id})
    g.ready()
  }
  return {
    open(){setTimeout(()=>{room.readyState=1;room.onopen?.()});return room},
    get guests(){return guests.size},
    // One link for one friend.
    async invite(){
      const id=Array.from(crypto.getRandomValues(new Uint8Array(4)),n=>n.toString(16).padStart(2,'0')).join('')
      const pc=new RTCPeerConnection({iceServers:stun}),g={pc}
      for(const name in channels){g[name]=pc.createDataChannel(name,channels[name]);g[name].binaryType='arraybuffer'}
      asked.set(id,g)
      if(asked.size>mostGuests){const [old,first]=asked.entries().next().value;asked.delete(old);first.pc.close()}
      listen(g,m=>{
        if(!g.id){
          if(!m.mode||g.hello)return
          g.hello=m
          return mode?admit(g,m):early.add(g)
        }
        if(typeof m.data==='string')room.say({from:g.id,data:m.data,frame:m.frame===true})
      },()=>{
        g.fail?.('The connection did not work out. Try again with a new link.')
        pc.close();early.delete(g)
        if(g.id&&guests.delete(g.id))room.say({left:g.id})
      })
      await pc.setLocalDescription(await pc.createOffer())
      return encode('offer',id,await gathered(pc))
    },
    // Resolves once the friend is in.
    async accept(text){
      const {id,sdp}=decode(text,'answer'),g=asked.get(id)
      if(!g)throw Error('This reply belongs to another link. Send your friend the newest one.')
      asked.delete(id)
      // Listen first: a quick friend can be in before the next line has finished.
      const joined=new Promise((ready,no)=>{g.ready=ready;g.fail=reason=>no(Error(reason))})
      let timer
      joined.finally(()=>clearTimeout(timer)).catch(()=>{})
      await g.pc.setRemoteDescription({type:'answer',sdp})
      // Once the browsers have found each other, a slow device gets longer to say hello.
      const late=()=>{if(!g.hello){g.fail('No connection. One of your networks may not allow direct play. Try another network, or a room on the server browser.');g.pc.close()}}
      timer=setTimeout(()=>{if(g.pc.connectionState==='connected')timer=setTimeout(late,35000);else late()},25000)
      return joined
    }
  }
}
// The guest's side: a code to send back, and a promise of the open connection.
export async function join(link){
  const {id,sdp,candidates}=decode(link,'offer'),pc=new RTCPeerConnection({iceServers:stun}),g={pc},room=socket()
  let opened,over
  const open=new Promise((yes,no)=>{opened=yes;over=no})
  open.catch(()=>{})
  pc.ondatachannel=({channel:c})=>{
    if(!Object.hasOwn(channels,c.label)||g[c.label])return c.close()
    g[c.label]=c;c.binaryType='arraybuffer'
    if(!g.control||!g.motion)return
    clearInterval(knock)
    listen(g,m=>{
      if(m.over)room.shut(m.over)
      else if(m.ok)room.say({accepted:true})
      else if(typeof m.data==='string')room.say({from:0,data:m.data,frame:m.frame===true})
    },()=>{over(Error('The host is gone. Ask for a new link.'));room.shut(4011)})
    const ready=()=>{if(g.control.readyState==='open'&&g.motion.readyState==='open')opened()}
    g.control.onopen=g.motion.onopen=ready
    ready()
  }
  await pc.setRemoteDescription({type:'offer',sdp})
  await pc.setLocalDescription(await pc.createAnswer())
  const reply=encode('answer',id,await gathered(pc))
  // The host's router lets us in only after the host has our reply, which can take minutes. Ours
  // must still be open by then, so keep knocking. Browsers give up on an address after 15 seconds
  // and ignore it when told again, unless it looks like another one.
  let times=1
  const knock=setInterval(()=>{
    times++
    for(const candidate of candidates)pc.addIceCandidate({candidate:candidate.replace(/^candidate:/,'$&'+times),sdpMid:'0',sdpMLineIndex:0}).catch(()=>{})
  },8000)
  room.send=text=>{
    const m=JSON.parse(text)
    if(m.key)pass(g.control,JSON.stringify({mode:m.mode,build:m.build}))
    else if(typeof m.data==='string')carry(g,m)
  }
  room.close=()=>{room.readyState=3;clearInterval(knock);pc.close()}
  return {reply,opened:open,open(){setTimeout(()=>{room.readyState=1;room.onopen?.()});return room},close:room.close}
}
