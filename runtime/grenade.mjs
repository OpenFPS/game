// A thrown grenade does not roll or spin freely. It flies on a parabola, and
// each bounce mirrors it off the surface and keeps a share of the speed. The
// numbers were fitted to per-tick recordings, in test/reference/grenades. Source and CS:GO
// share the flight. They differ in the throw, in when a grenade stops, and on steep hits: the
// last argument is how much of CS:GO to use, the `grenades` setting of mix.js.
import {blend,stock} from './public/mix.js'
const TICK=1/60
export const flight={
 grenadeGravity:-160,        // half the pull. It is applied before and after moving
 grenadeElasticity:.45,      // share of speed after a bounce
 grenadeBodyRestitution:.3,  // share of that left after hitting a player
 grenadeRestSpeed:20         // slower than this on a floor, it stops. Source: 30, on any surface
}
const FLOOR=.7               // a steeper normal than this never lets it stop
const FAST=310,STEEP=.5      // a fast, steep hit on a floor loses up to half again
// The fuse runs 1.5 s, but it is only looked at every 0.2 s: 96 ticks.
export const FUSE=96,LOOK=12
// Source's smoke starts to fade after 15 s and is gone after 20. This is the middle.
export const SMOKE=1050
// How a grenade leaves the hand. Angles are radians, up is positive. `reach` is
// how far ahead of the eye it appears and `back` how far it keeps off a wall.
export function launch({yaw,pitch,short,velocity=[0,0,0]},much=stock.grenades){
 const degrees=pitch*180/Math.PI,up=(10+degrees-Math.abs(degrees)/9)*Math.PI/180
 const direction=[Math.cos(yaw)*Math.cos(up),Math.sin(yaw)*Math.cos(up),Math.sin(up)]
 // Source throws harder the higher you aim. It has no short throw, so that share is ours.
 const speed=blend(Math.max(0,Math.min(750,(90+up*180/Math.PI)*6))*(short?.42:1),short?202.5:675,much)
 return {direction,speed,reach:blend(16,22,much),back:blend(0,6,much),drop:short?12*much:0,
  velocity:direction.map((n,j)=>n*speed+velocity[j]*(1+.25*much))}
}
// Velocity after touching a surface with normal `n`. Null means it stopped.
export function bounce(v,n,person,t=flight,much=stock.grenades){
 const into=2*v.reduce((s,x,j)=>s+x*n[j],0),share=t.grenadeElasticity*(person?t.grenadeBodyRestitution:1)
 const out=v.map((x,j)=>x-into*n[j]).map(x=>Math.abs(x)<.1?0:x*share)
 const speed=Math.hypot(...out)
 if(n[2]<=FLOOR)return speed<30*(1-much)?null:out
 if(speed<blend(30,t.grenadeRestSpeed,much))return null
 const steep=out.reduce((s,x,j)=>s+x*n[j],0)/speed
 return speed>FAST&&steep>STEEP?out.map(x=>x*blend(1,1.5-steep,much)):out
}
// Move `g` for one tick. `world` answers sweeps. Returns what it hit, if anything.
export function step(g,world,t=flight,much=stock.grenades){
 const {p,v}=g,pull=(t.grenadeGravity??flight.grenadeGravity)*TICK
 if(!v[0]&&!v[1]&&!v[2]&&world.grenadeSweep(...p,0,0,-1)<1)return
 v[2]+=pull
 const d=v.map(x=>x*TICK),f=world.grenadeSweep(...p,...d)
 v[2]+=pull
 for(let j=0;j<3;j++)p[j]+=d[j]*f
 if(f===1)return
 const normal=[0,1,2].map(j=>world.hitNormal(j)),before=v.slice()
 const next=normal.some(Boolean)?bounce(v,normal,world.hitBody(),t,much):null
 g.v=next??[0,0,0]
 if(next){
  // Spend the rest of the tick travelling away.
  const rest=next.map(x=>x*TICK*(1-f)),q=world.grenadeSweep(...p,...rest)
  for(let j=0;j<3;j++)p[j]+=rest[j]*q
 }
 return {normal,before,at:p.slice(),f}
}
