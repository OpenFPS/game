import {equipped} from './public/collection.js'
import {cyclingBolt} from './public/movement.js'
import {unusual} from './public/mix.js'
// Every packet stands alone. Keep the exact WASM state for prediction replay.
const fine=x=>Math.round(x*1e5)/1e5
const kickState=a=>a.recoil||a.drift||a.flick||a.push[0]?{go:a.go.map(fine),push:a.push.map(fine),source:a.source.map(fine),flick:fine(a.flick)}:undefined
function player(a,frame,finished){
 // A player who jumped to another place must not be drawn sliding there.
 const placedAt=Math.max(a.placedAt??-99,a.spawnFrame??-99)
 const recap=finished||!a.hp
 const {id,team,p,hp,ammo,reserve,reload,shots,progress,kills,deaths,hits,
  suppressed,modes,attach,cash,loadout,weapon,spare,grenades,nv,rebuy,
  kit,helmet,armor,blind,throwDelay,buy,knife,stab,prompt,thrownKind}=a
 return {id,team,p,game:a.game,speedScale:a.speedScale,turn:a.turn?Math.round(a.turn*1e6)/1e6:undefined,placedAt:frame-placedAt<30?placedAt:undefined,tag:a.tag<1?Math.round(a.tag*1e4)/1e4:undefined,glove:a.style?.glove||undefined,blendFrom:a.blendFrom,
  shellHit:a.shellHit&&frame-a.shellHit.frame<20?a.shellHit:undefined,
  landedAt:frame-a.landedAt<5?a.landedAt:undefined,
  hurtFrame:frame-a.hurtFrame<36?a.hurtFrame:undefined,
  fired:frame-a.fired<72?a.fired:undefined,firedCode:frame-a.fired<72?a.firedCode:undefined,
  model:a.style?.models[team]??Math.floor(id/2)%4,finish:equipped(a,knife?'knife':loadout[weapon])||undefined,acquired:a.acquired,roundShots:recap?a.roundShots||0:undefined,dealt:recap?a.dealt:undefined,bolt:cyclingBolt(a)||undefined,rag:a.rag,cycle:Math.round((a.cycle??id/6)*100000)/100000,prime:a.prime||undefined,selected:a.selected,c4:a.c4,pickup:a.pickup??undefined,yaw:Math.round(a.yaw*1e6)/1e6,pitch:Math.round(a.pitch*1e6)/1e6,
  hp,ammo,reserve,reload,shells:reload?a.shells:undefined,shots,progress,kills,deaths,hits,suppressed,modes,attach,
  cash,loadout,weapon,spare,grenades,nv,rebuy,kit,helmet,armor,
  recoil:Math.round(a.recoil*1e6)/1e6,drift:Math.round(a.drift*1e6)/1e6,
  ...kickState(a),
  bloom:Math.round(a.bloom*1000)/1000,walking:a.walking||undefined,rest:Math.min(90,a.rest),
  blind,throwDelay,buy,knife,stab,prompt,thrownKind}
}
export function snapshot(match,names,human,acks){
 const {size,freeze,score,round,frame,time,bomb,result,feed,thrown,effects,debris,impacts}=match
 // Recent deaths, and the last one of everybody still dead.
 const news=feed.length<9?feed:feed.filter((f,i)=>frame-f.frame<330||!match.players[f.to].hp&&!feed.some((g,j)=>j>i&&g.to===f.to))
 return JSON.stringify({physics:match.physics?'ophysics':'sweep',mod:match.mode?.state(),movement:match.mode?.movement,mix:unusual(match.mix),freeForAll:match.mode?.free||undefined,range:match.range?.info,contacts:match.contacts,carrier:match.carrier,looseBomb:match.looseBomb,drops:match.drops.map(({id,code,p,yaw,angles,quiet,landed,toss,owner,finish})=>({id,code,p,yaw,angles,quiet,landed,toss,owner,finish})),size,freeze,score,round,frame,time,bomb,result,feed:news,thrown,effects,
  debris,impacts,players:match.players.map(a=>player(a,frame,!!result)),names,human,acks})
}
