// Transform the ray into each animated bone's rigid local frame. The extents
// and damage groups come from the model's first studio hitbox set.
export function intersectRig(origin,dir,points,reach=0){
 let range=Infinity,region,bone
 boxes:for(const box of points.boxes){
  const m=points.bones[box[0]].matrixWorld.elements
  const x=origin[0]-m[12],y=origin[1]-m[13],z=origin[2]-m[14]
  let enter=0,exit=range
  for(let j=0;j<3;j++){
   const k=j*4,u=m[k],v=m[k+1],w=m[k+2]
   const pos=x*u+y*v+z*w,d=dir[0]*u+dir[1]*v+dir[2]*w
   const lo=box[j+2]-reach-pos,hi=box[j+5]+reach-pos
   if(Math.abs(d)<1e-9){
    if(lo>0||hi<0)continue boxes
   }else{
    enter=Math.max(enter,(d>0?lo:hi)/d)
    exit=Math.min(exit,(d>0?hi:lo)/d)
    if(enter>exit)continue boxes
   }
  }
  if(enter<range){range=enter;region=box[1];bone=box[0]}
 }
 return {range,region,bone}
}

// The reticle must hit the nearest visible animated player. Use the same
// studio boxes as the match, with no aim correction or expanded hit area.
export function touchTarget(eye,dir,me,state,avatars,hitboxes,sim,maxRange){
 let nearest=maxRange,target
 for(const player of state.players){
  if(!player.hp||player.id===me.id)continue
  const actor=avatars[player.id]
  if(!actor?.body.visible)continue
  const {range}=intersectRig(eye,dir,{bones:actor.bones,boxes:hitboxes[player.team]})
  if(range<nearest){nearest=range;target=player}
 }
 if(!target||target.team===me.team&&!state.freeForAll)return false
 for(const effect of state.effects){
  if(effect.kind!=='smoke')continue
  const x=effect.p[0]-eye[0],y=effect.p[1]-eye[1],z=effect.p[2]-eye[2]
  const t=Math.max(0,Math.min(nearest,x*dir[0]+y*dir[1]+z*dir[2]))
  if(Math.hypot(x-t*dir[0],y-t*dir[1],z-t*dir[2])<152)return false
 }
 return sim.trace(...eye,dir[0]*nearest,dir[1]*nearest,dir[2]*nearest,0)===1
}
