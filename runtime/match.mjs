import {bindMode} from './mode-sdk.mjs'
import {heDamage,heArmorRatio,flashTime,bombDamage} from './blast.mjs'
import {blend,share,stock} from './public/mix.js'
import {settle,flinch} from './public/recoil.js'
import {reset} from './public/handling.js'
import {ammunition} from './ammunition.mjs'
import {eyeFloor,belowCeiling} from './public/local-motion.js'
import {location,landmarks} from './locations.mjs'
import {map,mapName,nav} from './arena.mjs'
import {pursue,escorting,plantSpot,hold,lookout,assist,survey} from './tactics.mjs'
import {strideLength} from './public/gait.js'
import {advance,tag,recoverTag} from './public/movement.js'
import {drop,recover,onDeath,checkPickup,advanceDrops} from './equipment.mjs'
import {remember,historical} from './rewind.mjs'
import {worldCode} from './public/timing.js'
import {joints} from './hitpose.mjs'
import {shotOffset,recoverAccuracy,intersectRig,hitDamage,recoil,cool,raiseScope,unsettle} from './ballistics.mjs'
import {tune} from './public/arms.js'
import {winsToMatch,shop,gunOf,weaponProfile,cycleTicks,armorRatio,drawTicks,reloadTicks,refillAt,tube,scopes,silencerTime,calls,price,unavailable} from './public/catalog.js'
import {loadout,credit,damage,buyTime,purchase} from './economy.mjs'
import {readFileSync} from 'node:fs'
const file=name=>readFileSync(new URL(name,import.meta.url))
export {map}
const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(file('public/motion.wasm')))
import {launch,step,FUSE,LOOK,SMOKE} from './grenade.mjs'
import {pinTicks} from './public/timing.js'
import {cover} from './cover.mjs'
import {movingCover} from './public/solids.js'
import {placeHostages,stepHostages,reachable,lead,waiting,allSaved,punish,rescueTime} from './hostages.mjs'
import {fixtures,paneBetween} from './public/fixtures.js'
let shotHulls,shotFixtures
export const penetrate=cover(map.collision,tree=>{shotHulls=movingCover(map,tree);shotFixtures=fixtures(map,tree)})
const data=file('public/'+map.collision)
new Uint8Array(w.memory.buffer,w.buffer(),data.length).set(data)
w.init(data.length/4)
const tree=new Float32Array(w.memory.buffer,w.buffer(),data.length/4),hulls=movingCover(map,tree),walls=fixtures(map,tree)
function syncCover(m){
 hulls.update(m.debris);shotHulls.update(m.debris)
 walls.update(m);shotFixtures.update(m)
}
const actor=new Float32Array(w.memory.buffer,w.actor(),16)
export function move(p,i,a,players,rules){
 if(p.length<16)actor.fill(0,p.length<10?8:10)
 actor.set(p)
 const landing=advance(w,i,a,players,undefined,rules)
 for(let j=0;j<16;j++)p[j]=actor[j]
 return landing
}
// A safe fall ends at 580 units per second. Source kills at 996, CS:GO at 1000.
// Source and CS:GO, measured: test/reference/falls and hits.
export const fallDamage=(speed,rules)=>Math.max(0,Math.floor((speed-580)*blend(125/520,100/420,share(rules,'falls'))+1e-6))
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const eye=p=>[p[0],p[1],belowCeiling(w,p[0],p[1],eyeFloor(w,p)+p[7]-8)]
// Who may hurt whom. In a free-for-all, everybody else.
const foes=(m,a,b)=>a!==b&&(a.team!==b.team||!!m.mode?.free)
// A mode may turn a player's view. Correct commands that were sent before they saw it.
const turned=(a,i)=>Number.isFinite(i.turn)&&i.turn!==(a.turn||0)?{...i,yaw:i.yaw+(a.turn||0)-i.turn}:i
const dust=mapName==='dust2'
for(const [key,[c,links]] of Object.entries(nav))nav[key]={key,c,links,mid:[(c[0]+c[3])/2,(c[1]+c[4])/2,(c[2]+c[5]+c[6]+c[7])/4]}
const nodes=Object.values(nav)
// Reverse search preserves directed links and gives every starting area a
// shortest path to the same objective. Bound the cache for moving objectives.
const routes=new Map()
// Step over the edge two areas share, but never sideways along it: doors in an office are narrow.
const across=(a,b,j)=>Math.min(a[j+3],b[j+3])-Math.max(a[j],b[j])<1
for(const n of nodes)n.incoming=[]
for(const start of nodes)for(const id of start.links){
 const end=nav[id]
 if(!end)continue
 const a=start.c,b=end.c
 const portal=[0,1].map(j=>(Math.max(a[j],b[j])+Math.min(a[j+3],b[j+3]))/2)
 const rise=groundAt(b,portal)-groundAt(a,portal)
 // Prefer the ramp over a chain of jumps onto boxes. Compare heights
 // at the shared edge so a long continuous incline has no jump cost.
 // Counters and sills are for climbing over, not for walking along between what stands on them.
 const thin=[0,1].find(j=>a[j+3]-a[j]<32),along=!dust&&rise< -24&&thin!=null&&a[4-thin]-a[1-thin]>96&&across(a,b,1-thin)
 const cost=1+(rise>18?rise>(dust?72:56)?50:6:rise< -96?3:0)+(map.glass&&paneBetween(map,0,...[start,end].map(n=>[n.mid[0],n.mid[1],n.mid[2]+30]),2)>=0?8:0)+(along?8:0)
 // Over a ledge, how far past the lip somebody is sure to fall.
 // Never beside the edge, though: that is somebody else's area, which may well send them back.
 const step=d=>portal.map((v,j)=>{
  const to=v+Math.sign(end.mid[j]-start.mid[j])*(dust||across(a,b,j)?d:0),from=Math.max(a[j],b[j])+8,till=Math.min(a[j+3],b[j+3])-8
  return across(a,b,j)?to:from<till?Math.max(from,Math.min(till,to)):v
 }),lip=step(22)
 if(rise< -24){
  lip.past=step(60)
  // The whole edge will do, less half a body at either end.
  const j=across(a,b,0)?1:0,from=Math.max(a[j],b[j])+6,to=Math.min(a[j+3],b[j+3])-6
  if(from<to)lip.edge=[j,from,to]
 }
 lip.on=step(70);lip.way=start.key+'>'+end.key
 end.incoming.push({start,cost,portal:lip})
}
function distancesTo(end){
 if(routes.has(end))return routes.get(end)
 const q=[end],costs=new Map([[end,0]]),steps=new Map()
 for(const n of q)for(const edge of n.incoming){
  const {start,cost,portal}=edge,total=costs.get(n)+cost
  if(total>=(costs.get(start)??Infinity))continue
  steps.set(start,portal);costs.set(start,total);q.push(start)
 }
 if(routes.size>=32)routes.delete(routes.keys().next().value)
 steps.costs=costs
 routes.set(end,steps)
 return steps
}
// NAV stores NW and SE positions, then the NE and SW corner heights.
// Comparing to a single midpoint strands bots at the foot of long ramps.
function groundAt(c,p){
 const u=Math.max(0,Math.min(1,(p[0]-c[0])/(c[3]-c[0]||1)))
 const v=Math.max(0,Math.min(1,(p[1]-c[1])/(c[4]-c[1]||1)))
 return (c[2]*(1-u)+c[6]*u)*(1-v)+(c[7]*(1-u)+c[5]*u)*v
}
function nearest(p){
 let best=Infinity,node
 for(const n of nodes){
  const c=n.c,x=Math.max(c[0]-p[0],p[0]-c[3],0),y=Math.max(c[1]-p[1],p[1]-c[4],0),z=groundAt(c,p)-p[2]
  const d=x*x+y*y+z*z
  if(d<best){best=d;node=n}
 }
 return node
}
// The bomb sites, routes and jumps below belong to Dust2. Other maps bring theirs in tactics.mjs.
const sites=[[1160,2470,96],[-1536,2670,0]]
// Distinct walkable NAV centers overlooking each plant area.
const guards=[[[863,2613,96],[1150,2663,96],[1163,2400,96],[1060,2370,96],[1010,2670,96],[1210,2720,96]],
              [[-1475,2738,4],[-1675,2663,4],[-1512,2400,4],[-1686,2570,0],[-1436,2770,0],[-1586,2470,0]]]
// Alternating approaches for each site. NAV still resolves every portal.
const alternateRoutes=[
 [[-112,1313,0],[313,1788,92]],
 [[-450,1550,-123],[-462,1863,-120],[-810,2200,-110]]
]
const tunnelDrop=[-1825,-70,0]
const doors=[[-1170,2180,0],[-1400,2160,0]]
// Where bots wander in a free-for-all: walkable spots all over the map.
const grounds=landmarks.map(([,x,y,z])=>nearest([x,y,z]).mid)
// The last place they saw somebody, or else one spot after another.
function roam(a,s){
 if(a.lastSeen&&s.frame-a.lastSeen[3]<300&&dist(a.p,a.lastSeen)>60)return a.lastSeen
 if(!a.roam||s.frame>a.roam.until||dist(a.p,a.roam.at)<90){
  const n=a.roamed=(a.roamed??0)+1
  a.roam={at:grounds[(Math.imul(a.id*31+n*7+s.round*13+(a.deaths||0)*5,0x9e3779b1)>>>8)%grounds.length],until:s.frame+1500}
 }
 return a.roam.at
}
// Goals are immutable position snapshots. Never cache the moving start vector.
const targets=new WeakMap()
// Approach the clear strip above the stone lip before turning into B doors.
// Leave a hull width on either side of a teammate stopped on the incline.
function rampTarget(a,players){
 const [x,y,z]=a.p
 let blocker
 for(const b of players){
  if(!b.hp||b===a||b.team!==a.team)continue
  const [bx,by,bz,vx]=b.p
  // Stay in the passing lane until the trailing edge clears. Never turn
  // back to pass a follower or react to a runner moving at our speed.
  if(x-bx<(a.passing===b.id?-36:0)||x-bx>140||Math.abs(bz-z)>65||vx< -140)continue
  if(Math.abs(by-y)>75&&Math.abs(by-2190)>55)continue
  if(!blocker||bx<blocker.p[0])blocker=b
 }
 a.passing=blocker?.id
 if(!blocker)return [-1130,2190]
 const [bx,by]=blocker.p
 const lane=by<(bx< -925?2210:2185)?by+45:by-45
 // Begin the sidestep before hulls touch. Let momentum finish it and
 // clear the corner of the stone lip before resuming uphill movement.
 const atLip=x> -1040&&x< -1000&&y<2170
 const sidestep=atLip||x-bx<72&&Math.abs(y-by)<24
 return [sidestep?x:bx-60,Math.min(2255,Math.max(bx< -925?2174:2120,lane))]
}
function waypoint(p,goal,shut){
 const start=nearest(p)
 let end=targets.get(goal)
 if(!end){end=nearest(goal);targets.set(goal,end)}
 if(start===end)return goal
 const steps=distancesTo(end),next=steps.get(start)
 if(!next||!shut?.size||!shut.has(next.way))return next??goal
 // That way turned out to be blocked. Take the best of the others.
 let best=Infinity,other=next
 for(const id of start.links){
  const n=nav[id],cost=n===end?0:steps.costs.get(n),edge=n?.incoming.find(q=>q.start===start)
  if(edge&&cost+edge.cost<best&&!shut.has(edge.portal.way)){best=cost+edge.cost;other=edge.portal}
 }
 return other
}
// Whether a path leads there, and how high the ground is on it.
export const path=(from,to)=>{const a=nearest(from),b=nearest(to);return {found:a===b||distancesTo(b).has(a),ground:groundAt(b.c,to)}}
export function site(p){
 if(!dust)return
 for(const [name,id] of [['A','*5'],['B','*2']]){
  const box=map.zones[id]
  if([0,1,2].every(j=>p[j]>=box[j]-1&&p[j]<=box[j+3]))return name
 }
}
function spawn(team,round){
 const [x,y,z,yaw]=map.spawns[team][round%20]
 return {team,p:[x,y,z,0,0,0,0,72,0,0],yaw:yaw*Math.PI/180,pitch:0,hp:100,ammo:30,reserve:90,delay:0,reload:0,shots:0,progress:0}
}
// A contact belongs to the opposing side. Copy its coordinates at sight
// time so movement behind cover never drags the last-known marker along.
export function updateRadar(m){
 for(const target of m.players){
  const old=m.contacts[target.id]
  if(!target.hp||old&&m.frame-old[2]>=90)delete m.contacts[target.id]
  if(!target.hp||m.frame%6||m.mode?.free)continue
  for(const a of m.players){
   if(a.team===target.team||!a.hp||a.blind)continue
   const e=eye(a.p),end=eye(target.p)
   const x=end[0]-e[0],y=end[1]-e[1],z=end[2]-e[2]
   const facing=a.yaw+a.drift,elevation=a.pitch+a.recoil
   const ahead=x*Math.cos(facing)+y*Math.sin(facing)
   const side=y*Math.cos(facing)-x*Math.sin(facing)
   const c=Math.cos(elevation),s=Math.sin(elevation)
   const slope=a.sightSlope||.754
   if([z-12,z].some(h=>{
    const depth=ahead*c+h*s
    if(depth<=0||Math.abs(side)>depth*slope*(a.sightAspect||1.6)||Math.abs(h*c-ahead*s)>depth*slope)return false
    return !obscured(m,e,[x,y,h])&&w.trace(...e,x,y,h,0)===1
   })){
    m.contacts[target.id]=[Math.round(target.p[0]),Math.round(target.p[1]),m.frame]
    break
   }
  }
 }
}
function canSee(a,b,s){
 if(!b.hp||a.blind)return false
 const e=eye(a.p),d=eye(b.p).map((v,j)=>v-e[j]-(j===2?13:0))
 const facing=Math.cos(a.yaw)*d[0]+Math.sin(a.yaw)*d[1]
 const locked=a.target===b.id&&a.lastSeen&&s.frame-a.lastSeen[3]<15
 if(facing<Math.hypot(d[0],d[1])*(locked?-.12:.36))return false
 return !obscured(s,e,d)&&w.trace(...e,...d,0)===1
}
// Check teammates against the segment to the intended aim point. A blocked
// bot takes a lateral step, then waits to settle before firing.
function blockedLane(a,e,d,players){
 const length=d[0]*d[0]+d[1]*d[1]
 if(length<1)return false
 for(const mate of players){
  if(mate===a||mate.team!==a.team||!mate.hp)continue
  const p=mate.p,x=p[0]-e[0],y=p[1]-e[1],t=(x*d[0]+y*d[1])/length
  if(t<0||t>=1)continue
  const z=e[2]+d[2]*t-p[2]
  if(z>=0&&z<p[7]+3&&Math.hypot(x-t*d[0],y-t*d[1])<17)return true
 }
 return false
}
// Commit to a visible position, then finish the windup without tracking
// through cover. Reject throws into a low ceiling or a teammate's path.
function planHE(a,b,s,e,range){
 if(!a.grenades.he||a.throwDelay||a.delay||a.reload||a.progress||a.id===s.carrier||
    !a.p[6]||Math.hypot(a.p[3],a.p[4])>25||range<735||range>1030||
    s.time<540||s.frame-(s.lastHE?.[a.team]??-Infinity)<240)return
 if(s.players.some(m=>m.hp&&!foes(s,a,m)&&dist(m.p,b.p)<355))return
 const yaw=Math.atan2(b.p[1]-e[1],b.p[0]-e[0])
 if(Math.cos(yaw-a.yaw)<.992)return
 const time=FUSE/60,goal=b.p[2]+32
 let best=Infinity,plan
 for(let j=0;j<=12;j++){
  const pitch=j*.025,{direction,speed}=launch({yaw,pitch},s.mix.grenades)
  const end=e.map((x,k)=>x+direction[k]*(14+speed*time))
  end[2]-=160*time*time
  if(end[2]<goal-20)continue
  const error=Math.hypot(end[0]-b.p[0],end[1]-b.p[1],end[2]-goal)
  if(error<best){best=error;plan={yaw,pitch,direction,speed}}
 }
 if(best>125)return
 grenadeBodies(s,a.id)
 let start=e
 for(let j=1;j<=10;j++){
  const t=j*time/10
  const next=e.map((x,k)=>x+plan.direction[k]*(14+plan.speed*t))
  next[2]-=160*t*t
  if(w.grenadeSweep(...start,...next.map((v,k)=>v-start[k]))<1)return
  start=next
 }
 return plan
}
// Opposite seats have the same reaction budget. Vary the offset each
// match so the same seat does not always win the opening reaction.
// How much a bot likes each gun: mostly rifles, with some of everything else.
const liked={ak47:6,m4a1:6,galil:3,famas:3,sg552:2.5,aug:2.5,awp:2,scout:1.5,g3sg1:.4,sg550:.4,
 mp5:2,mac10:2,tmp:2,ump45:2,p90:2,m3super90:1.5,xm1014:1.2,m249para:.4}
// What a bot buys at the start of a round: a gun it can afford together with armor. Every round
// and every bot differs, and a team never brings more than one AWP.
function botGuns(m,a){
 let seed=(a.paint|0)^Math.imul(m.round,0x9e3779b1)^Math.imul(a.id+1,0x85ebca6b)
 const random=()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296}
 const pick=(codes,weight)=>{
  let at=random()*codes.reduce((sum,k)=>sum+weight(k),0)
  return codes.find(k=>(at-=weight(k))<0)??codes.at(-1)
 }
 const open=code=>!unavailable(a,gunOf(a,code)),rich=a.cash>=4000
 const guns=Object.keys(liked).filter(k=>open(k)&&price(a,gunOf(a,k))+650<=a.cash
  &&(k!=='awp'||!m.players.some(b=>b.team===a.team&&b.loadout[0]==='awp')))
 const rifle=a.team?'famas':'galil'
 // Sometimes save up for a rifle instead of settling for less.
 if(guns.length&&(guns.includes(rifle)||random()<.65))
  return [pick(guns,k=>liked[k]*(rich&&['SMGs','Shotguns'].includes(shop[k].group)?.35:1))]
 const pistols=['p228','deagle','elite','fiveseven'].filter(open)
 return pistols.length&&random()<.45?[pick(pistols,()=>1)]:[]
}
export function botReaction(s,id){
 const offset=Math.imul(s.spreadSeed,0x9e3779b1)>>>16
 return 16+(offset+Math.floor(id/2)*7+s.round*13)%18
}
// Cache a team-wide plan for the round, including a randomized CT split.
// Live matches seed after construction, so choose on the first AI step.
function planSeed(seed,round){
 let x=seed^Math.imul(round,0x9e3779b1)
 x=Math.imul(x^(x>>>16),0x7feb352d)
 x=Math.imul(x^(x>>>15),0x846ca68b)
 return (x^(x>>>16))>>>0
}
// Each pair visits both sites. Flip each site's approach on its second
// visit, and prevent a repeated opening across four-round boundaries.
function openings(seed,block){
 const bits=planSeed(seed,block+1)
 const a=bits&2,b=1|(bits>>1&2)
 const routes=bits&1?[b,a]:[a,b]
 return routes.concat(bits&8?[b^2,a^2]:[a^2,b^2])
}
export function routePlan(s){
 const x=planSeed(s.spreadSeed,s.round)
 const block=(s.round-1)>>>2
 const routes=openings(s.spreadSeed,block)
 if(block&&routes[0]===openings(s.spreadSeed,block-1)[3])[routes[0],routes[1]]=[routes[1],routes[0]]
 const route=routes[(s.round-1)%4]
 return {site:route&1,viaMid:!!(route&2),flankMid:!!(x&4),defense:(x>>>3)&1,
  flankSeat:(s.carrier+(x&16?2:4))%(2*s.size),guardOffset:x>>>8}
}
// Where somebody on the way from the other side's spawn to this spot first comes into view.
const defenders=dust?1:0
function threat(p){
 const steps=distancesTo(nearest(p)),seen=q=>w.trace(p[0],p[1],p[2]+60,q[0]-p[0],q[1]-p[1],groundAt(nearest([...q,p[2]]).c,q)-p[2],0)===1
 for(let n=nearest(map.spawns[1-defenders][0]),k=0;n&&k<200;k++){
  const door=steps.get(n)
  if(!door)return
  if(Math.hypot(door[0]-p[0],door[1]-p[1])<1400&&seen([door[0],door[1]]))return door
  n=nav[door.way.split('>')[1]]
 }
}
// Wherever in a site the bomb can be put down: on its floor, as bots do not get onto the crates.
const spread=({c,mid})=>[mid,...[[.25,.25],[.75,.25],[.25,.75],[.75,.75]].map(([u,v])=>[c[0]+(c[3]-c[0])*u,c[1]+(c[4]-c[1])*v,mid[2]])]
export const plantable=Object.fromEntries((dust?['A','B']:[]).map((k,i)=>[k,nodes.flatMap(spread).filter(p=>site(p)===k&&Math.abs(p[2]-sites[i][2])<30&&w.trace(p[0],p[1],p[2]+2,0,0,0,72)>0)]))
// Every place worth holding, found once. Both teams can walk there and back.
const places=survey({nodes,trace:w.trace,threat,reachable:p=>map.spawns.every(([start])=>path(start,p).found&&path(p,start).found)})
function guardPost(a,s,plan){
 const bomb=s.bomb,b=Number(bomb[0]<0),positions=guards[b].concat((places[b?'b':'a']??[]).map(p=>p.at))
 const start=(plan.guardOffset+Math.floor(a.id/2))%positions.length
 let best,score=-1
 for(let j=0;j<positions.length;j++){
  const g=positions[(start+j)%positions.length]
  if(!w.trace(g[0],g[1],g[2]+1,0,0,0,72))continue
  const clear=w.trace(g[0],g[1],g[2]+60,bomb[0]-g[0],bomb[1]-g[1],bomb[2]-g[2]-36,0)===1
  const free=!s.players.some(m=>m.hp&&m.team===a.team&&m.post&&dist(m.post,g)<90)
  const value=Number(clear)+2*Number(free)
  if(value>score){best=g;score=value}
  if(value===3)break
 }
 return best||bomb
}
// Orders use friendly positions only. Snapshot moving goals before handing
// them to waypoint(), whose cache assumes the destination never moves.
// Somebody who has the bomb and stays put is not worth waiting for: the others go ahead after four seconds.
function underway(s,{id,p}){
 const w=s.march
 if(w?.id!==id||w.round!==s.round||dist(p,w.at)>150)s.march={id,round:s.round,at:p.slice(0,3),frame:s.frame}
 return s.frame-s.march.frame<240
}
function support(a,s,inputs,flank){
 if(s.bomb||(!a.team&&s.looseBomb))return
 const order=s.orders[a.team]
 if(order&&order.until>s.frame&&order.from!==a.id){
  if(order.site)return order
  const caller=s.players[order.from]
  if(caller.hp)return {leader:caller}
 }
 const carrier=s.players[s.carrier]
 if(!a.team&&!flank&&carrier?.hp&&inputs[carrier.id]&&!buyTime(s,carrier,map.zones)&&underway(s,carrier))return {leader:carrier}
}
function ai(a,b,s,visible,heard,inputs){
 const p=a.p,e=eye(p),target=eye(b.p)
 target[2]-=13
 const delta=target.map((v,j)=>v-e[j])
 // Aim ahead of somebody running when the bullets take their time.
 const slow=visible&&gunOf(a,a.loadout[a.weapon])?.custom?.bulletSpeed
 if(slow){const wait=Math.min(1.5,Math.hypot(...delta)/slow);delta[0]+=b.p[3]*wait;delta[1]+=b.p[4]*wait}
 // Sound only turns the head. Fire still requires direct sight and reaction time.
 if(heard&&(!a.sound||s.frame-a.sound.frame>16)){
  const direction=Math.atan2(heard.p[1]-p[1],heard.p[0]-p[0])
  a.sound={frame:s.frame,yaw:Math.round(direction*6)/6}
 }
 // Keep a pair on the bomb route. Only a third teammate can take a separate flank.
 const plan=s.routePlan??=routePlan(s)
 const flank=!a.team&&s.size>2&&s.carrier!=null&&a.id===plan.flankSeat
 const order=support(a,s,inputs,flank)
 const leader=order?.leader
 const objective=order?.site||sites[plan.site^Number(flank)]
 // Defenders rotate between sites or investigate their last sighting.
 // Never route to an unseen enemy's live position.
 const recent=a.lastSeen&&s.frame-a.lastSeen[3]<240
 // Guard a reachable angle with a clear line to the device instead of a blind corner.
 if(s.bomb&&!a.team&&!a.post)a.post=guardPost(a,s,plan)
 const covering=a.team&&s.bomb&&s.players.some(mate=>mate!==a&&mate.team&&mate.hp&&mate.progress>0)
 // A nearby defuse click is a one-shot cue. Investigate the planted device
 // even if the defender lets go. Sight and aim checks still govern gunfire.
 const reaction=botReaction(s,a.id)
 const peek=a.heardDefuse!=null&&s.frame-a.heardDefuse>=reaction&&s.frame-a.heardDefuse<reaction+300
 const post=peek?null:covering?guards[Number(s.bomb[0]<0)][Math.floor(a.id/2)]:a.post
 let goal=dust?post||s.bomb||order?.site||(!a.team?s.looseBomb||objective:recent?a.lastSeen:assist(a,s)??hold(a,s).at):recent&&!escorting(a,s)?a.lastSeen:pursue(a,s,plan)
 let holding=false
 if(leader){
  const separation=dist(p,leader.p)
  if(!a.rally||dist(a.rally,leader.p)>48)a.rally=leader.p.slice(0,3)
  goal=a.rally
  holding=separation<145&&Math.abs(p[2]-leader.p[2])<45&&
   w.trace(...e,leader.p[0]-e[0],leader.p[1]-e[1],leader.p[2]+45-e[2],0)===1
 }
 if(dust&&!a.team&&!order&&goal===objective){
  const alternate=flank?s.routePlan.flankMid:s.routePlan.viaMid
  const plan=alternateRoutes[Number(objective===sites[1])]
  if(alternate){
   a.leg??=0
   while(a.leg<plan.length&&dist(p,plan[a.leg])<94)a.leg++
   goal=plan[a.leg]||goal
  }
 }
 // The carrier takes the bomb to a spot of its own, unless somebody shoots or the time runs out.
 let plant=null
 if(dust&&s.carrier===a.id&&!s.bomb&&(goal===sites[0]||goal===sites[1])&&dist(p,goal)<650&&s.time>1500&&!recent){
  // One that cannot get to its spot plants anywhere on the site.
  if(a.planting?.round!==s.round)a.planting={round:s.round,frame:s.frame}
  if(s.frame-a.planting.frame<480)goal=plant=plantSpot(s,plantable[goal===sites[1]?'B':'A'])
 }
 // Those who got there before the bomb look after the place instead of standing in the middle of it.
 else if(dust&&!a.team&&s.carrier!==a.id&&!s.bomb&&!s.looseBomb&&!leader&&(goal===sites[0]||goal===sites[1])&&dist(p,goal)<500)goal=hold(a,s,goal===sites[1]?'b':'a').at
 const free=!!s.mode?.free
 if(free&&!order&&!s.bomb)goal=roam(a,s)
 if(dust){
 // Skip the crate ledge after a failed jump toward the lower tunnels.
 if(s.frame<a.detourUntil&&p[2]>90&&p[1]<-110)goal=tunnelDrop
 // Approach B via the double doors instead of the elevated window jump.
 if((a.team||free||a.leg===3)&&goal[0]<-1350&&goal[1]>2400&&p[0]>-1330&&p[1]>2260&&p[0]<-700)goal=doors[0]
 if((a.team||free||a.leg===3)&&goal[0]<-1350&&goal[1]>2400&&p[0]>-1330&&p[0]<-700)goal=doors[1]
 }
 if(!visible&&(!a.lastSeen||s.frame-a.lastSeen[3]>9)||visible&&a.target!==b.id)a.spotted=null
 if(visible&&a.spotted==null){a.spotted=s.frame;a.target=b.id}
 const onRamp=goal===doors[1]&&p[0]>-1105&&p[1]>2090&&p[1]<2330
 // The NAV portal sits on the lip. Aim beyond it until we have landed
 // on the lower side, otherwise the bot turns back in midair.
 const dropping=dust&&a.leg===0&&p[2]>50&&!s.bomb&&!s.looseBomb&&p[0]>-505&&p[0]<-240&&p[1]>-735&&p[1]<-485
 if(dropping)a.dest=[-413+15*a.id,-410]
 else if(onRamp)a.dest=rampTarget(a,s.players)
 else if(a.dropping||a.onRamp||!a.dest||a.covering!==covering||(s.frame+a.id*2)%12===0)a.dest=waypoint(p,goal)
 a.dropping=dropping
 a.onRamp=onRamp
 a.covering=covering
 // On top of the place to go to next, there is no telling which way that is: look past it.
 const [x,y]=a.dest.on&&Math.hypot(a.dest[0]-p[0],a.dest[1]-p[1])<14?a.dest.on:a.dest
 const route=Math.atan2(y-p[1],x-p[0])
 let yaw=Math.hypot(y-p[1],x-p[0])>12?route:a.yaw,pitch=0
 if(visible){
  // Acquire the target, then settle into short bursts. Aim error is in world units.
  const range=Math.max(60,Math.hypot(...delta)),focus=Math.min(1,(s.frame-a.spotted)/60)
  const error=(19-12*focus)*(1+range/2400),phase=s.frame*.081+a.id*3.11+s.round
  const aim=Math.atan2(delta[1],delta[0])+error*Math.sin(phase)/range
  yaw=aim-a.drift*.85
  pitch=Math.atan2(delta[2]+.65*error*Math.cos(phase*.72),Math.hypot(...delta.slice(0,2)))-a.recoil*.85
  a.lastSeen=[...b.p.slice(0,3),s.frame]
 }
 else if(a.lastSeen&&s.frame-a.lastSeen[3]<36){
  const last=a.lastSeen
  yaw=Math.atan2(last[1]-p[1],last[0]-p[0]);pitch=a.pitch*.97
 }
 else if(a.sound&&s.frame-a.sound.frame<42)yaw=a.sound.yaw
 else if(holding)yaw=leader.yaw
 else if(post&&dist(p,post)<25){
  const [x,y]=covering?(s.bomb[0]<0?[-1890,1850]:[1350,1650]):s.bomb
  yaw=Math.atan2(y-p[1],x-p[0])
 }
 else if(a.stand&&goal===a.stand.at&&dist(p,goal)<120)yaw=lookout(a,s)
 // Damped shortest-arc acquisition. Travel follows the route independently.
 const turn=Math.atan2(Math.sin(yaw-a.yaw),Math.cos(yaw-a.yaw))
 const limit=visible?.087:.063
 a.turn=(a.turn||0)*.52+Math.max(-limit,Math.min(limit,turn*.19))*.48
 yaw=Math.atan2(Math.sin(a.yaw+a.turn),Math.cos(a.yaw+a.turn))
 pitch=a.pitch+Math.max(-.043,Math.min(.043,(pitch-a.pitch)*.17))
 // Fight an exposed threat while a defuse can still be restarted.
 const duration=a.kit?300:600
 const safe=!visible||(a.team?s.bomb&&(s.time<duration+60||duration-a.progress<=75):a.progress>75)
 const use=!covering&&safe&&(a.team?s.bomb&&dist(p,s.bomb)<76:s.carrier===a.id&&site(p)&&(!plant||dist(p,plant)<48||a.progress>0))
 const range=Math.hypot(...delta),age=s.frame-a.spotted-reaction
 const onTarget=Math.abs(pitch+a.recoil-Math.atan2(delta[2],Math.hypot(delta[0],delta[1])))<Math.atan2(25,range)&&Math.abs(Math.atan2(Math.sin(yaw+a.drift-Math.atan2(delta[1],delta[0])),Math.cos(yaw+a.drift-Math.atan2(delta[1],delta[0]))))<Math.atan2(16,range)
 const burst=age%(range>900?41:35)<(range>900?7:14)
 const blocked=visible&&!free&&blockedLane(a,e,delta,s.players)
 // Step out from behind a teammate, and the other way if a wall is there.
 a.pinned=blocked&&Math.hypot(p[3],p[4])<20?(a.pinned||0)+1:0
 if(a.pinned>20){a.sidestep=-(a.sidestep||(a.id%4<2?1:-1));a.pinned=0}
 const strafe=blocked&&!use?a.sidestep||(a.id%4<2?1:-1):visible&&!use&&range>210&&age>0&&!burst&&p[6]?(Math.floor(age/36)%2?1:-1):0
 // A dry gun cannot recover by waiting. The other slot may need its
 // own reload, even if neither magazine has a round left.
 let weapon=a.weapon
 const [loaded,reserve]=a.spare
 const unseen=a.lastSeen?s.frame-a.lastSeen[3]:Infinity
 if(!use&&!a.burstLeft&&a.loadout[1-weapon]){
  if(!a.ammo&&!a.reserve&&(loaded||reserve))weapon=1-weapon
  else if(!a.ammo&&loaded&&visible&&range<650)weapon=1-weapon
  else if(weapon===1&&!visible&&!a.reload&&(loaded||reserve)&&unseen>90)weapon=0
 }
 const spec=gunOf(a,a.loadout[weapon])
 // Finish a committed burst. Seek a shorter lull if the next one would
 // be incomplete. Empty magazines still auto-reload in the firing loop.
 const shortBurst=a.modes[spec?.id]&&a.ammo<3
 const reload=weapon===a.weapon&&!visible&&!use&&!a.burstLeft&&!a.reload&&a.reserve>0&&
  a.ammo<(spec?.cap||0)*.32&&unseen>(shortBurst?15:45)
 // Tuck the legs in a jump: some of what the paths of Office lead over is that high.
 const tuck=!dust&&!visible&&(!p[6]||low(p,route))
 // Measure net progress so running into a corner and hopping in place both count.
 // With only a knife, run at them.
 const charge=visible&&!spec&&range>40
 const moving=charge||!visible&&!use&&!holding&&dist(p,goal)>=25&&(!a.lastSeen||s.frame-a.lastSeen[3]>9)
 if(!moving){a.probe=null;a.escape=0;a.yield=null}
 else if(!a.probe||s.frame-a.probe.frame>=72){
  if(a.probe&&Math.hypot(p[0]-a.probe.x,p[1]-a.probe.y)<36){
   if(dust&&!a.team&&goal[0]<-1250&&goal[1]>1200&&p[0]<-1300&&p[0]>-1550&&p[1]<-110&&p[1]>-220)
    a.detourUntil=s.frame+270
   a.side=-(a.side||1)
   // Two of them in one narrow door: the later one steps back out of it and lets the other through.
   const mate=!dust&&s.players.find(q=>q!==a&&q.hp&&q.team===a.team&&dist(p,q.p)<64)
   if(mate&&mate.id<a.id&&!mate.yield)a.yield={to:mate.id,until:s.frame+75}
   if(!mate||mate.id<a.id)a.escape=36
  }
  a.probe={x:p[0],y:p[1],frame:s.frame}
 }
 if(a.escape){
  a.escape--
  if(a.yield){
   const q=s.players[a.yield.to],off=Math.atan2(p[1]-q.p[1],p[0]-q.p[0])+a.side*(dist(p,q.p)>70?1.1:.35)
   if(s.frame<a.yield.until&&q.hp&&dist(p,q.p)<150){a.escape=2;return {yaw,pitch,weapon,f:Math.cos(yaw-off),r:Math.sin(yaw-off),jump:false,reload}}
   a.yield=null;a.probe=null;a.escape=0
  }
  return {yaw,pitch,weapon,f:a.escape>26?-1:a.escape<12?1:0,r:a.side,jump:a.escape===12&&!!p[6],duck:tuck,reload}
 }
 if(visible&&!blocked&&!use&&age>=0&&age<14&&age%4===0){
  const plan=planHE(a,b,s,e,range)
  if(plan&&!s.toss(a.id,'he')){
   a.throwAim=plan
   s.lastHE[a.team]=s.frame
  }
 }
 if(a.throwAim&&a.throwDelay>=36){
  const d=a.throwAim.yaw-a.yaw
  const turn=Math.atan2(Math.sin(d),Math.cos(d))
  a.turn=0
  return {weapon,yaw:a.yaw+Math.max(-.06,Math.min(.06,turn)),pitch:a.pitch+Math.max(-.04,Math.min(.04,a.throwAim.pitch-a.pitch)),f:0,r:0}
 }
 a.throwAim=null
 const ready=!a.burstLeft&&(!a.trigger||spec?.fullAuto&&!a.modes[spec.id])
 // Jump the low wall at the T spawn drop before losing run speed.
 const vault=dust&&moving&&p[6]&&p[0]>-495&&p[0]<-140&&p[1]>-728&&p[1]<-649&&Math.sin(route)>.45
 const way=charge?Math.atan2(delta[1],delta[0]):route
 const settled=range<320||Math.hypot(p[3],p[4])<95
 return {yaw,pitch,weapon,zoom:visible&&spec?.group==='Snipers',f:moving?Math.cos(yaw-way):0,r:moving?Math.sin(yaw-way):strafe,reload,use,duck:tuck,fire:visible&&!blocked&&(spec||range<75)&&settled&&ready&&!use&&onTarget&&age>=0&&burst,jump:vault||!onRamp&&dist(p,goal)>35&&!use&&!visible&&s.frame%90===0&&Math.hypot(p[3],p[4])<50}
}
function obscured(m,e,d){
 return m.effects.some(o=>{
  if(o.kind!=='smoke')return false
  const t=Math.max(0,Math.min(1,d.reduce((r,x,j)=>r+x*(o.p[j]-e[j]),0)/(d.reduce((r,x)=>r+x*x,0)||1)))
  return dist(o.p,e.map((v,j)=>v+d[j]*t))<152
 })
}
// How hard a body is thrown: everything that struck it in the same tick adds up.
// Numbers measured from the original game, in its units of mass times speed.
const shoves=new WeakMap(),shoveScale=10,headShove=1.3,knifeShove=3000
const blastShove=damage=>1.5*Math.min(30000,300*damage)
function shove(m,b,dir,force,region,bone){
 const old=shoves.get(b),v=dir.map((x,j)=>x*force+(old?.frame===m.frame?old.v[j]:0)),total=Math.hypot(...v)
 shoves.set(b,{frame:m.frame,v,force:total,dir:v.map(x=>x/(total||1)),region,bone})
}
function kill(m,a,b,weapon,head=false,through=false){
 b.prime=null
 if(m.physics){
  const yaw=a===b?b.yaw:Math.atan2(b.p[1]-a.p[1],b.p[0]-a.p[0])
  m.physics.fall(b,joints(b,m.frame,w),[Math.cos(yaw),Math.sin(yaw)],w,shoves.get(b)?.frame===m.frame?shoves.get(b):undefined)
 }
 onDeath(m,w,b)
 b.deaths++
 if(a!==b){a.kills++;credit(a,300)}
 if(foes(m,a,b))m.onKill?.(a.id,weapon)
 m.feed.push({from:a.id,to:b.id,weapon,head,through,frame:m.frame})
 m.mode?.death?.({...m.feed.at(-1)})
}
// Contact against a movable hull can cancel all horizontal velocity.
// Use intended movement so a stationary player can still nudge it aside.
function nudge(m,a,i){
 if(!m.physics||!a.p[6]||!(i.f||i.r)||m.frame%4!==a.id%4)return
 const [x,y,z]=a.p,co=Math.cos(a.yaw),si=Math.sin(a.yaw)
 const forward=i.f||0,right=i.r||0,len=Math.hypot(forward,right)
 const ux=(co*forward+si*right)/len,uy=(si*forward-co*right)/len
 for(const angle of [0,.72,-.72]){
  const dx=26*(ux*Math.cos(angle)-uy*Math.sin(angle)),dy=26*(uy*Math.cos(angle)+ux*Math.sin(angle))
  let up=19,t=w.trace(x,y,z+up,dx,dy,0,0)
  // A box may end just under that, and still be too high to step on.
  if(t===1&&map.movers)t=w.trace(x,y,z+(up=17),dx,dy,0,0)
  if(t<=0||t>=1)continue
  const point=[x+t*dx,y+t*dy,z+up],id=hulls.at(point)
  if(id==null)continue
  const nx=-w.hitNormal(0),ny=-w.hitNormal(1),into=ux*nx+uy*ny
  if(into<.25)continue
  // Enough to get something heavier moving against the grip of the floor. Hostages who are held up put their back into it.
  if(!hung.has(id))m.physics.strike(id,point,[nx,ny,.06],Math.max(i.walk?340:790,(i.walk?14:36)*(masses.get(id)||0))*into*(1+Math.min(4,a.held||0)*.5))
  return
 }
}
const masses=new Map(map.movers?.map(m=>[m[0],m[2]])),hung=new Map(map.hung),fragile=new Map(map.fragile?.map(([id,hp])=>[id,hp]))
// Pictures, the television and the like stay on the wall until something hits them hard enough.
const hangs=(m,id,force)=>hung.has(id)&&!m.debris[id]&&force<=hung.get(id)
// Cardboard, crockery and screens break. True once this one has.
function bruise(m,id,amount){
 if(!fragile.has(id))return false
 const left=(m.worn[id]??fragile.get(id))-amount
 m.worn[id]=left
 if(left>0)return false
 // Out of the way like any prop a mode hides. Browsers see that and show the pieces.
 if(!m.physics?.handle(m,'hide',id)){const [,x,y]=map.props[id];m.debris[id]=[x,y,-9000,0,0,0,0,0]}
 return true
}
function smash(m,k){m.broken|=1<<k}
function smashAlong(m,a,b,wide){for(let k;(k=paneBetween(map,m.broken,a,b,wide))>=0;)smash(m,k)}
// The garage gate opens for whoever first comes near it. Soda machines sell a can at a time.
const overlaps=(p,b)=>p[0]+16>b[0]&&p[0]-16<b[3]&&p[1]+16>b[1]&&p[1]-16<b[4]&&p[2]+p[7]>b[2]&&p[2]<b[5]
function touch(m,a,i){
 if(m.gate==null&&map.gate?.near.some(b=>overlaps(a.p,b)))m.gate=m.frame
 const pressed=i.use&&!a.pressing;a.pressing=!!i.use
 if(m.hostages&&a.team){
  const h=reachable(m,a,openTo)
  if(h&&pressed)return lead(m,a,h)
  if(h&&h.leader!==a.id)a.prompt='LEAD HOSTAGE'
 }
 if(!pressed||!m.physics)return
 for(const [k,[x,y,z,cx,cy,cz,cans]] of (map.soda||[]).entries()){
  const e=eye(a.p),d=[x-e[0],y-e[1],z-e[2]],far=Math.hypot(...d),c=Math.cos(a.pitch)
  if(far>96||(d[0]*Math.cos(a.yaw)*c+d[1]*Math.sin(a.yaw)*c+d[2]*Math.sin(a.pitch))/far<.8)continue
  const sold=m.sold[k]??=[0,-999]
  if(sold[0]>=cans.length||m.frame-sold[1]<210)continue
  m.physics.handle(m,'move',cans[sold[0]++],{at:[cx+8,cy,cz],velocity:[70,Math.sin(m.frame)*25,20],spin:[4,0,3]})
  sold[1]=m.frame
 }
}
const openTo=(a,b)=>w.trace(a.p[0],a.p[1],a.p[2]+50,b.p[0]-a.p[0],b.p[1]-a.p[1],b.p[2]-a.p[2],0)===1
// Whether the way ahead is too low to stand in, but not to crouch through.
const low=(p,yaw)=>{const x=Math.cos(yaw)*22,y=Math.sin(yaw)*22;return w.trace(p[0],p[1],p[2]+1,x,y,0,72)<1&&w.trace(p[0],p[1],p[2]+1,x,y,0,54)===1}
const hostageTools={map,waypoint,open:openTo,low,nudge,move:(p,i,h)=>move(p,i,h,[])}
// Hostages get hurt by whoever shoots or bombs them, and that costs.
function hurtHostage(m,a,h,weapon,amount,region,dir,force,head=false,through=false){
 const hp=h.hp
 damage(h,amount,region,1)
 if(h.hp<hp)h.hurtFrame=m.frame
 shove(m,h,dir,force,region)
 if(h.hp)return
 h.leader=null
 m.physics?.fall(h,joints(h,m.frame,w),dir,w,shoves.get(h))
 punish(a)
 m.feed.push({from:a.id,to:h.id,weapon,head,through,frame:m.frame})
}
// The small junk props can be displaced without blocking a player's hull.
function pushProps(m,p,blast=false){
 if(blast)m.physics?.blast(p,w)
 if(!blast&&Math.abs(p[3])+Math.abs(p[4])<45)return
 for(let k=0;k<map.loose.length;k++){
  const item=map.loose[k],id=item[0],r=item[4],obj=m.debris[id]
  if(!blast&&hung.has(id)&&!obj)continue
  const x=obj?obj[0]:item[1],dx=x-p[0],reach=blast?300:r+16
  if(Math.abs(dx)>reach)continue
  const y=obj?obj[1]:item[2],dy=y-p[1],z=obj?obj[2]:item[3],dz=z-p[2]
  if(Math.abs(dy)>reach||(!blast&&(dz< -r||dz>p[7]+r)))continue
  const distance=Math.hypot(dx,dy,blast?dz:0)
  if(distance>reach||distance<.01)continue
  const nx=dx/distance,ny=dy/distance
  let speed
  if(blast){
   if(w.trace(...p,dx,dy,dz,0)<.98)continue
   if(bruise(m,id,98*Math.exp(-4.5*(distance/384)**2))||hangs(m,id,5500*(1-distance/reach)))continue
   speed=460*(1-distance/reach)
  }else{
   speed=(p[3]-(obj?.[3]||0))*nx+(p[4]-(obj?.[4]||0))*ny
   if(speed<35)continue
  }
  const o=obj||(m.debris[id]=[x,y,z,0,0,0,0,r])
  o[3]+=speed*nx;o[4]+=speed*ny
  o[5]=Math.max(o[5],speed*(blast?.55:.23))
 }
}
function grenadeBodies(m,owner){
 w.clearBodies()
 for(const b of m.players){
  if(!b.hp||b.id===owner)continue
  const p=b.p
  w.body(p[0],p[1],p[2],p[7])
 }
}
const reach=(a,b)=>w.trace(...a,b[0]-a[0],b[1]-a[1],b[2]-a[2],0)
// A grenade goes through a window and loses more than half of its speed.
function passGlass(m,g){
 if(map.glass&&paneBetween(map,m.broken,g.p,g.p.map((x,j)=>x+g.v[j]/60),2)>=0){
  smashAlong(m,g.p,g.p.map((x,j)=>x+g.v[j]/60),2);g.v=g.v.map(v=>v*.4)
 }
}
function fly(m,g){
 grenadeBodies(m,g.owner)
 passGlass(m,g)
 const hit=step(g,w,undefined,m.mix.grenades)
 if(hit&&Math.hypot(...hit.before.map((x,j)=>x-g.v[j]))>95)g.bounced=m.frame
}
// What an explosion does to windows and to the bigger things that break.
function shatter(m,at,power=1){
 for(const [k,[,...b]] of (map.glass||[]).entries()){
  const d=[0,1,2].map(j=>(b[j]+b[j+3])/2-at[j]),far=Math.hypot(...d)
  if(far<300&&w.trace(...at,...d,0)>.97)smash(m,k)
 }
 for(const id of masses.keys())if(fragile.has(id)){
  const o=m.debris[id]??map.props[id].slice(1),d=[0,1,2].map(j=>o[j]-at[j]+(j===2?8:0)),far=Math.hypot(...d)
  if(far<330&&w.trace(...at,...d,0)*far>=far-32)bruise(m,id,98*power*Math.exp(-4.5*(far/384)**2))
 }
}
// Everything an HE grenade does, for grenades and for modes.
function explode(m,at,owner,power=1){
 pushProps(m,at,true)
 shatter(m,at,power)
 if(m.mode?.hit)for(const {id,at:to} of m.physics?.handle?.(m,'list')??[]){
  const d=to.map((x,j)=>x-at[j]),far=Math.hypot(...d)
  if(far<330&&w.trace(...at,...d,0)*far>=far-32)m.mode.hit({prop:id,from:owner.id,weapon:'he',amount:98*power*Math.exp(-4.5*(far/384)**2),at:to})
 }
 for(const h of m.hostages||[])if(waiting(h)){
  const e=eye(h.p),amount=heDamage(at,{p:[e[0],e[1],e[2]-h.p[7]+8],eyes:h.p[7]-8,yaw:h.yaw,pitch:0},reach,m)*power
  const d=[h.p[0]-at[0],h.p[1]-at[1],h.p[2]+36-at[2]],len=Math.hypot(...d)||1
  if(amount>=1)hurtHostage(m,owner,h,'he',amount,'chest',d.map(x=>x/len),blastShove(amount))
 }
 for(const b of m.players){
  if(m.result)break
  if(!b.hp||b!==owner&&!foes(m,owner,b))continue
  const e=eye(b.p),body={p:[e[0],e[1],e[2]-b.p[7]+8],eyes:b.p[7]-8,yaw:b.yaw,pitch:b.pitch}
  const amount=heDamage(at,body,reach,m)*power
  if(amount>=1){
   const d=body.p.map((x,j)=>x+(j===2?36:0)-at[j]),len=Math.hypot(...d)||1
   shove(m,b,d.map(x=>x/len),blastShove(amount),'waist')
   hurt(m,owner,b,'he',amount,'blast',heArmorRatio(m))
  }
  if(!b.hp)kill(m,owner,b,'he')
 }
}
// The bomb goes off. It spares nobody near it, on either side or behind a wall.
function detonate(m){
 const at=m.bomb
 pushProps(m,at,true)
 for(const b of m.players){
  if(!b.hp)continue
  const e=eye(b.p),amount=bombDamage(at,{p:[e[0],e[1],e[2]-b.p[7]+8],eyes:b.p[7]-8})
  if(amount<1)continue
  const d=[b.p[0]-at[0],b.p[1]-at[1],b.p[2]+36-at[2]],len=Math.hypot(...d)||1
  shove(m,b,d.map(x=>x/len),blastShove(amount),'waist')
  hurt(m,b,b,'c4',amount,'blast',heArmorRatio(m))
  if(!b.hp)kill(m,b,b,'c4')
 }
 m.effects.push({kind:'he',p:at.slice(),start:m.frame,life:60,size:5})
}
function advanceGrenades(m){
 m.effects=m.effects.filter(g=>--g.life>0)
 m.thrown=m.thrown.filter(g=>{
  if(m.result)return false
  if(m.physics){grenadeBodies(m,g.owner);passGlass(m,g);m.physics.projectile(g,w,m.frame,m.mix.grenades)}
  else fly(m,g)
  if(--g.fuse>0)return true
  if(g.kind==='smoke'){
   // The cloud forms once the canister lies still. Bound the wait on bad terrain.
   if(Math.hypot(...g.v)>.1&&m.frame-g.born<600){g.fuse=LOOK;return true}
   const floor=w.trace(...g.p,0,0,-42,0)
   g.p[2]+=floor<1?42-42*floor:0
  }
  m.effects.push({kind:g.kind,p:g.p,start:m.frame,life:g.kind==='smoke'?SMOKE:24})
  const owner=m.players[g.owner]
  if(g.kind==='he')explode(m,g.p,owner)
  for(const b of m.players){
   if(m.result)break
   if(!b.hp||g.kind!=='flash')continue
   const e=eye(b.p),body={p:[e[0],e[1],e[2]-b.p[7]+8],eyes:b.p[7]-8,yaw:b.yaw,pitch:b.pitch}
   b.blind=Math.max(b.blind,Math.round(flashTime(g.p,body,reach,m)*60))
  }
  return false
 })
}
// What cost a player health in this life, for the summary after dying: one row for each opponent,
// and one each for falls and the bomb.
function suffered(b,source,weapon,lost,head,through){
 const row=(b.taken??={})[source]??={damage:0,hits:0,weapons:[]}
 row.damage+=lost;row.hits++
 if(!row.weapons.includes(weapon))row.weapons.push(weapon)
 if(head)row.head=(row.head||0)+1
 if(through)row.through=(row.through||0)+1
}
function hurt(m,a,b,weapon,amount,region,ratio,through=false,shell,blindly=false){
 if(m.mode?.scale){
  amount=m.mode.scale(a.id,b.id,weapon,region,amount,through)
  if(!amount)return false
 }
 const hp=b.hp,covered=b.armor>0&&(region!=='head'||b.helmet)
 const carry=shell&&(shell.remainders[b.id]??={hp:0,raw:0})
 damage(b,amount,region,ratio,carry)
 if(hp>b.hp&&region!=='fall'){
  // All pellets of one shell slow the victim once.
  if(!carry?.slowed)tag(b,shop[weapon]?.group,hp-b.hp,region)
  if(carry)carry.slowed=true
  flinch(b,region,covered,amount,(Math.imul(m.frame*31+b.id,0x9e3779b1)>>>0)/4294967296)
 }
 if(hp>b.hp&&!blindly)b.struckFrame=m.frame
 if(hp>b.hp)suffered(b,weapon==='c4'?'c4':a.id,weapon,hp-b.hp,region==='head',through)
 if(!foes(m,a,b)||hp<=b.hp)return
 const row=a.dealt[b.id]??={damage:0,hits:0}
 if(shell){
  if(!blindly)shell.damage+=hp-b.hp
  amount+=carry.raw
  carry.raw=amount-Math.floor(amount+1e-10)
 }
 const saved=Math.min(hp,Math.floor(amount+1e-10))-(hp-b.hp)
 if(saved>0)row.saved=(row.saved||0)+saved
 if(through)row.through=(row.through||0)+1
 row.damage+=hp-b.hp
 row.hits++
}
function nextShot(a,gun,frame){
 if(a.burstLeft){
  if(gun.id==='famas'){
   // 75 ms between rounds, 550 ms between burst starts.
   return --a.burstLeft?(frame===a.burstStart?5:4):a.burstStart+33-frame
  }
  return --a.burstLeft?3:a.burstStart+30-frame
 }
 // Carry fractional ticks through consecutive shots instead of rounding
 // every 90 ms interval down to five ticks (720 rounds/minute).
 const ticks=cycleTicks(a,gun)
 const exact=ticks+(a.nextFrame===frame&&a.firedCode===gun.id?a.cycleError:0)
 const delay=Math.round(exact)
 a.nextFrame=frame+delay
 a.cycleError=exact-delay
 return delay
}
function shoot(m,a,gun,pellet,seenFrame,zoomed,shell){
 const e=eye(a.p)
 const melee=gun.id==='knife',speed=gun.custom?.bulletSpeed
 const seed=(m.spreadSeed||0)^Math.imul(m.round,0x9e3779b1)^Math.imul(a.id+1,0x85ebca6b)^Math.imul(a.shots,0xc2b2ae35)
 const [right,up]=melee?[0,0]:shotOffset(a,gun,zoomed,seed,pellet)
 const pitch=Math.min(1.54,a.pitch+a.recoil),yaw=a.yaw+a.drift
 const c=Math.cos(pitch),s=Math.sin(pitch),u=Math.cos(yaw),v=Math.sin(yaw)
 const len=Math.hypot(1,right,up)
 const dir=[(u*(c-up*s)-v*right)/len,(v*(c-up*s)+u*right)/len,(s+up*c)/len]
 const range=melee?(a.stab?32:48):gun.range
 if(speed)launchBullet(m,a,gun,e,dir,range,speed,shell)
 else land(m,a,gun,e,dir,{range,seenFrame,shell})
}
// What a bullet meets on its way from `e`. All of the way at once, or for one that takes its time only
// the stretch `from`..`to`: then `as` holds the shooter's gun as it was. True once the bullet is gone.
function land(m,a,gun,e,dir,{range,seenFrame,shell,from=0,to=range,as=a,flight}){
 const melee=gun.id==='knife',flying=as!==a,start=from?e.map((v,j)=>v+dir[j]*from):e
 let nearest=Math.min(range,to),victim,region,bone
 for(const b of m.players){
  if(!b.hp||!foes(m,a,b))continue
  // Nobody is this far from their feet.
  if(flying&&farOff(start,dir,nearest-from,b.p))continue
  const pose=melee||flying?b:historical(m,b,seenFrame)
  const hit=intersectRig(start,dir,joints(pose,pose===b?m.frame:pose.frame,w),melee?7:0)
  if(hit.range+from<nearest){nearest=hit.range+from;victim=b;region=hit.region;bone=hit.bone}
 }
 for(const h of m.hostages||[])if(waiting(h)&&!(flying&&farOff(start,dir,nearest-from,h.p))){
  const hit=intersectRig(start,dir,joints(h,m.frame,w),melee?7:0)
  if(hit.range+from<nearest){nearest=hit.range+from;victim=h;region=hit.region;bone=hit.bone}
 }
 // Walls are measured from the muzzle, so a slow bullet loses as much in them as a fast one.
 if(flying&&!victim)nearest=range
 let f=w.trace(...e,...dir.map(v=>v*nearest),0),path,normal,expired=false
 const propHit=(prop,at,far)=>m.mode?.hit?.({prop,from:a.id,weapon:gun.id,at,
  amount:melee?a.stab?65:a.slashDamage:hitDamage(gun,'chest',far,as,path)})
 const propDamage=(far,way=path)=>melee?a.stab?65:a.slashDamage:hitDamage(gun,'chest',far,as,way)
 function mark(distance,n,through=false){
  const pos=e.map((v,j)=>Math.round((v+dir[j]*distance)*16)/16)
  m.impacts.push([++m.mark,m.frame,a.id,+melee,...pos,...n.map(v=>Math.round(v*1000)/1000)])
  // A bullet that goes through one side of a prop has hit it all the same.
  if(m.physics&&(!through||map.movers&&n.reduce((s,v,j)=>s+v*dir[j],0)<0)){
   const id=hulls.at(pos)
   if(id!=null){
    const impulse=melee?390:ammunition[gun.id].force
    if(!hangs(m,id,impulse))m.physics.strike(id,pos,dir,impulse)
    propHit(id,pos,distance)
    bruise(m,id,propDamage(distance,through?null:path))
    m.impacts.at(-1)[13]=id
   }
  }
  if(m.impacts.length>48)m.impacts.shift()
 }
 if(f>0&&f<1&&!melee&&weaponProfile(as,gun).penetration>0){
  path=penetrate(e,dir,nearest,gun,as,flight)
  for(const [distance,...n] of path.holes)if(!flying||distance>from&&distance<=to)mark(distance,n,true)
  expired=path.expired
  normal=path.normal;f=path.stop/nearest
 }
 if(flying&&f*nearest<from-1){
  // Something moved into the way it has already come. Look ahead from here instead.
  const left=nearest-from,ahead=w.trace(...start,...dir.map(v=>v*left),0)
  f=ahead<1?(from+ahead*left)/nearest:1;expired=false
  normal=ahead<1?[0,1,2].map(j=>w.hitNormal(j)):undefined
 }
 // It does not get as far as that yet.
 const later=flying&&(!victim||f<1)&&f*nearest>to,end=later?to:nearest*f
 if(map.glass){const to=e.map((v,j)=>v+dir[j]*(end+1));smashAlong(m,start,to,0)}
 // Small props receive impulse without shielding a player behind a tin can.
 for(const [id,x,y,z,r] of map.loose||[]){
  const obj=m.debris[id],cx=(obj?.[0]??x)-e[0],cy=(obj?.[1]??y)-e[1],cz=(obj?.[2]??z)-e[2]
  const along=cx*dir[0]+cy*dir[1]+cz*dir[2]
  if(along<from||along>end||cx*cx+cy*cy+cz*cz-along*along>r*r)continue
  // Keep light debris controllable while preserving projectile differences.
  propHit(+id,[cx+e[0],cy+e[1],cz+e[2]],along)
  if(bruise(m,id,propDamage(along))||hangs(m,id,melee?390:ammunition[gun.id].force))continue
  const speed=Math.min(520,(melee?390:ammunition[gun.id].force)*.7/Math.max(4,r))
  m.debris[id]=[cx+e[0],cy+e[1],cz+e[2],speed*dir[0],speed*dir[1],115+speed*dir[2]*.4,0,r]
 }
 if(later)return false
 if(!victim||f<1){
  if(!expired&&f>0&&f<1)mark(f*nearest,normal||e.map((_,j)=>w.hitNormal(j)))
  return true
 }
 const head=!melee&&region==='head',through=!!path?.holes.length
 if(victim.unarmed){
  hurtHostage(m,a,victim,gun.id,hitDamage(gun,region,nearest,as,path),region,dir,melee?knifeShove:ammunition[gun.id].force*shoveScale,head,through)
  m.impacts.push([++m.mark,m.frame,a.id,+melee,...e.map((v,j)=>Math.round((v+dir[j]*nearest)*16)/16),...dir.map(v=>Math.round(-v*1000)/1000),victim.id,+head,0])
  if(m.impacts.length>48)m.impacts.shift()
  return true
 }
 // Whoever shoots through a wall or smoke is not told that they hit: it would give the place away.
 const blindly=through||obscured(m,e,dir.map(v=>v*nearest))
 const dx=victim.p[0]-a.p[0],dy=victim.p[1]-a.p[1]
 const behind=melee&&dx*Math.cos(victim.yaw)+dy*Math.sin(victim.yaw)>.475*Math.hypot(dx,dy)
 const armor=victim.armor
 const amount=behind?(a.stab?blend(195,180,m.mix.damage):blend(a.slashDamage,90,m.mix.damage)):hitDamage(gun,region,nearest,as,path)
 shove(m,victim,dir,melee?knifeShove:ammunition[gun.id].force*shoveScale*(head?headShove:1),region,bone)
 if(hurt(m,a,victim,gun.id,amount,melee?'melee':region,melee?1.7:armorRatio(as,gun),through,shell,blindly)===false)return true
 // Extend the wall impact format with victim, headshot and armor contact.
 const last=m.impacts.at(-1)
 if(last?.[1]!==m.frame||last[2]!==a.id||last[10]!==victim.id){
  const pos=e.map((v,j)=>Math.round((v+dir[j]*nearest)*16)/16)
  m.impacts.push([++m.mark,m.frame,a.id,+melee,...pos,...dir.map(v=>Math.round(-v*1000)/1000),victim.id,+head,+(armor>victim.armor)])
  if(blindly)m.impacts.at(-1)[14]=1
  if(m.impacts.length>48)m.impacts.shift()
 }
 if(!blindly)a.hits++
 if(!victim.hp)kill(m,a,victim,gun.id,head,through)
 return true
}
function farOff(from,dir,length,p){
 const to=[p[0]-from[0],p[1]-from[1],p[2]+36-from[2]],along=Math.max(0,Math.min(length,to.reduce((s,v,j)=>s+v*dir[j],0)))
 return to.reduce((s,v,j)=>s+(v-dir[j]*along)**2,0)>120**2
}
// Bullets that take time to arrive, for guns with a `bulletSpeed` (public/arms.js). They fly straight.
const mostBullets=256
function launchBullet(m,a,gun,e,dir,range,speed,shell){
 let f=w.trace(...e,...dir.map(v=>v*range),0),far=f*range
 const flight={}
 const as={id:a.id,mix:a.mix,guns:a.guns,suppressed:{...a.suppressed},modes:{...a.modes},scoped:a.scoped}
 if(f>0&&f<1&&weaponProfile(as,gun).penetration>0)far=penetrate(e,dir,range,gun,as,flight).stop
 const id=m.lastBullet=(m.lastBullet||0)+1,round=(v,n)=>Math.round(v*n)/n
 // Browsers work out the rest of the way by themselves, up to where the first thing stops it.
 const record=[id,a.id,m.frame,...e.map(v=>round(v,16)),...dir.map(v=>round(v,1e5)),speed,Math.round(far)]
 const b={id,record,gun,e,dir,as,range,speed,shell,flight,at:0}
 if(flyOn(m,b))return
 m.bullets??=[]
 if(m.bullets.length>=mostBullets)m.bullets.shift()
 m.bullets.push(b)
}
// One tick of the way. True once it is over.
function flyOn(m,b){
 const a=m.players[b.record[1]],{shell}=b,hits=a.hits,damage=shell?.damage,to=Math.min(b.range,b.at+b.speed/60)
 const over=land(m,a,b.gun,b.e,b.dir,{range:b.range,shell,from:b.at,to,as:b.as,flight:b.flight})
 b.at=to
 if(shell){
  shell.hits=(shell.hits||0)+a.hits-hits
  if(shell.damage>damage)a.shellHit={frame:m.frame,hits:shell.hits,damage:shell.damage}
 }
 return over||to>=b.range
}
function advanceBullets(m){
 for(const b of m.bullets||[])if(!m.result&&m.bullets.includes(b)&&flyOn(m,b)&&m.bullets)m.bullets=m.bullets.filter(o=>o!==b)
 if(m.result||!m.bullets?.length)m.bullets=undefined
}
// What a player points at: the nearest of wall, prop and player, for modes.
function look(m,id,reach){
 const a=m.players[id],from=eye(a.p),c=Math.cos(a.pitch),dir=[Math.cos(a.yaw)*c,Math.sin(a.yaw)*c,Math.sin(a.pitch)]
 const f=w.trace(...from,...dir.map(v=>v*reach),0),point=d=>from.map((v,j)=>v+dir[j]*d)
 let far=f*reach,normal=f<1?[0,1,2].map(j=>w.hitNormal(j)):null,prop=f<1?hulls.at(point(far))??undefined:undefined,player
 for(const [k,x,y,z,r] of map.loose||[]){
  const d=(m.debris[k]??[x,y,z]).slice(0,3).map((v,j)=>v-from[j]),along=d.reduce((s,v,j)=>s+v*dir[j],0)
  if(along>0&&along<far&&d.reduce((s,v)=>s+v*v,0)-along*along<=r*r){far=along;prop=+k;normal=null}
 }
 for(const b of m.players)if(b!==a&&b.hp){
  const hit=intersectRig(from,dir,joints(b,m.frame,w),0)
  if(hit.range<far){far=hit.range;player=b.id;prop=undefined;normal=null}
 }
 return {from,dir,at:point(far),distance:far,normal,prop,player}
}
export class Match{
 constructor(size=1,freeze=0,physics=null,factory=()=>null){
  Object.defineProperty(this,'physics',{get:()=>physics?.failed?null:physics})
  this.size=size;this.freeze=freeze;this.score=[0,0];this.round=0
  this.mode=bindMode(this,factory,{shop,map,respawn:id=>this.respawn(id),look:(id,reach)=>look(this,id,reach),
   bullets:{list:()=>(this.bullets||[]).map(b=>({id:b.id,from:b.as.id,weapon:b.gun.id,at:b.e.map((v,j)=>v+b.dir[j]*b.at),dir:[...b.dir],speed:b.speed})),
    remove:id=>{const n=this.bullets?.length;this.bullets=this.bullets?.filter(b=>b.id!==id);return this.bullets?.length!==n}},
   explode:(at,by,power)=>{syncCover(this);explode(this,at,this.players[by],power);this.effects.push({kind:'he',p:at,start:this.frame,life:24})}})
  this.mix=this.mode?.mix??stock
  this.guns=tune(this.mode?.weapons)
  this.reset()
 }
 respawn(id){
  const old=this.players[id]
  this.physics?.revive?.(id)
  const a={...spawn(old.team,this.round+Math.floor(id/2)),id,kills:old.kills,deaths:old.deaths,
    hits:old.hits,dealt:old.dealt,taken:{},roundShots:old.roundShots,style:old.style,paint:old.paint,spawnFrame:this.frame,game:old.game,mix:old.mix,guns:old.guns}
  a.turn=(old.turn||0)+a.yaw-old.yaw
  loadout(a,old)
  this.players[id]=a
  delete this.contacts[id]
  for(let t=0;t<80&&!a.p[6];t++)move(a.p,{yaw:a.yaw,pitch:0,f:0,r:0})
  return a
 }
 reset(){
  this.physics?.reset()
  if(this.score.includes(winsToMatch)){this.score=[0,0];this.players=[]}
  this.players=Array.from({length:this.size*2},(_,id)=>{
   const prev=this.players?.[id]
   const a={...spawn(id%2,this.round+Math.floor(id/2)),id,kills:prev?.kills||0,deaths:prev?.deaths||0,
    // What a bot wears comes from this: other skins and another crosshair every round.
    paint:prev?Math.imul(prev.paint^this.round,0x2c1b3c6d)>>>1:Math.floor(Math.random()*2**31),
    hits:0,dealt:{},taken:{},game:this.mode?.game==='csgo'?'csgo':undefined,mix:this.mix,guns:this.guns}
   loadout(a,prev)
   return a
  })
  this.routePlan=null
  this.contacts={}
  this.bullets=this.timeScale=undefined
  this.lastHE=[]
  this.orders=[]
  this.frame=0;this.time=120*60;this.bomb=null;this.result='';this.round++;this.feed=[];this.thrown=[];this.effects=[];this.debris={};this.broken=0;this.gate=undefined;this.worn={};this.sold=[];this.impacts=[];this.mark=0
  syncCover(this)
  // Map spawns are above the floor. Settle before prediction, firing or
  // landing penalties begin, using the same hull as regular movement.
  const idle={yaw:0,pitch:0,f:0,r:0}
  for(const a of this.players){
   for(let tick=0;tick<80&&!a.p[6];tick++)move(a.p,idle)
  }
  this.hostages=map.hostages&&!this.mode?.custom?placeHostages(map,hostageTools.move):undefined;this.saved=undefined
  if(this.hostages)this.time=rescueTime
  this.carrier=dust?2*((this.round-1)%this.size):null
  this.looseBomb=null;this.droppedBy=null;this.drops=[];this.itemId=0
  this.losses=this.score[0]+this.score[1]?this.losses:[0,0]
  for(const a of this.players)a.buy=this.mode?.locked?0:buyTime(this,a,map.zones)
  this.mode?.round()
 }
 // Text a player typed. True if the mode took it as a command.
 say(id,text){return !!this.mode?.say?.(this.players[id],text)}
 call(id,index){
  const a=this.players[id]
  if(!a?.hp||this.result||!Number.isInteger(index)||!calls[index]||!dust&&index<2||this.frame<(a.radioAt||0))return
  a.radioAt=this.frame+90
  if(!this.bomb&&[0,1,2,3,6,9,13].includes(index)){
   this.orders[a.team]={from:id,site:sites[index],until:Math.max(this.frame,this.freeze)+(index<2?2700:720)}
   for(const mate of this.players)if(mate.team===a.team){
    mate.dest=null;mate.leg=undefined;mate.rally=null
   }
  }
  const p=index===0?[1160,2470]:index===1?[-1536,2670]:a.p.slice(0,2)
  return {radio:index,from:id,p,location:location(a.p),round:this.round}
 }
 drop(id,code){return drop(this,w,this.players[id],code)}
 take(id,token){return recover(this,w,this.players[id],token)}
 buy(id,key){
  const a=this.players[id]
  if(this.mode?.locked)return 'Loadout locked'
  if(!a||!buyTime(this,a,map.zones))return 'Buy time ended or outside spawn'
  if(key==='auto'||key==='rebuy'){
   const options=a.team?['m4a1','famas','mp5','tmp']:['ak47','galil','mp5','mac10']
   const best=options.find(k=>gunOf(a,k).cost<=a.cash)
   const list=key==='rebuy'?a.rebuy:[!a.loadout[0]&&best,'helmet','vest','kit','he','flash','smoke']
   const cash=a.cash
   for(const k of list)if(k)purchase(a,k)
   if(cash===a.cash)return 'No available upgrades within budget'
   if(a.loadout[0]&&a.weapon===1){
    const pistol=[a.ammo,a.reserve]
    ;[a.ammo,a.reserve]=a.spare
    a.spare=pistol;a.weapon=0;a.reload=a.attach=a.burstLeft=0
    a.delay=Math.max(0,a.throwDelay-24)+drawTicks(a.loadout[0],a)
   }
   return ''
  }
  return purchase(a,key)
 }
 // Between the guns.
 swap(a,i){
  const slot=i.weapon??0
  if(!a.loadout[slot]||slot===a.weapon)return
  const old=[a.ammo,a.reserve]
  ;[a.ammo,a.reserve]=a.spare
  a.spare=old;a.weapon=slot;a.reload=a.heat=0;a.attach=0;a.burstLeft=0
  // A throw under way comes first.
  a.delay=Math.max(0,a.throwDelay-24)+drawTicks(a.loadout[slot],a)
 }
 // A gun just picked up stays in hand until the player's commands know about it.
 taking(a,i){
  if(a.handed==null)return i
  if(this.frame-a.handed>30||i.weapon===a.weapon&&!i.knife&&!i.c4&&!i.grenade){delete a.handed;return i}
  return {...i,weapon:a.weapon,knife:false,c4:false,grenade:undefined}
 }
 selectItem(a,i){
   if(a.throwDelay>24)return
   const held=a.selected
   a.selected=['he','flash','smoke'].includes(i.grenade)&&a.grenades[i.grenade]?i.grenade:undefined
   const wantsC4=!a.selected&&this.carrier===a.id&&!!i.c4
   const wantsKnife=!a.selected&&!wantsC4&&(!!i.knife||!a.loadout[a.weapon])
   if(wantsC4!==!!a.c4||wantsKnife!==!!a.knife){
    a.c4=wantsC4;a.knife=wantsKnife;a.reload=0;a.attach=0;a.burstLeft=0
    a.delay=Math.max(a.delay,drawTicks(wantsKnife?'knife':wantsC4?'c4':a.loadout[a.weapon],a))
   }else if(held&&!a.selected&&!wantsKnife&&!wantsC4)a.delay=Math.max(a.delay,drawTicks(a.loadout[a.weapon],a))
 }
 requestSecondary(id,code){
  const a=this.players[id]
  if(!a?.hp||this.result||a.knife||a.c4||a.progress||a.attach||a.reload||a.burstLeft||a.throwDelay>24)return
  if(code!==a.loadout[a.weapon]||!['m4a1','usp','famas','glock18'].includes(code))return
  if(!a.delay)return this.secondary(id)
  if(a.delay<=15)a.queuedMode=code
 }
 flushMode(a){
  const code=a.queuedMode
  if(!code)return
  if(code!==a.loadout[a.weapon]||a.knife||a.c4||a.throwDelay>24||a.reload||a.progress||a.attach||a.burstLeft)delete a.queuedMode
  else if(!a.delay){delete a.queuedMode;this.secondary(a.id)}
 }
 secondary(id){
  const a=this.players[id]
  if(!a?.hp||this.result||a.knife||a.c4||a.progress||a.attach||a.reload||a.delay||a.burstLeft)return
  const code=a.loadout[a.weapon]
  if(code==='famas'||code==='glock18'){
   a.modes[code]=!a.modes[code];a.delay=12
  }else this.suppress(id)
 }
 suppress(id){
  const a=this.players[id]
  if(!a?.hp||this.result||a.knife||a.c4||a.progress||a.attach||a.reload||a.delay||a.throwDelay>24)return
  const code=a.loadout[a.weapon]
  a.attach=silencerTime(code,a)
 }
 prime(id,key){
  const a=this.players[id]
  if(!a)return
  if(!key){a.prime=null;return}
  if(a.hp&&!a.prime&&!this.result&&this.frame>this.freeze&&!a.attach&&!a.throwDelay&&
     ['he','flash','smoke'].includes(key)&&a.grenades[key]){
   a.prime={key,start:this.frame}
   a.reload=a.burstLeft=0
  }
 }
 toss(id,key,short=false){
  const a=this.players[id]
  if(!a?.hp||this.result||this.frame<=this.freeze||a.attach||a.throwDelay||!['he','flash','smoke'].includes(key)||!a.grenades[key])return
  // Holding completes the pin pull, never the fuse. The throw still needs
  // six ticks to reach the release pose even after a long hold.
  const pull=pinTicks(a),held=a.prime?.key===key?Math.min(pull,this.frame-a.prime.start):0
  a.prime=null
  a.selected=undefined;a.c4=false;a.windup=0;a.grenades[key]--;a.throwDelay=pull+42-held;a.delay=pull+18-held+drawTicks(a.loadout[a.weapon]??'knife',a);a.thrownKind=key;a.shortThrow=short;a.reload=0;a.burstLeft=0
 }
 release(a){
  const id=a.id,key=a.thrownKind
  const {direction,velocity:v,reach,back,drop}=launch({yaw:a.yaw,pitch:a.pitch,short:a.shortThrow,velocity:a.p.slice(3,6)},this.mix.grenades)
  grenadeBodies(this,id)
  const origin=eye(a.p);origin[2]-=drop
  const clear=w.grenadeSweep(...origin,...direction.map(n=>reach*n))
  const p=origin.map((v,j)=>v+direction[j]*Math.max(0,reach*clear-back))
  this.thrown.push({p,v,born:this.frame,fuse:FUSE,owner:id,kind:key})
 }
 win(t,reason){
  if(this.result)return
  this.score[t]++
  this.thrown=[];this.bullets=undefined
  this.losses[t]=0
  for(const a of this.players){
   a.buy=a.progress=a.windup=a.burstLeft=a.reload=a.attach=a.throwDelay=0
   a.prompt='';a.pickup=a.prime=a.queuedMode=null
   credit(a,a.team===t?(this.bomb?3500:3250):1400+500*Math.min(4,this.losses[a.team]))
  }
  this.losses[1-t]++
  const final=this.score[t]===winsToMatch
  this.result=final?reason+' · Match won! Rematch in 8s':reason
  this.time=final?480:240
  this.mode?.end?.(t,this.result)
 }
 step(inputs){
  // Retain compact transition inputs, independent of renderer frame rate.
  // History keeps the immutable object even after the live blend finishes.
  const round=this.round
  for(const a of this.players){
   a.lastPoseCode=worldCode(a)
   a.lastReload=a.reload;a.lastShells=a.shells
   a.lastHealth=a.hp
  }
  this.simulate(inputs)
  if(this.round!==round)return
  if(!this.result)this.mode?.tick()
  for(const a of this.players){
   if(a.hp<a.lastHealth)a.hurtFrame=this.frame
   // Somebody who respawned this tick has no earlier pose to blend from.
   if(a.lastPoseCode===undefined)continue
   if(a.lastPoseCode!==worldCode(a)||!!a.lastReload!==!!a.reload){
    a.blendFrom={at:this.frame,code:a.lastPoseCode,reload:a.lastReload||0,shells:a.lastReload?a.lastShells:undefined}
   }else if(a.blendFrom&&this.frame-a.blendFrom.at>=8)a.blendFrom=undefined
  }
 }
 locomotion(a,i){
  const x0=a.p[0],y0=a.p[1]
  a.from=[x0,y0,a.p[2]]
  const airborne=!a.p[6]
  const impact=move(a.p,i,a,this.players,this.mode?.movement)
  if(airborne&&a.p[6])a.landedAt=this.frame
  if(a.p[6]){
   const distance=Math.hypot(a.p[0]-x0,a.p[1]-y0)
   const stride=strideLength(Math.hypot(a.p[3],a.p[4]),a.p[7])
   a.cycle=((a.cycle??a.id/6)+distance/stride)%1
  }
  return impact
 }
 simulate(inputs){
  if(!this.result&&inputs.some(Boolean))remember(this)
  this.frame++
  while(this.impacts.length&&this.impacts[0][1]<this.frame-10)this.impacts.shift()
  for(const a of this.players){
   if(!this.result&&!inputs[a.id]&&this.frame===Math.max(1,this.freeze)){
    if(!a.loadout[0])for(const code of botGuns(this,a))this.buy(a.id,code)
    // Prioritize one team kit. Extra kits come after armor so the entire
    // CT side does not start pistol rounds with $600 and no vest.
    const needsKit=a.team&&!this.players.some(b=>b.team===a.team&&b.kit)
    if(needsKit)this.buy(a.id,'kit')
    if(this.buy(a.id,'helmet'))this.buy(a.id,'vest')
    if(a.team&&!a.kit)this.buy(a.id,'kit')
    if(a.loadout[0])this.buy(a.id,'he')
   }
   a.buy=this.mode?.locked?0:buyTime(this,a,map.zones)
   if(a.hp&&this.frame<=this.freeze)checkPickup(this,w,a,!inputs[a.id])
   if(a.throwDelay)a.throwDelay--
   // Allow draw and suppressor animations to finish during the buy freeze.
   if(!this.result&&this.frame<=this.freeze){
    if(a.delay)a.delay--
    if(inputs[a.id])this.selectItem(a,inputs[a.id])
    this.flushMode(a)
    if(a.attach&&!--a.attach){
     const code=a.loadout[a.weapon]
     a.suppressed[code]=!a.suppressed[code]
    }
   }
   if(a.blind)a.blind--
   a.rest++
   const code=a.loadout[a.weapon]
   if(a.rest>(reset[code]??14))a.burst=0
   settle(a,1)
   cool(a,gunOf(a,code))
   recoverTag(a)
   recoverAccuracy(a,gunOf(a,code))
  }
  this.physics?.tick(this)
  if(!this.physics)advanceDrops(this,w)
  syncCover(this)
  if(this.result){
   // Let survivors finish moving, land safely and collect guns for the next round. No further
   // damage, AI decisions or objective changes can affect the settled one.
   for(const a of this.players){
    if(!a.hp)continue
    let i=turned(a,inputs[a.id]||{yaw:a.yaw,pitch:a.pitch})
    if(inputs[a.id])i=this.taking(a,i)
    a.yaw=i.yaw;a.pitch=i.pitch
    if(a.delay)a.delay--
    if(inputs[a.id]){this.swap(a,i);this.selectItem(a,i)}
    this.locomotion(a,i)
    if(!this.mode?.locked)checkPickup(this,w,a,!inputs[a.id])
   }
   this.effects=this.effects.filter(g=>--g.life>0)
   if(--this.time<=0)this.reset()
   return
  }
  if(this.frame<=this.freeze)return
  advanceGrenades(this)
  if(this.bullets)advanceBullets(this)
  if(this.result){this.thrown=[];return}
  if(!this.physics)for(const o of Object.values(this.debris)){
   if(!o[3]&&!o[4]&&!o[5])continue
   o[5]-=800/60
   const d=[o[3]/60,o[4]/60,o[5]/60],len=Math.hypot(...d)||1
   const ray=d.map(v=>v*(1+o[7]/len))
   const f=w.trace(o[0],o[1],o[2],...ray,0)
   for(let j=0;j<3;j++)o[j]+=d[j]*Math.max(0,f-(1-f)*o[7]/len)
   o[6]+=Math.hypot(d[0],d[1])/o[7]
   if(f<1){
    const n=[0,1,2].map(j=>w.hitNormal(j)),dot=n.reduce((v,x,j)=>v+x*o[j+3],0)
    for(let j=0;j<3;j++)o[j+3]=(o[j+3]-1.3*dot*n[j])*.64
    if(Math.hypot(o[3],o[4],o[5])<21)o[3]=o[4]=o[5]=0
   }
  }
  if(!this.mode?.custom&&!this.players.some(a=>a.hp&&a.team===1))return this.win(0,'T  /  Elimination')
  if(!this.mode?.custom&&!this.bomb&&!this.players.some(a=>a.hp&&!a.team))return this.win(1,'CT  /  Elimination')
  for(const a of this.players){
   if(!a.hp)continue
   const enemies=this.players.filter(b=>b.hp&&foes(this,a,b))
   enemies.sort((l,r)=>dist(l.p,a.p)-dist(r.p,a.p))
   if(!inputs[a.id]&&a.target!=null){
    const locked=enemies.findIndex(enemy=>enemy.id===a.target)
    if(locked>0&&dist(a.p,enemies[locked].p)<dist(a.p,enemies[0].p)*1.4+96)
     enemies.unshift(...enemies.splice(locked,1))
   }
   let i=inputs[a.id]
   if(!i){
    const visible=enemies.find(enemy=>canSee(a,enemy,this))
    const heard=!visible&&enemies.find(enemy=>{
     const range=dist(a.p,enemy.p)
     const shot=this.frame-enemy.fired<=3
     const quiet=enemy.knife||enemy.suppressed?.[enemy.firedCode]||enemy.firedCode==='tmp'
     return shot&&range<(quiet?310:1100)||range<410&&enemy.p[6]&&Math.hypot(enemy.p[3],enemy.p[4])>155
    })
    i=ai(a,visible||enemies[0]||this.players[1-a.team],this,!!visible,heard,inputs)
   }
   // A bot asks the hostages it comes across to follow.
   if(this.hostages&&a.team&&!inputs[a.id]&&this.frame%20===a.id){
    const h=reachable(this,a,openTo,-1)
    if(h&&h.leader==null)lead(this,a,h)
   }
   i=turned(a,i)
   if(inputs[a.id])i=this.taking(a,i)
   if(this.mode?.command)i=this.mode.command(a,i)
   if(a.preventFire){
    if(!i.fire)a.preventFire=false
    else i={...i,fire:false}
   }
   a.yaw=i.yaw;a.pitch=i.pitch
   if(a.delay)a.delay--
   this.swap(a,i)
   const gun=gunOf(a,a.loadout[a.weapon]),cap=gun?.cap
   if(!i.fire||a.trigger!==gun?.id)a.trigger=null
   this.selectItem(a,i)
   this.flushMode(a)
   a.sightAspect=i.aspect
   a.sightSlope=.754
   if(i.zoom&&!a.reload&&!a.knife&&!a.selected&&!a.c4){
    const zoom=scopes[gun?.id]
    if(zoom)a.sightSlope=Math.tan((zoom[+!!i.deepScope]??zoom[0])*Math.PI/360)*.75
   }
   a.deepScope=!!i.deepScope
   raiseScope(a,gun,!!i.zoom&&!a.reload&&!a.knife&&!a.selected&&!a.c4)
   const impact=this.locomotion(a,i)
   a.walking=!!i.walk
   // A real landing disturbs aim. Tiny curb and incline contacts do not.
   if(gun&&!a.knife&&!a.c4&&!a.selected)unsettle(a,gun,a.scoped,impact)
   if(impact>580){
    const loss=fallDamage(impact,this),before=a.hp
    a.hp=Math.max(0,a.hp-Math.floor(this.mode?.scale?.(a.id,a.id,'fall','fall',loss)??loss))
    if(a.hp<before)suffered(a,'fall','fall',before-a.hp)
    if(!a.hp){
     kill(this,a,a,'fall')
     if(this.result)return
     if(!this.mode?.custom&&!this.players.some(b=>b.hp&&b.team===a.team)&&(a.team||!this.bomb))
      return this.win(1-a.team,(a.team?'T':'CT')+'  /  Elimination')
     continue
    }
   }
   if(a.throwDelay===36)this.release(a)
   nudge(this,a,i)
   pushProps(this,a.p)
   // Bots put an elbow through a window that is in their way.
   if(map.glass&&!inputs[a.id]&&i.f&&this.frame%12===a.id){
    const e=eye(a.p),r=i.r||0,c=Math.cos(a.yaw)*i.f+Math.sin(a.yaw)*r,d=Math.sin(a.yaw)*i.f-Math.cos(a.yaw)*r,k=paneBetween(map,this.broken,e,[e[0]+30*c,e[1]+30*d,e[2]])
    if(k>=0)smash(this,k)
   }
   const throwing=a.throwDelay>24
   if(!a.knife||throwing)a.windup=0
   // A loaded shotgun can interrupt a tube reload once the action is ready.
   if(gun?.pellets>1&&a.reload&&a.ammo&&i.fire&&!a.delay)a.reload=0
   if(a.attach){
    if(!--a.attach)a.suppressed[gun.id]=!a.suppressed[gun.id]
   }else if(throwing||a.selected||a.c4)a.reload=0
   else if(a.knife){
    if(a.windup){
     if(!--a.windup){
      const hits=a.hits,mark=this.mark
      shoot(this,a,{id:'knife',damage:a.slashDamage},0)
      if(a.hits>hits||this.mark!==mark)a.delay+=6 // .1 s longer after a hit
     }
    }else if((i.fire||i.secondary)&&!a.delay&&(!i.secondary||a.rest>=30)){
     a.stab=!!i.secondary;a.shots++;a.fired=this.frame;a.firedCode='knife'
     // The first slash after a pause cuts deeper.
     a.slashDamage=a.stab?65:a.rest>48?blend(20,40,this.mix.damage):blend(15,25,this.mix.damage)
     a.windup=1
     a.rest=0;a.delay=a.stab?60:24
    }
   }else if(a.reload){
    if(gun.pellets>1){
     // One shell at the end of each insert, as many as fit or are left.
     const {shell,end}=tube(gun.id,a),left=--a.reload-end
     if(left>=0&&left%shell===0&&left<a.shells*shell&&a.reserve&&a.ammo<cap){a.ammo++;a.reserve--}
    }else if(--a.reload===refillAt(gun.id,a)){const n=Math.min(a.reserve,cap-a.ammo);a.ammo+=n;a.reserve-=n}
   }else if((i.reload||!a.ammo)&&a.reserve&&a.ammo<cap){
    a.shells=gun.pellets>1?Math.min(cap-a.ammo,a.reserve):undefined
    a.reload=reloadTicks(gun.id,a,a.shells);a.burstLeft=0
   }
   else if((a.burstLeft||i.fire&&!a.trigger)&&!a.delay&&a.ammo){
    if(i.fire&&(!gun.fullAuto||a.modes[gun.id]))a.trigger=gun.id
    if(a.modes[gun.id]&&!a.burstLeft){a.burstLeft=Math.min(3,a.ammo);a.burstStart=this.frame}
    a.ammo--;a.roundShots=(a.roundShots||0)+1;a.shots++;a.fired=this.frame;a.delay=nextShot(a,gun,this.frame);a.firedCode=gun.id
    const seen=i.seenFrame>=0?Math.max(i.seenFrame,this.frame-(i.rewindLimit||8)):undefined
    const shell=gun.pellets>1?{damage:0,remainders:[]}:null
    const hits=a.hits
    for(let j=0;j<gun.pellets&&!this.result;j++)shoot(this,a,gun,j,seen,i.zoom,shell)
    a.shellHit=shell?.damage?{frame:this.frame,hits:a.hits-hits,damage:shell.damage}:undefined
    recoil(a,gun,i.zoom,this.spreadSeed^Math.imul(this.round,7919)^Math.imul(a.id+1,65537)^a.shots)
   }
   if(this.result)return
   if(this.mode?.custom){touch(this,a,i);checkPickup(this,w,a,!inputs[a.id]);continue}
   const can=a.team?this.bomb&&dist(a.p,this.bomb)<80:this.carrier===a.id&&site(a.p)
   a.prompt=can?(a.team?'DEFUSE':'PLANT '+can):''
   const using=i.use&&!i.fire||a.c4&&i.fire
   a.progress=can&&!a.attach&&!throwing&&using&&!i.secondary&&a.p[6]?a.progress+1:0
   if(a.team&&a.progress===1){
    for(const mate of this.players){
     if(!mate.team&&mate.hp&&!inputs[mate.id]&&dist(mate.p,a.p)<320)mate.heardDefuse=this.frame
    }
   }
   if(a.progress){a.reload=a.burstLeft=0}
   touch(this,a,i)
   checkPickup(this,w,a,!inputs[a.id])
   if(a.progress>=(a.team?(a.kit?300:600):180)){
    if(a.team){credit(a,300);return this.win(1,'CT  /  Bomb defused')}
    credit(a,300)
    this.carrier=null;a.preventFire=!!i.fire;a.c4=false;a.prompt=''
    this.bomb=a.p.slice(0,3);this.time=2400;a.progress=0
   }
   if(!enemies.some(b=>b.hp)&&(!this.bomb||!a.team))return this.win(a.team,(a.team?'CT':'T')+'  /  Elimination')
  }
  if(this.hostages){
   stepHostages(this,hostageTools)
   for(const h of this.hostages)if(waiting(h)&&h.leader!=null){
    if(this.gate==null&&map.gate?.near.some(b=>overlaps(h.p,b)))this.gate=this.frame
    if(h.going&&this.frame%12===0)smashAlong(this,eye(h.p),[h.p[0]+30*Math.cos(h.yaw),h.p[1]+30*Math.sin(h.yaw),eye(h.p)[2]],0)
   }
   if(allSaved(this))return this.win(1,'CT  /  Hostages rescued')
  }
  updateRadar(this)
  if(--this.time<=0&&!this.mode?.timeout()){
   if(this.bomb)detonate(this)
   this.win(this.bomb||this.hostages?0:1,this.bomb?'T  /  Detonation':this.hostages?'T  /  Hostages not rescued':'CT  /  Time expired')
  }
 }
}
