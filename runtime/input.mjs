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
 const old=s.inputRound===round&&now-s.last<350?s.newest:null
 const gap=i.seq-s.seq-1
 const trail=Number.isInteger(i.trail)&&i.trail>=0&&i.trail<=63?i.trail:0
 const skipped=gap>0&&old&&!i.cancel?(trail&7)|(gap>1?trail>>3:0):0
 // Buttons that went down with this command, or with ones that never arrived.
 next.presses=(buttonsOf(next)|skipped&(old&&swapped(old,next)?2:7))&~(old&&!i.cancel?buttonsOf(old):0)
 next.seq=i.seq;next.round=round;next.at=now;next.cancel=i.cancel===true
 if(!old)s.queue=[]
 // The server ran dry before this one came, so keep one more in hand. A lost command needs none.
 if(old&&s.missed>gap)s.cushion=Math.min(most,(s.cushion||0)+1)
 s.missed=0
 ;(s.queue??=[]).push(next)
 s.seq=i.seq;s.last=now;s.inputRound=round;s.newest=next
}
const swapped=(a,b)=>a.weapon!==b.weapon||a.knife!==b.knife||a.c4!==b.c4||a.grenade!==b.grenade
// The most commands to keep in hand against an uneven connection, and for how many ticks one
// must go unused before it is given up again. More would smooth over long stalls, but slow every shot.
const most=2,idle=300
// Leave out the oldest command. Its button presses move on to the next.
function skip(s){
 const [a,b]=s.queue.splice(0,1).concat(s.queue[0])
 if(!b.cancel)b.presses|=a.presses&(swapped(a,b)?2:7)&~(s.input?buttonsOf(s.input):0)
}
// Browsers predict one tick of movement per command, so each is played once and in order.
// `s.done` is the last one played, for the player to compare with.
export function consumeInput(s,player,round,now=Date.now()){
 if(!s)return null
 const queue=s.queue??=[]
 while(queue.length&&queue[0].round!==round)queue.shift()
 if(!queue.length){
  if(s.inputRound!==round||!s.input||s.input.round!==round||now-s.last>=350)return {yaw:player.yaw,pitch:0,f:0,r:0,weapon:player.weapon}
  // Late or lost: carry on as before.
  s.missed=(s.missed||0)+1
  return s.input
 }
 // After a break the rest arrives at once. That time has already been played.
 while(queue.length>(s.cushion||0)+2)skip(s)
 s.spare=Math.min(s.spare??Infinity,queue.length-1)
 if((s.ticks=(s.ticks||0)+1)>=idle){
  if(s.spare>0){skip(s);s.cushion=Math.max(0,(s.cushion||0)-1)}
  s.ticks=0;s.spare=Infinity
 }
 const cmd=s.input=queue.shift(),pending=cmd.presses
 s.done=cmd.seq
 // Time spent waiting here is time the shooter did not see pass.
 if(cmd.seenFrame!=null)cmd.rewindLimit=Math.min(oldest,cmd.rewindLimit+Math.ceil((now-cmd.at)*.06))
 if(!(pending&~buttonsOf(cmd)))return cmd
 return {...cmd,fire:cmd.fire||!!(pending&1),jump:cmd.jump||!!(pending&2),secondary:cmd.secondary||!!(pending&4)}
}
