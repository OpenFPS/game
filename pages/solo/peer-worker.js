// One simulation per host tab. Peers only supply commands for their assigned seat.
import {loadWorld} from './world.js'
import {ownMod,told} from './own-mod.js'
import {Match,map} from './match.js'
import {snapshot} from './snapshot.js'
import {tickTime,due} from './pace.js'
import {intent,consumeInput,validCommand} from './input.js'
import {blank,choose,grant,unpackLoadout} from './profile-data.js'
import {createRules} from './rules.js'
import config from './config.js'
import {preset} from '../preset.js'
import {shop} from './public/catalog.js'
import {canPack,pack} from './public/packing.js'
import {sender} from './public/delta.js'

const query=new URL(import.meta.url).searchParams,quick=query.get('mode')==='quickdraw'
// Somebody else's game. It must not hand out this game's unlocks.
const given=query.has('given')
const [world,mod]=await Promise.all([loadWorld(import.meta.url,map),quick?null:ownMod(given)])

const clients=new Map()
let rules,match,next,seats=[],saved
function checkpoint(){
  if(match&&seats.some(c=>c?.id===0))postMessage({saved:{
    seats:seats.map(c=>c?.id??null),round:match.round,score:match.score
  }})
}
function send(to,message){postMessage({to,data:JSON.stringify(message)})}
function lobby(){
  checkpoint()
  const roster=seats.map(c=>c?.name??null)
  for(const [id,c] of clients)send(id,{lobby:true,live:true,profile:c.profile,range:rules?.lobby,mod:told(mod),size:seats.length/2,roster})
}
// Guests get it packed. Packing takes a moment, so keep the order.
let queue=Promise.resolve()
const updates=sender()
function broadcast(data,team){
  const to=seats.filter((s,j)=>s&&j%2===team).map(s=>s.id)
  if(to.includes(0))postMessage({frame:true,to:[0],data})
  const wires=new Map()
  for(const id of to){
    if(id===0)continue
    const c=clients.get(id),text=c.delta?updates.wire(team,data,c.got):data
    if(!wires.has(text))wires.set(text,[])
    wires.get(text).push(id)
  }
  for(const [text,guests] of wires)dispatch(text,guests)
}
function dispatch(data,guests){
  if(!canPack)return postMessage({frame:true,to:guests,data})
  queue=queue.then(async()=>{
    const packed=await pack(data)
    postMessage({frame:true,to:guests,data:packed},[packed])
  }).catch(()=>postMessage({frame:true,to:guests,data}))
}
function tick(){
  const now=performance.now()
  if(now-next>100)next=now
  while(next<=now){
    next+=tickTime(match)
    match.step(seats.map((s,j)=>s?consumeInput(s,match.players[j],match.round):null))
    if(match.frame%120===0||match.result&&match.frame%15===0)checkpoint()
    if(!match.frame)for(const [id,c] of clients)if(c.slot!=null)equip(id,c)
    if(due(match)){
      updates.next()
      const names=seats.map((s,j)=>s?.name||'Bot '+(j+1))
      // Each side gets its own, without the enemies it cannot know about.
      for(const team of [0,1])if(seats.some((s,j)=>s&&j%2===team))
        broadcast(snapshot(match,names,seats.map(Boolean),seats.map(s=>s?.done||0),team),team)
    }
  }
  setTimeout(tick,Math.max(0,next-performance.now()))
}
function equip(id,c){
  const {skins,models,glove}=c.profile
  match.players[c.slot].style={models,glove,skins:{...skins}}
  send(id,{roundSkins:skins,glove})
}
function join(c,i){
  if(i.team!==0&&i.team!==1)return
  if(!match&&c.id!==0){
    // The owner selects the capacity before guests can claim bot slots.
    c.waiting=i
    return
  }
  if(!match){
    const size=saved?saved.seats.length/2:rules?5:[1,2,3,4,5].includes(i.size)?i.size:2
    seats=Array(size*2).fill(null)
    match=new Match(size,rules?90:180,rules?null:world,rules?new rules.Range():null,mod?.createMode)
    if(!rules&&!given)match.onKill=(slot,code)=>{
      const player=seats[slot]
      if(!player)return
      const award=grant(player.profile,code)
      if(award)send(player.id,{profile:player.profile,award:{...award,serial:++player.serial}})
    }
    if(saved){
      match.round=saved.round-1
      match.score=saved.score
      match.reset()
    }
    match.spreadSeed=crypto.getRandomValues(new Uint32Array(1))[0]
    next=performance.now()
    setTimeout(tick)
  }
  const preferred=saved?.seats.indexOf(c.id)??-1
  const slot=preferred>=0&&!seats[preferred]?preferred:seats.findIndex((s,j)=>!s&&(rules||j%2===i.team)&&
    (match.frame>600||saved?.seats[j]==null))
  if(slot<0)return send(c.id,{busy:true})
  c.delta=i.delta===true
  c.name=(typeof i.name==='string'?i.name:'').replace(/[^\p{L}\p{N} ._-]/gu,'').trim().slice(0,16)||'Player '+(slot+1)
  if(!rules){
    c.profile=unpackLoadout(i.loadout)
    choose(c.profile,{team:slot%2,model:i.model})
  }
  seats[slot]=c
  c.slot=slot
  match.mode?.join(slot)
  match.range?.join(match.players[slot])
  equip(c.id,c)
  send(c.id,{team:slot%2,id:slot})
  lobby()
  if(c.id===0)for(const other of clients.values()){
    if(!other.waiting)continue
    const pending=other.waiting
    delete other.waiting
    join(other,pending)
  }
}
self.onmessage=message=>{
  try{take(message)}
  catch(error){
    // What a guest sends must not end the match for the others.
    if(message.data.data==null||!message.data.id)throw error
    console.error(error)
  }
}
function take({data:{id,mode,add,leave,data,motion,restore,drill,rtt}}){
  if(restore)saved=restore
  if(mode==='quickdraw'){
    const primary=Object.keys(shop).filter(k=>shop[k].slot===0&&shop[k].cap)
    rules=createRules(drill?preset(drill,primary):config)
    rules.validate(shop)
  }
  if(add){clients.set(id,{id,profile:blank(),serial:0,seq:0,done:0,tx:0,action:0});return lobby()}
  const c=clients.get(id)
  if(!c)return
  // How far back this guest's shots may look.
  if(Number.isFinite(rtt)){c.rtt=Math.min(200,c.rtt==null?rtt:.8*c.rtt+.2*rtt);return}
  const j=c.slot
  if(leave){
    clients.delete(id)
    if(saved)saved.seats=saved.seats.map(n=>n===id?null:n)
    if(j!=null){
      seats[j]=null
      match.players[j].style=undefined
      match.mode?.leave(j)
      match.range?.leave(match.players[j])
    }
    return lobby()
  }
  let i
  try{i=JSON.parse(data)}catch{return}
  if(!validCommand(i))return
  if(i.got>(c.got||0)&&i.got<=updates.latest)c.got=i.got
  if(motion){
    if(j!=null)intent(i,c,match.round)
    return
  }
  if(i.customize){
    if(!rules)choose(c.profile,i.customize)
    return send(id,{profile:c.profile})
  }
  if(j==null)return join(c,i)
  const {round}=match
  if(i.round!==round)return
  const a=match.players[j]
  if(typeof i.chat==='string'&&(!c.chatAt||performance.now()-c.chatAt>700)){
    c.chatAt=performance.now()
    const chat=i.chat.slice(0,160).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ').trim()
    if(chat&&match.say(j,chat))return
    for(const [k,s] of seats.entries()){
      if(!s||i.teamOnly&&j%2!==k%2||!a.hp&&match.players[k].hp&&!match.result)continue
      if(chat)send(s.id,{chat,round,from:j,teamOnly:!!i.teamOnly,dead:!a.hp})
    }
    return
  }
  if(i.alt===true)return match.requestSecondary(j,i.code??a.loadout[a.weapon])
  if(rules)return
  if(typeof i.buy==='string'&&Number.isSafeInteger(i.tx)&&i.tx>c.tx){
    c.tx=i.tx
    return send(id,{receipt:true,error:match.buy(j,i.buy),key:i.buy,slot:a.weapon})
  }
  if((typeof i.drop==='string'||i.take!=null)&&Number.isSafeInteger(i.action)&&i.action>c.action){
    c.action=i.action
    const error=i.take!=null?match.take(j,i.take):match.drop(j,i.drop)
    return send(id,{equipment:true,error,round,slot:a.weapon,knife:!!a.knife,c4:!!a.c4,taken:i.take!=null})
  }
  if(i.radio!=null){
    const msg=match.call(j,i.radio)
    if(msg)for(const s of seats)if(s&&s.slot%2===j%2)send(s.id,msg)
    return
  }
  if(typeof i.prime==='string'||i.prime===false)return match.prime(j,i.prime)
  if(typeof i.toss==='string')match.toss(j,i.toss,i.short===true)
}
postMessage({ready:true})
