// Players can send anything the envelope allows. Whatever it is, the match goes on and stays sane.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Match,map} from '../runtime/match.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
import {intent,consumeInput,validCommand} from '../runtime/input.mjs'
import {blank,choose,unpackLoadout} from '../runtime/profile-data.mjs'
import {shop} from '../runtime/public/catalog.js'
import {weapons} from '../runtime/public/collection.js'
import {safeWorld} from '../runtime/vphysics.mjs'
const words=[...Object.keys(shop),'c4','knife','__proto__','constructor','toString','hasOwnProperty','','length','\0','he','flash','smoke','vest','a'.repeat(900)]
const numbers=[0,-0,1,-1,.5,2,3,99,-99,1e308,-1e308,5e-324,2**31,2**53-1,-(2**53-1),NaN,Infinity,1.5e9]
const fields=['yaw','pitch','f','r','weapon','aspect','turn','seenFrame','trail','grenade','jump','duck','walk','zoom','secondary','c4','knife','fire','use','reload','deepScope','cancel']
function random(seed){return ()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const finite=(v,path='')=>{
 if(typeof v==='number')assert(Number.isFinite(v),path+' is '+v)
 else if(v&&typeof v==='object')for(const k in v)finite(v[k],path+'.'+k)
}
for(const [name,physics] of [['the physics engine',true],['sweeps only',false]])test('hostile commands cannot break a match with '+name,()=>{
 const rnd=random(Number(process.env.SEED||0)*2+(physics?1:2)),pick=list=>list[Math.floor(rnd()*list.length)]
 const any=()=>pick([()=>pick(words),()=>pick(numbers),()=>rnd()<.5,()=>null,()=>rnd()*20-10])()
 const world=physics?safeWorld(map):null
 const match=new Match(5,1,world)
 match.spreadSeed=7
 const seats=match.players.map((_,j)=>j%2&&j>5?null:{seq:0,rtt:rnd()*400})
 let now=0,rounds=0,deaths=0
 const yard=[...match.players[0].p]
 for(let tick=0;tick<6000;tick++){
  now+=1000/60
  for(const [id,s] of seats.entries()){
   if(!s)continue
   const i={seq:s.seq+1+(rnd()<.05?Math.floor(rnd()*70):0),round:match.round,f:1,yaw:tick/50+id,fire:tick%7<3}
   for(let n=Math.floor(rnd()*4);n--;)i[pick(fields)]=any()
   const me=match.players[id],foe=match.players.find(b=>b.hp&&b.team!==me.team)
   if(foe&&rnd()<.7){i.yaw=Math.atan2(foe.p[1]-me.p[1],foe.p[0]-me.p[0]);i.pitch=0}
   const wire=JSON.parse(JSON.stringify(i))
   assert(validCommand(wire))
   intent(wire,s,match.round,now)
   const a=match.players[id]
   if(rnd()<.2)match.buy(id,String(pick(words)))
   if(rnd()<.05)match.drop(id,rnd()<.5?String(pick(words)):a.loadout[a.weapon])
   if(rnd()<.05)match.take(id,rnd()<.5?any():a.pickup)
   if(rnd()<.05)match.call(id,any())
   if(rnd()<.05)match.requestSecondary(id,rnd()<.5?any():a.loadout[a.weapon])
   if(rnd()<.1)match.prime(id,rnd()<.3?false:String(pick(words)))
   if(rnd()<.1)match.toss(id,String(pick(words)),rnd()<.5)
   if(rnd()<.02)match.say(id,String(pick(words)))
  }
  // Bring them together with money to spend, or most would never meet.
  if(tick%300===0&&!match.result)for(const a of match.players){
   a.cash=16000
   if(!a.hp)continue
   for(let k=0;k<3;k++)a.p[k]=yard[k]+(k<2?(a.id%3-1)*45*(k||a.team?1:3):4);a.p[3]=a.p[4]=a.p[5]=0
  }
  // Let a round end by the clock too.
  if(match.round%2&&match.time>600)match.time=600
  const before=match.round
  match.step(seats.map((s,j)=>consumeInput(s,match.players[j],match.round,now)))
  if(match.round!==before)rounds++
  else if(match.result&&match.time===200)deaths+=match.players.filter(a=>!a.hp).length
  if(tick%2)for(const side of [0,1]){
   const text=snapshot(match,seats.map(String),seats.map(Boolean),seats.map(s=>s?.done||0),side)
   assert(text.length<56000,'snapshot of '+text.length)
   if(tick%50===1)assert(!/"p":\[[^\]]*null/.test(text),'position lost')
  }
  if(tick%50===0)for(const a of match.players){
   finite([...a.p],'player '+a.id+' tick '+tick);finite([a.yaw,a.pitch,a.hp,a.cash,a.ammo,a.reserve],'player '+a.id)
   assert(a.hp<=100&&a.hp>=0)
  }
  assert(match.drops.length<=24)
 }
 assert(!world?.failed,'the physics engine gave up')
 assert(rounds>2&&deaths>5,rounds+' rounds with '+deaths+' deaths')
})
test('hostile cosmetics leave only known styles',()=>{
 const rnd=random(3),pick=list=>list[Math.floor(rnd()*list.length)],profile=blank()
 for(let n=0;n<20000;n++){
  const change={}
  for(const k of ['team','model','code','skin','glove'])if(rnd()<.5)change[k]=pick([...words,...numbers,true,null])
  choose(profile,change)
 }
 assert(JSON.stringify(profile).length<4000)
 assert(Object.keys(profile.skins).every(k=>weapons.includes(k)))
 assert(profile.models.every(Number.isInteger)&&Number.isInteger(profile.glove))
 assert.equal({}.polluted,undefined)
 for(const text of ['[]','{}','null','[[[[','['.repeat(700),'[44,0,0,0]',7,{}])assert.deepEqual(unpackLoadout(text),blank())
})
