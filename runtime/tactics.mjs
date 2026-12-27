// Where bots go on the maps without a bomb. Coordinates are walkable spots.
import {mapName} from './arena.mjs'
const plans={office:{
 // Ways in for the attackers, each a few stops long. The last stop is in one of the two rooms.
 attack:[
  [[-1100,650,-300],[-600,600,-156],[-250,100,-156],[650,100,-156],[1000,960,-156],[1720,740,-156]],
  [[-1150,-600,-300],[-250,-500,-156],[650,-500,-156],[960,-200,-156],[1720,740,-156]],
  [[300,-1900,-330],[430,-1200,-280],[960,-700,-156],[1450,-500,-156],[2010,-300,-156]],
  [[300,-1900,-330],[1000,-1500,-320],[960,-700,-156],[1450,-500,-156],[2010,-300,-156]]],
 // Doorways and corridors for the defenders, and the place each one watches.
 guard:[[1640,560,-156],[1850,-420,-156],[960,-420,-156],[1000,960,-156],[1230,180,-156],[660,150,-156],[1400,-560,-156],[640,-450,-156]]
}}
const flat=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export function pursue(a,s,{site,viaMid,defense,guardOffset}){
 const {attack,guard}=plans[mapName],pair=Math.floor(a.id/2)
 if(a.team){
  // Two groups, on routes that change every round.
  const way=attack[(site*2+Number(viaMid)+(pair%2)*(1+defense))%attack.length]
  a.leg??=0
  while(a.leg<way.length-1&&flat(a.p,way[a.leg])<110)a.leg++
  return way[a.leg]
 }
 // Everybody holds another place, and half of them move on now and then.
 const turn=pair%2?Math.floor(s.frame/1500):0
 return guard[(guardOffset+pair*3+turn)%guard.length]
}
