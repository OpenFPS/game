// Reconcile the camera only. Never feed visual offsets into collision or input replay.
export class LocalMotion {
 position=new Float64Array(3)
 velocity=new Float64Array(3)
 reset(){this.time=undefined}
 sample(now,p,phase){
  const dt=(now-this.time)/1000,position=this.position
  const continuous=dt>0&&dt<.1
  // Air crouching changes hull origin and height by opposite amounts.
  // Carry the exact foot offset through smoothing so the eye stays level.
  if(continuous&&!p[6])position[2]+=this.height-p[7]
  this.height=p[7]
  const gain=1-Math.exp(-dt*(Math.hypot(p[3],p[4])<15?32:4.5))
  for(let i=0;i<3;i++){
   const v=p[i+3],ground=i===2&&p[6]
   const target=p[i]+(ground?0:v*phase)
   const next=position[i]+(this.velocity[i]+v)*.5*dt
   const error=target-next
   // Preserve instantaneous steps and landings for the existing eye-height filter.
   if(!continuous||ground||i===2&&this.grounded||Math.abs(error)>20)position[i]=target
   else position[i]=target-Math.max(-6,Math.min(6,error*(1-gain)))
   this.velocity[i]=v
  }
  this.time=now
  this.grounded=p[6]
  return position
 }
}

// Keep a constant standing eye offset on inclines. Only discrete steps and
// stance changes need easing. A real landing has its own compression effect.
export class EyeHeight {
 sample(sim,p,pos,dt,reset){
  const floor=eyeFloor(sim,p,pos)
  const step=floor-this.floor
  if(reset||!this.grounded||!p[6]||Math.abs(step)>20){
   this.offset=0
   this.height=p[7]
  }else{
   const decay=Math.exp(-dt*25)
   if(Math.abs(step)>4.5)this.offset=Math.max(-8,Math.min(8,this.offset-step))
   this.offset*=decay
   this.height+=(p[7]-this.height)*(1-decay)
  }
  this.floor=floor;this.grounded=p[6]
  return belowCeiling(sim,pos[0],pos[1],floor+this.offset+this.height-8)
 }
}

// The body ends two units below the eyes, as in Source. Jump from a desk and only the body meets
// the ceiling. Keep the eyes, and all that is aimed with them, on this side of it.
export function belowCeiling(sim,x,y,z){
 const t=sim.trace(x,y,z-24,0,0,31,0)
 return t<=0||t>=1?z:Math.min(z,z-24+31*t-7)
}
// Project the feet onto the surface under the camera. Limit the correction
// at ledges so a ray past the edge cannot pull the eye down a step.
export function eyeFloor(sim,p,pos=p){
 if(!p[6])return pos[2]
 const t=sim.trace(pos[0],pos[1],pos[2]+8,0,0,-16,0)
 if(t<=0||t>=1||sim.hitNormal(2)<=.65)return pos[2]
 return pos[2]+Math.max(-3.75,Math.min(3.75,8-16*t))
}
