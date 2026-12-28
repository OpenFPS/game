// WSS carries admission, ordered commands and fallback frames. Direct WebRTC
// carries disposable snapshots and motion. Never save a peer's profile.
import {digest} from '../../policy.js'
import {open,toText,fromText} from './packing.js'
import {receiver} from './delta.js'
import {modFault} from './mod-info.js'
import {mapName} from './maps.js'
export function friends({url,key,direct,given,handoff=false,room},mode,receive,notice,rejoin=i=>i){
  const release='__RELEASE__'
  const settings=given?.digest
  const version=settings?digest(new TextEncoder().encode(release+settings)).then(hash=>hash.slice(0,40)):Promise.resolve(release)
  const links=new Map()
  let owner=key==='new',epoch=0,lastJoin,waitIce=false,servers=[]
  let ws,ticket,retry=0,reconnecting=false,retryTimer
  let worker
  // Module workers can receive messages while imports still await map data.
  let pending=[]
  function toWorker(message){
    if(!pending)worker.postMessage(message)
    // The engine may take seconds to download. Movement from before it is ready is of no use.
    else if(message.motion||message.rtt!=null)return
    else if(pending.length<128)pending.push(message)
    else stop('Host startup timed out.')
  }
  let waitingForHost=false,invite,closed=false,joined=false,last=performance.now(),ping=0,ready=false,lobbyReady=false,lastReply=last
  function stop(reason){
    if(closed)return
    closed=true
    clearInterval(pulse)
    clearTimeout(retryTimer)
    worker?.terminate()
    for(const link of links.values())dispose(link)
    links.clear()
    ws.close()
    if(reason)notice(reason,true)
  }
  function send(msg){
    if(ws.readyState!==1||reconnecting&&!msg.resume)return
    if(ws.bufferedAmount>1024*1024)return stop('Relay overloaded. Reopen the invite.')
    if(msg.frame&&ws.bufferedAmount>131072)return
    ws.send(JSON.stringify({...msg,epoch}))
  }
  function dispose(link){
    clearTimeout(link.timer)
    const pc=link.pc
    link.pc=link.channel=null
    pc?.close()
  }
  function fallback(link,notify=true){
    if(link.relay)return
    link.relay=true
    dispose(link)
    if(notify)send({to:link.id,relay:true})
  }
  function transmit(to,data,frame=false){
    if(typeof data!=='string'){
      // One text copy serves every relayed guest.
      if(data!==lastPacked){lastPacked=data;lastText=''}
    }
    const link=links.get(to)
    if(!link)return
    if(frame&&link.channel?.readyState==='open'){
      if(link.channel.bufferedAmount>98304)return
      try{link.channel.send(data);return}catch{fallback(link)}
    }
    if(typeof data!=='string')data=lastText||=toText(data)
    send({to,data,frame})
  }
  let lastPacked,lastText=''
  const updates=receiver()
  let told=0
  // Packed snapshots take a moment to open. Keep them in order.
  let queue=Promise.resolve()
  function deliver(data,frame){
    try{
      let m=JSON.parse(data)
      if(frame&&m.n){
        m=updates.read(m)
        if(!m)return
        // Commands confirm it along the way. Without any, say so.
        if(performance.now()-told>100)command({},true)
      }
      if(frame){
        if(m.award||m.profile||m.team!=null||m.lobby)return
        if(!Array.isArray(m.players)||m.players.length>10||!Number.isSafeInteger(m.frame))return
        last=performance.now()
        if(!joined)return
      }
      // Only a match server names a room, which goes into this page's address.
      delete m.session
      if(m.lobby){
        lobbyReady=true
        waitingForHost=!owner&&!m.size
        m.invite=owner?invite:undefined
        m.live=true
        m.canManage=false
      }else if(m.team!=null){
        if(!Number.isInteger(m.id)||m.id<0||m.id>=10||m.team!==m.id%2)return
        joined=true;last=lastReply=performance.now()
      }
      receive(m)
    }catch{stop('Incompatible peer data. Return to Servers.')}
  }
  function packet(link,data,frame){
    if(!owner&&frame&&(data instanceof ArrayBuffer||typeof data==='string'&&data.startsWith('z:'))){
      if((data.byteLength??data.length)>56000||++link.packets>220)return
      queue=queue.then(async()=>{
        const text=await open(typeof data==='string'?fromText(data):data)
        if(links.get(link.id)===link&&!closed)deliver(text,true)
      }).catch(()=>{})
      return
    }
    if(typeof data!=='string'||data.length>(owner?1024:56000)||++link.packets>220)return
    if(frame&&data.startsWith('echo:')){
      if(!owner)return transmit(link.id,data,true)
      const rtt=performance.now()-Number(data.slice(5))
      if(rtt>=0&&rtt<10000)toWorker({id:link.id,rtt})
      return
    }
    if(frame&&data.startsWith('ping:')){
      if(owner)transmit(link.id,data,true)
      else{
        const elapsed=performance.now()-Number(data.slice(5))
        if(elapsed>=0&&elapsed<10000){ping=Math.round(elapsed);lastReply=performance.now()}
      }
      return
    }
    if(owner)toWorker({id:link.id,data,motion:frame})
    else deliver(data,frame)
  }
  function channel(link,c){
    if(link.relay||link.channel||c.label!=='motion')return c.close()
    link.channel=c
    c.binaryType='arraybuffer'
    c.onmessage=e=>{if(link.channel===c)packet(link,e.data,true)}
    c.onopen=()=>{
      clearTimeout(link.timer)
      route(link)
    }
    c.onclose=c.onerror=()=>{if(link.channel===c)fallback(link)}
  }
  // The channel can open before the browser settles on a route, and the route can
  // change later. Read the selected pair on open and again on every pulse.
  async function route(link){
    if(!servers.length||!link.pc)return
    try{
      const stats=await link.pc.getStats(),rows=[...stats.values()]
      const chosen=rows.find(r=>r.type==='transport'&&r.selectedCandidatePairId)?.selectedCandidatePairId
      const pair=stats.get(chosen)||rows.find(r=>r.type==='candidate-pair'&&r.state==='succeeded'&&(r.selected||r.nominated))
      if(pair)link.turn=[pair.localCandidateId,pair.remoteCandidateId].some(id=>stats.get(id)?.candidateType==='relay')
    }catch{}
  }
  async function negotiate(link,sdp){
    const pc=link.pc
    try{
      if(sdp)await pc.setRemoteDescription({type:owner?'offer':'answer',sdp})
      if(link.pc!==pc||!owner&&sdp)return
      if(!owner)channel(link,pc.createDataChannel('motion',{ordered:false,maxRetransmits:0}))
      await pc.setLocalDescription(owner?await pc.createAnswer():await pc.createOffer())
      for(let n=0;n<45&&link.pc===pc&&pc.iceGatheringState!=='complete';n++)await new Promise(r=>setTimeout(r,50))
      if(link.pc===pc)send({to:link.id,signal:pc.localDescription.sdp})
    }catch{fallback(link)}
  }
  function gone(id){
    const link=links.get(id)
    if(link)dispose(link)
    links.delete(id)
    toWorker({id,leave:true})
  }
  function add(id,relay=false){
    const link={id,packets:0}
    links.set(id,link)
    if(owner)toWorker({id,add:true})
    if(!direct||epoch||relay)return fallback(link)
    if(!waitIce)startIce(link)
  }
  function startIce(link){
    if(link.relay||link.pc)return
    const id=link.id
    try{
      const pc=link.pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'},...servers]})
      pc.ondatachannel=e=>channel(link,e.channel)
      pc.onconnectionstatechange=()=>{
        if(link.pc===pc&&['failed','disconnected'].includes(pc.connectionState))fallback(link)
      }
      // A slow device answers only once its map is loaded. Until then the relay carries the match.
      link.timer=setTimeout(()=>fallback(link),30000)
      if(!owner||link.offer)negotiate(link,link.offer)
    }catch{fallback(link)}
  }
  function controls(){
    const leave=document.querySelector('#leave')
    if(!leave)return
    const copy=document.createElement('button')
    copy.textContent=room?'Invite a friend':'Copy friends invite'
    copy.onclick=room?()=>room.show():async()=>{
      try{
        await navigator.clipboard.writeText(invite)
        copy.textContent='Invite copied'
        setTimeout(()=>copy.textContent='Copy friends invite',2000)
      }catch{window.prompt('Copy this friends invite',invite)}
    }
    const end=document.createElement('button')
    end.textContent='End room for everyone'
    end.onclick=()=>{
      if(window.confirm('Disconnect everyone and expire this invite?'))send({end:true})
    }
    leave.textContent='Leave match'
    leave.onclick=()=>location.assign(new URL('../../?tab=live',document.baseURI))
    leave.before(copy,end)
  }
  function startWorker(){
    pending=[]
    worker=new Worker(new URL('../peer-worker.js?mode='+encodeURIComponent(mode)+'&map='+mapName+(given?'&given':''),import.meta.url),{type:'module'})
    worker.onerror=e=>stop(modFault(e.message)?'The mod stopped working and ended the match. Start a new room.':'Host simulation stopped. Start a new room.')
    worker.onmessage=({data:{to,data,frame,ready,saved,wants}})=>{
      if(wants==='mod')return worker.postMessage({mod:given.code})
      if(saved)return send({saved})
      if(ready){
        for(const item of pending)worker.postMessage(item)
        pending=null
        return
      }
      for(const id of frame?to:[to]){
        if(id===0)deliver(data,frame)
        else transmit(id,data,frame)
      }
    }
  }
  function dial(){
    // Without a server, `room` stands in for it (direct.js).
    const socket=ws=room?room.open():new WebSocket(url,'friends-v1')
    socket.onopen=async()=>{
      const build=await version
      if(socket===ws)send({mode,key,handoff,direct:direct&&!reconnecting,recover:true,resume:ticket,build})
    }
    socket.onmessage=message
    socket.onclose=e=>{
      if(closed||ws!==socket)return
      if(ticket&&e.code===1006&&retry<4){
        reconnecting=true
        if(!owner)fallback(links.get(0),false)
        retryTimer=setTimeout(dial,[250,750,1500,3000][retry++])
        return
      }
      disconnected(e)
    }
  }
  function message(e){
    const m=JSON.parse(e.data)
    if(m.returned){
      ticket=m.ticket;epoch=m.epoch;reconnecting=false;retry=0
      // Catch up on who came and went, and on links that broke meanwhile.
      for(const id of [...links.keys()])if(!m.guests.includes(id))gone(id)
      for(const id of m.guests){
        const link=links.get(id)
        if(!link)add(id,true)
        else if(link.channel?.readyState!=='open'){link.relay=false;fallback(link)}
      }
      return
    }
    if(m.recovered){
      ticket=m.ticket
      reconnecting=false
      retry=0
      last=lastReply=performance.now()
      const moved=epoch!==m.epoch
      epoch=m.epoch
      if(lastJoin&&(moved||!joined))command(lastJoin)
      return
    }
    if(m.ice){
      waitIce=false
      servers=m.ice
      for(const link of links.values())startIce(link)
      return
    }
    if(m.moved||m.promoted){
      for(const link of links.values())dispose(link)
      links.clear()
      updates.clear()
      epoch=m.epoch
      last=lastReply=performance.now()
      ping=0
      if(m.promoted){
        owner=true
        startWorker()
        invite=location.href
        controls()
        toWorker({id:0,add:true,restore:m.saved})
        for(const id of m.guests)add(id)
      }else add(0)
      if(lastJoin)command(rejoin(lastJoin))
      return
    }
    if(m.created){
      startWorker()
      ticket=m.ticket;key=m.created
      waitIce=m.waitIce
      ready=true
      if(!room){
        const url=new URL(location.href)
        url.hash=m.created
        invite=url.href
      }
      controls()
      toWorker({id:0,add:true})
      if(room)return
      const box=document.querySelector('#invite')
      document.querySelector('#roomLink').setAttribute('aria-label','Friends invite link')
      box.open=true
      box.querySelector('summary').textContent='Friends only · Invite'
      const button=document.createElement('button')
      button.textContent='Copy invite'
      button.onclick=async()=>{
        try{await navigator.clipboard.writeText(invite);button.textContent='Copied'}
        catch{document.querySelector('#roomLink').select()}
      }
      box.append(button)
    }else if(m.accepted){ticket=m.ticket;ready=true;epoch=m.epoch||0;waitIce=m.waitIce;add(0)}
    else if(m.joined)add(m.joined)
    else if(m.left){
      gone(m.left)
    }else{
      const link=links.get(m.from)
      if(!link)return
      if(m.relay)fallback(link,false)
      else if(m.signal&&!link.relay&&!link.signaled){
        link.signaled=true
        if(link.pc)negotiate(link,m.signal)
        else link.offer=m.signal
      }
      else if(m.data)packet(link,m.data,m.frame)
    }
  }
  dial()
  const disconnected=e=>stop(({4016:'The host ended the room.',4015:'Seat expired. Open the invite again.',4011:'Invite expired or host left.',4012:'Room or service full.',4013:'Game builds differ. Refresh both browsers.',4014:'Peer traffic limit reached.'})[e.code]||'Friends connection lost. Reopen the invite.')
  let beat=performance.now()
  const pulse=setInterval(()=>{
    // When this page itself was busy or asleep, what the others sent is still waiting to be read.
    const now=performance.now(),late=now-beat-1000
    beat=now
    if(late>500){last+=late;lastReply+=late}
    for(const link of links.values())link.packets=0
    if(!owner&&links.get(0)?.channel?.readyState==='open')route(links.get(0))
    if(owner&&!closed)for(const link of links.values())transmit(link.id,'echo:'+performance.now(),true)
    const age=performance.now()-last
    if(!lobbyReady&&age>30000)return stop('Room connection timed out.')
    if(!owner&&ready&&!closed){
      if(joined&&(age>4000||performance.now()-lastReply>5000))fallback(links.get(0))
      if(joined&&(age>20000||performance.now()-lastReply>20000))return stop('Host paused or disconnected. Reopen the invite.')
      transmit(0,'ping:'+performance.now(),true)
    }
  },1000)
  addEventListener('pagehide',()=>stop(),{once:true})
  function command(i,motion=false){
    if(closed)return
    if(motion&&updates.newest){i={...i,got:updates.newest};told=performance.now()}
    const data=JSON.stringify(i)
    if(owner)toWorker({id:0,data,motion})
    else transmit(0,data,motion)
  }
  return {close:()=>stop(),join:i=>{
      lastJoin=i={...i,delta:true}
      command(i)
      if(waitingForHost)notice('Waiting for the host to pick a team…')
    },input:i=>command(i,true),command,customize:change=>command({customize:change}),
    quality:()=>closed||joined&&performance.now()-last>4000?'stalled':ping>180?'poor':ping>90?'fair':'good',
    info:()=>reconnecting?'Reconnecting…':owner?(epoch?'Hosting after handoff · ':'Hosting · ')+links.size+' guests':(room?'P2P':links.get(0)?.channel?.readyState==='open'?(links.get(0).turn?'TURN':'P2P'):'Relay')+' · '+ping+' ms'}
}
