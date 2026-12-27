import {equipped} from './public/collection.js'
import {lookOf} from './public/look.js'
import {cyclingBolt} from './public/movement.js'
import {known} from './sight.mjs'
// Every packet stands alone. Keep the exact WASM state for prediction replay.
const fine=x=>Math.round(x*1e5)/1e5
const kickState=a=>a.recoil||a.drift||a.flick||a.push[0]?{go:a.go.map(fine),push:a.push.map(fine),source:a.source.map(fine),flick:fine(a.flick)}:undefined
// When the gun can fire again, for a browser to know at once which clicks fire: ticks until it is
// ready, ticks until the shot after the last one is due, the part of a tick carried over, and
// whether the trigger is still held.
const gunClock=(a,frame)=>[a.delay,Math.max(-1,a.nextFrame-frame||0),fine(a.cycleError||0),+!!a.trigger]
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
  model:a.style?.models[team]??Math.floor(id/2)%4,look:lookOf(a),zoom:a.scoped?a.deepScope?2:1:undefined,finish:equipped(a,knife?'knife':loadout[weapon])||undefined,acquired:a.acquired,roundShots:recap?a.roundShots||0:undefined,dealt:recap?a.dealt:undefined,taken:recap?a.taken:undefined,bolt:cyclingBolt(a)||undefined,wait:gunClock(a,frame),rag:a.rag,cycle:Math.round((a.cycle??id/6)*100000)/100000,prime:a.prime||undefined,selected:a.selected,c4:a.c4,pickup:a.pickup??undefined,yaw:Math.round(a.yaw*1e6)/1e6,pitch:Math.round(a.pitch*1e6)/1e6,
  hp,ammo,reserve,reload,shells:reload?a.shells:undefined,shots,progress,kills,deaths,hits,suppressed,modes,attach,
  cash,loadout,weapon,spare,grenades,nv,rebuy,kit,helmet,armor,
  recoil:Math.round(a.recoil*1e6)/1e6,drift:Math.round(a.drift*1e6)/1e6,
  ...kickState(a),
  bloom:Math.round(a.bloom*1000)/1000,walking:a.walking||undefined,rest:Math.min(90,a.rest),
  blind,throwDelay,buy,knife,stab,prompt,thrownKind}
}
// What the other side may know about a player. Money and supplies are nobody else's business.
const secret={cash:0,reserve:0,spare:undefined,grenades:{},kit:false,nv:false,rebuy:undefined,buy:0,prompt:'',pickup:undefined,acquired:undefined,wait:undefined,look:undefined,zoom:undefined}
// Out of sight and hearing: still in the match, but nowhere in particular.
const nowhere=[0,0,-5000,0,0,0,1,72,0,0]
function foe(a,frame,finished,seen){
 const out=player(a,frame,finished)
 if(finished)return out
 Object.assign(out,secret)
 if(!seen||!a.hp)return out
 const since=seen.since[1-a.team][a.id]
 // Coming into view must not look like sliding there from somewhere else.
 if(since!=null)return frame-since<30?{...out,placedAt:Math.max(since,out.placedAt??0)}:out
 return {id:out.id,team:out.team,hidden:true,p:nowhere,hp:100,armor:0,yaw:0,pitch:0,model:out.model,glove:out.glove,finish:out.finish,
  loadout:out.loadout,weapon:out.weapon,knife:out.knife,suppressed:out.suppressed,modes:out.modes,shots:out.shots,ammo:0,kills:out.kills,deaths:out.deaths,hits:0,
  reload:0,attach:0,progress:0,throwDelay:0,blind:0,recoil:0,drift:0,bloom:0,rest:90,cycle:0,...secret}
}
// Rescued hostages are gone. `at` is when one came into view, so that it is not drawn sliding there.
function hostage(h,frame,seen){
 const {id,model,hp,leader}=h,since=seen?.since[0][id]
 if(h.rescued)return {id,rescued:true}
 if(seen&&h.led&&hp&&since==null)return {id,model,hp,hidden:true}
 return {id,model,hp,leader:seen?undefined:leader??undefined,p:h.p.slice(0,8).map(v=>Math.round(v*16)/16),yaw:Math.round(h.yaw*1e3)/1e3,cycle:Math.round(h.cycle*1e4)/1e4,
  placedAt:seen&&since!=null&&frame-since<30?since:undefined,landedAt:frame-h.landedAt<5?h.landedAt:undefined,hurtFrame:frame-h.hurtFrame<36?h.hurtFrame:undefined,rag:h.rag}
}
// With `team`, only what that side may know. See sight.mjs.
export function snapshot(match,names,human,acks,team){
 const seen=team==null?null:known(match,team),sees=a=>team==null||!seen||a.team===team||!!match.result
 const secretBomb=seen&&team===1&&match.carrier!=null&&seen.since[1][match.carrier]==null
 const contacts=seen?Object.fromEntries(Object.entries(match.contacts).filter(([id])=>match.players[id].team!==team)):match.contacts
 const {size,freeze,score,round,frame,time,bomb,result,feed,thrown,effects,debris,broken,gate}=match
 // The mark of a hit through cover would show the shooter's side where the victim is.
 const side=team??human.indexOf(true)%2,impacts=match.impacts.filter(i=>!i[14]||result||match.players[i[10]].team===side)
 // Recent deaths, and the last one of everybody still dead.
 const news=feed.length<9?feed:feed.filter((f,i)=>frame-f.frame<330||match.players[f.to]&&!match.players[f.to].hp&&!feed.some((g,j)=>j>i&&g.to===f.to))
 return JSON.stringify({physics:match.physics?'ophysics':'sweep',mod:match.mode?.state(),hud:match.mode?.hud()?.filter(o=>team==null||o.team===undefined||o.team===team),movement:match.mode?.movement,mix:match.mix,weapons:match.mode?.weapons,timeScale:match.timeScale,bullets:match.bullets?.length?match.bullets.map(b=>b.record):undefined,freeForAll:match.mode?.free||undefined,contacts,carrier:secretBomb?null:match.carrier,looseBomb:seen&&team===1&&!seen.bomb[1]?undefined:match.looseBomb,drops:match.drops.map(({id,code,p,yaw,angles,quiet,landed,toss,owner,finish})=>({id,code,p,yaw,angles,quiet,landed,toss,owner,finish})),size,freeze,score,round,frame,time,bomb,result,feed:news,thrown,effects,
  hostages:match.hostages?.map(h=>hostage(h,frame,team===0?seen:null)),saved:match.saved,debris,broken:broken||undefined,gate,impacts,players:match.players.map(a=>sees(a)?player(a,frame,!!result):foe(a,frame,!!result,seen)),names,human,acks})
}
