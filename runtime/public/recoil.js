// The CS:GO half of recoil: each shot gives the gun a push from a fixed pattern. The push fades,
// and the offset it built up is pulled back towards the aim point.
//
// Constants are the published console defaults of CS:GO. With them, its sprays match
// the sizes measured in that game to about 2% (test/recoil.test.mjs).
export const feel={
 scale:2,          // weapon_recoil_scale: bullets land at twice the raw offset
 tracking:.45,     // view_recoil_tracking: share of that the view shows
 pullExp:8,        // weapon_recoil_decay2_exp, per second
 pullLinear:18,    // weapon_recoil_decay2_lin, degrees per second
 pushFade:4.5,     // weapon_recoil_vel_decay, per second
 smooth:.55,       // weapon_recoil_variance: how far each shot moves to a new push
 softShots:4,      // weapon_recoil_suppression_shots
 soft:.75,         // weapon_recoil_suppression_factor: first push, growing to 1
 flick:.055        // weapon_recoil_view_punch_extra: seen, but does not move bullets
}
import {kicks} from './handling.js'
import {blend,share} from './mix.js'
const rad=Math.PI/180,tick=1/60

// Shuffled Park-Miller generator ("ran1", Numerical Recipes).
function generator(seed){
 const next=()=>{const k=Math.floor(state/127773);state=16807*(state-k*127773)-2836*k;if(state<0)state+=2147483647;return state}
 let state=Math.max(1,Math.abs(seed))
 const table=[]
 for(let j=39;j>=0;j--){const n=next();if(j<32)table[j]=n}
 let last=table[0]
 return (low,high)=>{
  const fresh=next(),j=Math.floor(last/67108864)
  last=table[j];table[j]=fresh
  return low+(high-low)*Math.min(last/2147483647,1-1.2e-7)
 }
}
// 64 pushes per fire mode, as [up, left] in degrees per second.
const patterns=new WeakMap()
export function pattern(profile,mode){
 let table=patterns.get(mode)
 if(table)return table
 const random=generator(profile.seed);let angle=0,size=0
 table=Array.from({length:64},(_,i)=>{
  const a=mode[6]+random(-mode[7],mode[7]),s=mode[8]+random(-mode[9],mode[9])
  const share=profile.fullAuto&&i?feel.smooth:1
  const soft=profile.fullAuto&&i<feel.softShots?feel.soft+(1-feel.soft)*i/feel.softShots:1
  // The softened size carries into the next shot (measured: test/reference/recoil).
  angle+=(a-angle)*share;size=(size+(s-size)*share)*soft
  return [Math.cos(angle*rad)*size,-Math.sin(angle*rad)*size]
 })
 patterns.set(mode,table)
 return table
}
// The game sits between Counter-Strike: Source and CS:GO. Both halves run side by side
// and are averaged by the `recoil` setting of mix.js, then sized by `kick`.
//
// recoil/drift: where bullets go, up and left of the aim point, in radians.
export const calm=()=>({recoil:0,drift:0,go:[0,0],push:[0,0],source:[0,0],flick:0})
const mix=a=>{const much=share(a,'recoil'),size=share(a,'kick');a.recoil=size*blend(a.source[0],a.go[0],much);a.drift=size*blend(a.source[1],a.go[1],much)}
export function kick(a,[up,left],source){
 const k=rad*feel.scale
 a.push=[a.push[0]+up*k,a.push[1]+left*k]
 a.source=source
 a.flick+=Math.hypot(up,left)*feel.flick*rad/2
 mix(a)
}
// The Source half: where the view kick stands after a shot. `n` counts shots, from 1.
// `roll` gives even random numbers from 0 to 1. Bullets go twice as far off as the view.
export const twice=2*rad
export function jerk(a,id,n,roll){
 const gun=kicks[id];let [up,side]=a.source.map(x=>x/twice)
 if(gun.up){
  const [least,most]=!a.p[6]&&gun.air||gun.up
  up+=least+(most-least)*roll()
  if(gun.side)side+=gun.side*(2*roll()-1)
 }else{
  const moving=Math.hypot(a.p[3],a.p[4])>5,air=!a.p[6]
  const [kick,sway,climb,widen,highest,widest,turn]=
   air&&(gun.airFirst||!moving)?gun.air:moving?gun.run:a.p[7]===54?gun.duck:gun.stand
  const more=n>1?n:0
  a.pull??=1
  up=Math.min(highest,up+kick+more*climb)
  side=Math.max(-widest,Math.min(widest,side+a.pull*(sway+more*widen)))
  if(roll()<1/(turn+1))a.pull=-a.pull
 }
 return [up*twice,side*twice]
}
// Let `ticks` (which may be a fraction) of 1/60 s pass. The Source half shrinks by 10
// degrees per second plus half its size.
export function settle(a,ticks){
 for(let left=ticks;left>0;left-=1){
  const dt=Math.min(1,left)*tick,off=Math.hypot(...a.source)
  if(off){const keep=Math.max(0,1-(10*twice/off+.5)*dt);a.source=a.source.map(x=>x*keep)}
  const pull=Math.exp(-feel.pullExp*dt)
  let up=a.go[0]*pull,side=a.go[1]*pull
  const size=Math.hypot(up,side),line=feel.pullLinear*feel.scale*rad*dt
  const keep=size>line?1-line/size:0,fade=Math.exp(-feel.pushFade*dt),[u,s]=a.push
  a.go=[up*keep+u*(1+fade)*dt/2,side*keep+s*(1+fade)*dt/2]
  a.push=[u*fade,s*fade]
  a.flick=Math.max(0,a.flick*pull-feel.pullLinear*rad*dt)
 }
 // Too small to move a bullet or a pixel: stop.
 if(Math.hypot(...a.push)<.005&&Math.hypot(...a.go,...a.source)<1e-4)Object.assign(a,calm())
 mix(a)
 return a
}
// A hit to the chest or stomach throws the aim up, more the harder it is. Armor removes
// 95% of it, and a helmet all of a hit to the head. Arms and legs do not matter.
// Degrees, measured in CS:GO 1.35.8.0: test/reference/hits.
const jolt={perDamage:.3,most:12,head:36,covered:.05}
// Source sets the aim instead of adding to it, and any armor on the spot prevents it.
// A bare head is also thrown up to 9 degrees sideways: test/reference/hits/css.json.
const classicJolt={perDamage:.1,most:4,headPerDamage:.5,head:12,side:9}
export function flinch(a,region,covered,damage,roll=.5){
 const k=rad*feel.scale,most=jolt.most*k,j=classicJolt
 if(!covered&&region==='head')a.source=[Math.min(j.head,j.headPerDamage*damage)*twice,(2*roll-1)*j.side*twice]
 else if(!covered&&['neck','chest','waist'].includes(region))a.source=[Math.min(j.most,j.perDamage*damage)*twice,a.source[1]]
 let up=a.go[0]
 if(region==='head'){if(!covered)up=jolt.head*k}
 else if(['neck','chest','waist'].includes(region)||region==='blast'&&!covered)
  up=covered?up+jolt.perDamage*jolt.covered*damage*k:Math.min(most,up+jolt.perDamage*damage*k)
 a.go=[up,a.go[1]]
 mix(a)
}
// What the player sees: half of Source's bullet offset, and a set share of CS:GO's.
export const seen=a=>[0,1].map(j=>share(a,'kick')*(blend(a.source[j]/2,a.go[j]*feel.tracking,share(a,'recoil'))+(j?0:2*share(a,'recoil')*a.flick)))
