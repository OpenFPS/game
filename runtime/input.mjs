import {buttonsOf} from './public/presses.js'
import {oldest} from './rewind.mjs'
const axis=v=>Number.isFinite(v)?Math.min(1,Math.max(-1,v)):0
const flags=['jump','duck','walk','zoom','secondary','c4','knife','fire','use','reload']
// Post-handshake commands contain scalar fields. Cosmetics are a separate
// envelope with one flat record. Keep network objects out of implicit coercions.
export function validCommand(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 for(const key in value){
  const v=value[key]
  if(v===null||typeof v==='string'||typeof v==='boolean'||Number.isFinite(v))continue
  if(key!=='customize'||Array.isArray(v)||typeof v!=='object'||Object.hasOwn(v,'customize'))return false
  if(!validCommand(v))return false
 }
 return true
}
export function intent(i,s,round,now=Date.now()){
 if(!Number.isSafeInteger(i.seq)||i.seq<=s.seq||i.round!==round)return
 const next={yaw:Number.isFinite(i.yaw)?i.yaw%6.283185307:0,pitch:Number.isFinite(i.pitch)?axis(i.pitch/1.54)*1.54:0,f:axis(i.f),r:axis(i.r),weapon:i.weapon===1?1:0}
 for(const k of flags)next[k]=i[k]===true
 if(Number.isFinite(i.aspect))next.aspect=Math.min(2.4,Math.max(.5,i.aspect))
 if(Number.isFinite(i.turn))next.turn=i.turn
 if(next.zoom&&i.deepScope===true)next.deepScope=true
 if(['he','flash','smoke'].includes(i.grenade))next.grenade=i.grenade
 if(Number.isSafeInteger(i.seenFrame)&&i.seenFrame>=0){
  next.seenFrame=i.seenFrame
  next.rewindLimit=Math.min(oldest,8+Math.ceil((s.rtt||0)*.06))
 }
 const old=s.inputRound===round&&now-s.last<350?s.input:null
 const gap=i.seq-s.seq-1
 const trail=Number.isInteger(i.trail)&&i.trail>=0&&i.trail<=63?i.trail:0
 const changed=old&&(old.weapon!==next.weapon||old.knife!==next.knife||old.c4!==next.c4||old.grenade!==next.grenade)
 const skipped=gap>0&&old&&!i.cancel?(trail&7)|(gap>1?trail>>3:0):0
 if(!old||i.cancel)s.presses=0
 if(changed)s.presses&=2
 // Latch rising edges through a burst of arrivals within one server tick.
 const held=old&&!i.cancel?buttonsOf(old):0
 s.presses|=(buttonsOf(next)|(skipped&(changed?2:7)))&~held
 s.seq=i.seq;s.last=now;s.inputRound=round;s.input=next
}
export function consumeInput(s,player,round,now=Date.now()){
 if(!s)return null
 const pending=s.presses
 s.presses=0
 if(s.inputRound!==round||now-s.last>=350)return {yaw:player.yaw,pitch:0,f:0,r:0,weapon:player.weapon}
 const cmd=s.input
 if(!pending||!(pending&~buttonsOf(cmd)))return cmd
 return {...cmd,fire:cmd.fire||!!(pending&1),jump:cmd.jump||!!(pending&2),secondary:cmd.secondary||!!(pending&4)}
}
