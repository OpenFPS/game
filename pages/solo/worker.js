import {teamSize} from './public/maps.js'
import {loadWorld} from './world.js'
import {ownMod,told} from './own-mod.js'
import {Match,map} from './match.js'
import {snapshot} from './snapshot.js'
import {tickTime,due} from './pace.js'
import {intent,consumeInput} from './input.js'
import {restore,choose,grant} from './profile-data.js'
import {readLook} from './public/look.js'

// Somebody else's game. It must not hand out this game's unlocks.
const given=new URL(import.meta.url).searchParams.has('given')
const [world,mod]=await Promise.all([loadWorld(map),ownMod(given)])

let look,profile,match,id,names,human,acks,next
const seat={seq:0}
function equip(){
  const {models,skins,glove}=profile
  match.players[id].style={models,skins:{...skins},glove,look}
  postMessage({roundSkins:skins,glove})
}
function tick(){
  const now=performance.now()
  // Skip elapsed wall time after background suspension.
  if(now-next>100)next=now
  while(next<=now){
    next+=tickTime(match)
    match.step(human.map((user,j)=>user?consumeInput(seat,match.players[j],match.round):null))
    if(!match.frame)equip()
    if(due(match)){
      acks[id]=seat.done||0
      postMessage(snapshot(match,names,human,acks))
    }
  }
  setTimeout(tick,Math.max(0,next-performance.now()))
}
function join(i){
  const size=teamSize(i.size)
  id=Number(i.team===1)
  match=new Match(size,180,world,mod?.createMode)
  match.spreadSeed=crypto.getRandomValues(new Uint32Array(1))[0]
  match.onKill=(player,code)=>{
    if(player===id&&!given)postMessage({profile,award:grant(profile,code)})
  }
  if(choose(profile,{team:id,model:i.model}))postMessage({profile})
  human=match.players.map(a=>a.id===id)
  names=human.map((user,j)=>user?i.name.trim().slice(0,16)||'Player':'Bot '+(j+1))
  acks=human.map(()=>0)
  match.mode?.join(id)
  equip()
  postMessage({team:id,id})
  next=performance.now()
  tick()
}
self.onmessage=({data:i})=>{
  if(!profile){
    profile=restore(i.profile)
    postMessage({lobby:true,solo:true,profile,mod:told(mod),size:0,roster:[]})
    return
  }
  if(i.change){
    choose(profile,i.change)
    postMessage({profile})
    return
  }
  if(i.look!=null){
    if(readLook(i.look))look=i.look
    if(match)match.players[id].style.look=look
    return
  }
  if(!match)return i.join&&join(i.join)
  const {round}=match
  if(i.round!==round)return
  const a=match.players[id]
  if(i.buy)return postMessage({receipt:true,error:match.buy(id,i.buy),key:i.buy,slot:a.weapon})
  if(i.drop||i.take!=null){
    const error=i.take!=null?match.take(id,i.take):match.drop(id,i.drop)
    return postMessage({equipment:true,error,round,slot:a.weapon,knife:!!a.knife,c4:!!a.c4,taken:i.take!=null})
  }
  if(i.radio!=null){
    const msg=match.call(id,i.radio)
    if(msg)postMessage(msg)
    return
  }
  if(i.chat&&match.say(id,i.chat))return
  if(i.chat)return postMessage({chat:i.chat,from:id,round,teamOnly:i.teamOnly,dead:!a.hp})
  if(i.alt)return match.requestSecondary(id,i.code??a.loadout[a.weapon])
  if(i.prime!=null)return match.prime(id,i.prime)
  if(i.toss)return match.toss(id,i.toss,i.short===true)
  intent(i,seat,round)
}
postMessage({ready:true})
