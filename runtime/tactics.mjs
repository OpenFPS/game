// Where bots go on the maps without a bomb. Coordinates are walkable spots.
import {mapName,map} from './arena.mjs'
import {waiting} from './hostages.mjs'
const plans={office:{
 // Ways in for the attackers, each a few stops long. The last stop is in one of the two rooms.
 attack:[
  [[-1100,650,-300],[-600,600,-156],[-250,100,-156],[650,100,-156],[1000,960,-156],[1720,740,-156]],
  [[-1150,-600,-300],[-250,-500,-156],[650,-500,-156],[960,-200,-156],[1720,740,-156]],
  [[300,-1900,-330],[430,-1200,-280],[960,-700,-156],[1450,-500,-156],[2010,-300,-156]],
  [[300,-1900,-330],[1000,-1500,-320],[960,-700,-156],[1450,-500,-156],[2010,-300,-156]]],
 // Doorways and corridors for the defenders, and the place each one watches.
 cutoff:[[-1100,650,-300],[-1150,-600,-300],[-600,600,-156],[300,-1900,-330]],
 guard:[[1640,560,-156],[1850,-420,-156],[960,-420,-156],[1000,960,-156],[1230,180,-156],[660,150,-156],[1400,-560,-156],[640,-450,-156]]
}}
const flat=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const middle=b=>[(b[0]+b[3])/2,(b[1]+b[4])/2,b[2]]
const led=(a,s)=>s.hostages?.some(h=>h.leader===a.id)
// Whoever has hostages behind them brings them home instead of chasing somebody.
export const escorting=(a,s)=>!!a.team&&led(a,s)
export function pursue(a,s,{site,viaMid,defense,guardOffset}){
 const {attack,guard,cutoff}=plans[mapName],pair=Math.floor(a.id/2)
 if(a.team){
  const free=s.hostages?.filter(h=>waiting(h)&&h.leader==null)??[]
  const close=free.map(h=>[flat(a.p,h.p),h]).sort((x,y)=>x[0]-y[0])[0]
  if(led(a,s)&&!(close?.[0]<450)){
   a.home??=map.rescue.map(middle).sort((x,y)=>flat(a.p,x)-flat(a.p,y))[0]
   return a.home
  }
  // Within a room or two of them: go and get them. Afterwards stay with whoever leads them.
  if(close&&(close[0]<750||a.searched||a.home)){if(a.seeks!==close[1]||!a.spot){a.seeks=close[1];a.spot=close[1].p.slice(0,3)}return a.spot}
  const boss=!free.length&&s.players[s.hostages?.find(h=>waiting(h)&&h.leader!=null)?.leader]
  if(boss&&boss!==a){if(!a.rally||flat(a.rally,boss.p)>90)a.rally=boss.p.slice(0,3);return a.rally}
  // Two groups, on routes that change every round.
  const way=attack[(site*2+Number(viaMid)+(pair%2)*(1+defense))%attack.length]
  a.leg??=0
  while(a.leg<way.length-1&&flat(a.p,way[a.leg])<110)a.leg++
  if(a.leg===way.length-1&&flat(a.p,way[a.leg])<110)a.searched=true
  return way[a.leg]
 }
 // Once a hostage has been taken, half of them head for the ways out.
 if(pair%2===0&&s.hostages?.some(h=>h.led&&waiting(h)))return cutoff[(guardOffset+pair)%cutoff.length]
 // Everybody holds another place, and half of them move on now and then.
 const turn=pair%2?Math.floor(s.frame/1500):0
 return guard[(guardOffset+pair*3+turn)%guard.length]
}
