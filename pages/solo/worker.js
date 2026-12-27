import {loadWorld} from './world.js'
import {ownMod,told} from './own-mod.js'
import {Match,map} from './match.js'
import {snapshot} from './snapshot.js'
import {tickTime,due} from './pace.js'
import {intent,consumeInput} from './input.js'
import {restore,choose,grant} from './profile-data.js'
import {createRules} from './rules.js'
import config from './config.js'
import {preset} from '../preset.js'
import {shop} from './public/catalog.js'

const query=new URL(import.meta.url).searchParams,quick=query.get('mode')==='quickdraw'
// Somebody else's game. It must not hand out this game's unlocks.
const given=query.has('given')
const [world,mod]=await Promise.all([loadWorld(import.meta.url,map),quick?null:ownMod(given)])

let Range,range,profile,match,id,names,human,acks,next
const seat={seq:0}
function equip(){
  const {models,skins,glove}=profile
  match.players[id].style={models,skins:{...skins},glove}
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
  const size=range?5:[1,2,3,4,5].includes(i.size)?i.size:2
  id=range?0:Number(i.team===1)
  match=new Match(size,range?90:180,range?null:world,range?new Range():null,mod?.createMode)
  match.spreadSeed=crypto.getRandomValues(new Uint32Array(1))[0]
  match.onKill=(player,code)=>{
    if(player===id&&!range&&!given)postMessage({profile,award:grant(profile,code)})
  }
  if(!range&&choose(profile,{team:id,model:i.model}))postMessage({profile})
  human=match.players.map(a=>a.id===id)
  names=human.map((user,j)=>user?i.name.trim().slice(0,16)||'Player':'Bot '+(j+1))
  acks=human.map(()=>0)
  match.mode?.join(id)
  match.range?.join(match.players[id])
  equip()
  postMessage({team:id,id})
  next=performance.now()
  tick()
}
self.onmessage=({data:i})=>{
  if(!profile){
    range=i.mode==='quickdraw'
    let lobby
    if(range){
      const rules=createRules(i.preset?preset(i.preset,Object.keys(shop)):config)
      rules.validate(shop)
      Range=rules.Range
      lobby=rules.lobby
    }
    profile=restore(i.profile)
    postMessage({lobby:true,solo:true,range:range?{...lobby,solo:true}:undefined,profile,mod:told(mod),size:0,roster:[]})
    return
  }
  if(i.change){
    if(!range)choose(profile,i.change)
    postMessage({profile})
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
