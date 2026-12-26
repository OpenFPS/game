import * as T from './three.module.min.js'
const V=T.Vector3,Q=T.Quaternion
const hip=new V(),knee=new V(),ankle=new V(),target=new V(),bend=new V(),axis=new V(),desired=new V()
const q=new Q(),parent=new Q(),foot=new Q(),from=new V(),to=new V()
function align(bone,start,end,next){
 bone.parent.getWorldQuaternion(parent).invert()
 from.subVectors(end,start).normalize().applyQuaternion(parent)
 to.subVectors(next,start).normalize().applyQuaternion(parent)
 bone.quaternion.premultiply(q.setFromUnitVectors(from,to))
 bone.updateMatrixWorld(true)
}
// Two-link IK keeps the animated knee bend while lifting the sole onto a step.
export function plantFeet(actor,sim,grounded,landedAt){
 const bones=actor.bones
 if(!grounded)return
 const landing=landedAt==null?1:T.MathUtils.smoothstep(actor.frame-landedAt+1,0,5)
 actor.body.updateMatrixWorld(true)
 for(let i=0;i<2;i++){
  const j=1+i*4,thigh=bones[j],calf=bones[j+1],boot=bones[j+2]
  ankle.setFromMatrixPosition(boot.matrixWorld)
  const floor=actor.body.position.z
  const t=sim.trace(ankle.x,ankle.y,floor+18.5,0,0,-35,0)
  const offset=t>0&&t<1&&sim.hitNormal(2)>.62?18.5-35*t:0
  const contact=1-T.MathUtils.smoothstep(ankle.z-floor,6,14)
  // A rewound shot has no prior render frames. Use the same smooth
  // ankle contact weight on both rigs, independent of frame rate.
  const lift=T.MathUtils.clamp(offset,-8,16)*contact*landing
  if(Math.abs(lift)<.15)continue
  hip.setFromMatrixPosition(thigh.matrixWorld)
  knee.setFromMatrixPosition(calf.matrixWorld)
  boot.getWorldQuaternion(foot)
  target.copy(ankle);target.z+=lift
  const a=hip.distanceTo(knee),b=knee.distanceTo(ankle)
  const len=T.MathUtils.clamp(target.distanceTo(hip),Math.abs(a-b)+.1,a+b-.02)
  // Transport the original knee plane to the raised ankle. Projecting
  // directly onto the new axis can reverse the bend on a straight leg.
  from.subVectors(ankle,hip).normalize()
  axis.subVectors(target,hip).normalize()
  bend.subVectors(knee,hip);bend.addScaledVector(from,-bend.dot(from)).normalize()
  bend.applyQuaternion(q.setFromUnitVectors(from,axis))
  const projection=(a*a-b*b+len*len)/(2*len)
  desired.copy(hip).addScaledVector(axis,projection).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-projection*projection)))
  align(thigh,hip,knee,desired)
  ankle.setFromMatrixPosition(boot.matrixWorld)
  align(calf,desired,ankle,target)
  calf.getWorldQuaternion(parent).invert()
  boot.quaternion.copy(parent).multiply(foot)
  boot.updateMatrixWorld(true)
 }
}

// Local cosmetic Verlet simulation. Joint positions follow the map and never
// enter prediction or live player collision.
import {links,ids} from './body-links.js'
const delta=new V(),velocity=new V(),normal=new V()
function create(actor,a){
 const points=[],bones=actor.bones
 actor.body.updateMatrixWorld(true)
 for(const i of ids){
  const bone=bones[i],point=new V().setFromMatrixPosition(bone.matrixWorld)
  const dir=actor.impulse||[Math.cos(a.yaw),Math.sin(a.yaw),0]
  const strength=i>=9?100:22
  velocity.fromArray(a.p,3).multiplyScalar(.63).addScaledVector(from.fromArray(dir),strength)
  velocity.z+=18
  points[i]={point,fit:new V(),turn:new Q(),prev:point.clone().addScaledVector(velocity,-1/90),origin:point.clone(),rot:bone.getWorldQuaternion(new Q()),
   child:links.find(([j])=>j===i)?.[1],radius:i===0||i===14||i===12?5:i===4||i===8?1.6:3}
 }
 return {points,shape:shape(actor),rest:links.map(([i,j])=>points[i].point.distanceTo(points[j].point)),elapsed:0}
}
// Extend the probes past the skin to catch grazing contacts at corners.
const sides=Array.from({length:16},(_,j)=>[Math.cos(j*Math.PI/8),Math.sin(j*Math.PI/8)])
function separate(point,prev,radius,sim){
 const reach=radius+.65
 for(const [x,y] of sides){
  const f=sim.trace(point.x,point.y,point.z,reach*x,reach*y,0,0)
  if(f>=1)continue
  normal.set(sim.hitNormal(0),sim.hitNormal(1),sim.hitNormal(2))
  if(Math.abs(normal.z)>.55||normal.lengthSq()<.8)continue
  const overlap=radius+.05+reach*f*(normal.x*x+normal.y*y)
  if(overlap<=0)continue
  point.addScaledVector(normal,overlap)
  // Cancel inward speed while preserving motion along the wall.
  const vn=delta.subVectors(point,prev).dot(normal)
  if(vn<0)prev.addScaledVector(normal,vn)
 }
}
function tick(r,sim){
 for(const i of ids){
  const p=r.points[i]
  velocity.subVectors(p.point,p.prev).multiplyScalar(.986)
  velocity.z-=800/8100
  p.prev.copy(p.point)
  p.point.add(velocity)
 }
 for(let pass=0;pass<6;pass++){
  for(let l=0;l<links.length;l++){
   const [i,j]=links[l],a=r.points[i].point,b=r.points[j].point
   delta.subVectors(b,a)
   const correction=.5*(1-r.rest[l]/Math.max(.001,delta.length()))
   a.addScaledVector(delta,correction);b.addScaledVector(delta,-correction)
  }
  if(pass!==2&&pass!==5)continue
  for(const i of ids){
   const {point,prev,radius}=r.points[i]
   delta.subVectors(point,prev)
   const fraction=sim.trace(prev.x,prev.y,prev.z,delta.x,delta.y,delta.z,0)
   if(fraction<1)point.copy(prev).addScaledVector(delta,Math.max(0,fraction-.01))
   if(pass===5)separate(point,prev,radius,sim)
   const f=sim.trace(point.x,point.y,point.z+radius,0,0,-radius*2,0)
   if(f>0&&f<1&&sim.hitNormal(2)>.45){
    point.z+=2*radius*(1-f)
    prev.lerp(point,.42)
    prev.z=point.z
   }
  }
 }
}
// Reconstruct the body frame from both hips and shoulders. One vector
// alone cannot determine roll when the spine goes from vertical to flat.
const across=new V(),along=new V(),front=new V(),basis=new T.Matrix4()
function torso(points,field,out){
 along.subVectors(points[12][field],points[0][field]).normalize()
 across.subVectors(points[16][field],points[29][field])
 across.add(delta.subVectors(points[1][field],points[5][field]))
 front.crossVectors(across,along)
 if(front.lengthSq()<1e-6)return out.identity()
 front.normalize()
 across.crossVectors(along,front)
 return out.setFromRotationMatrix(basis.makeBasis(front,across,along))
}
const support=[6.8,5.7,4.3,3.3,2.6,5.7,4.3,3.3,2.6,6,6.5,7,7,5,6.5,5.3,4.4,3.4,3.2]
// Minimum reach keeps bent knees and elbows from folding completely
// through themselves as the point constraints come to rest.
const reachLimits=[[1,3,16],[5,7,16],[16,18,9],[29,31,9],[2,6,8]]
const trunk=[0,1,5,9,10,11,12,13,14,15,16,28,29]
const rotation=new Q(),restFrame=new Q(),targetFrame=new Q(),offset=new V()
// Reduce each skinned outfit to directional support points once. A pack
// needs more floor clearance on the back than the front of the same rig.
const supports=new WeakMap()
const directions=[]
for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)
 if(x||y||z)directions.push(new V(x,y,z))
function shape(actor){
 const meshes=actor.body.children.filter(m=>m.isSkinnedMesh)
 if(!meshes.length)return []
 const key=meshes[0].geometry
 if(supports.has(key))return supports.get(key)
 const hull=[],v=new V()
 for(const mesh of meshes){
  const {position,skinIndex}=mesh.geometry.attributes
  for(let i=0;i<position.count;i++){
   let bone=skinIndex.getX(i)
   // Finger bones share the wrist's final rotation.
   if(bone>=19&&bone<=27)bone=18
   if(bone>=32&&bone<=40)bone=31
   if(!ids.includes(bone))continue
   v.fromBufferAttribute(position,i).applyMatrix4(mesh.skeleton.boneInverses[bone])
   const samples=hull[bone]??=[]
   for(let j=0;j<directions.length;j++){
    const axis=directions[j]
    if(!samples[j])samples[j]=v.clone()
    else if(v.dot(axis)>samples[j].dot(axis))samples[j].copy(v)
   }
  }
 }
 supports.set(key,hull)
 return hull
}
const down=new V(),offsetCheck=new V()
function clearance(r,i){
 const p=r.points[i],hull=r.shape[i]
 const radius=support[i]??support[i-13]
 if(!hull)return radius
 down.set(0,0,-1).applyQuaternion(q.copy(p.turn).multiply(p.rot).invert())
 let depth=0
 for(const sample of hull)depth=Math.max(depth,down.dot(sample))
 return Math.min(radius+5,Math.max(radius*.78,depth+(i===11||i===12 ? .93 : -.08)))
}
function fitPose(r,sim){
 const points=r.points
 for(const i of ids){
  const p=points[i]
  p.fit.copy(p.point)
  const t=sim.trace(p.fit.x,p.fit.y,p.fit.z+9,0,0,-20,0)
  p.ground=t>0&&t<1&&sim.hitNormal(2)>.5?p.fit.z+9-20*t:-Infinity
 }
 torso(points,'origin',restFrame).invert()
 torso(points,'point',targetFrame)
 rotation.multiplyQuaternions(targetFrame,restFrame)
 const hip=points[0]
 // Keep the rib cage and pelvic arch close to their authored shape.
 for(const i of trunk){
  const p=points[i]
  offset.subVectors(p.origin,hip.origin).applyQuaternion(rotation).add(hip.point)
  p.fit.lerp(offset,i===14?.32:.72)
 }
 for(let pass=0;pass<2;pass++){
  orient(points)
  for(const i of ids){
   const p=points[i]
   p.floor=p.ground+clearance(r,i)
   p.fit.z=Math.max(p.fit.z,p.floor)
  }
  // Relax neighboring joints after contact instead of scaling the mesh.
  for(let relax=0;relax<5;relax++){
   for(const [a,b,min] of reachLimits){
    const u=points[a],v=points[b]
    delta.subVectors(v.fit,u.fit)
    const d=delta.length()
    if(d<min&&d>.001){
     delta.multiplyScalar(.36*(min-d)/d)
     u.fit.addScaledVector(delta,-.35)
     v.fit.add(delta)
    }
   }
   for(let j=0;j<links.length;j++){
    const [a,b]=links[j],u=points[a],v=points[b]
    delta.subVectors(v.fit,u.fit)
    const correction=.5*(1-r.rest[j]/Math.max(delta.length(),.001))
    u.fit.addScaledVector(delta,correction)
    v.fit.addScaledVector(delta,-correction)
    u.fit.z=Math.max(u.fit.z,u.floor)
    v.fit.z=Math.max(v.fit.z,v.floor)
   }
  }
 }
 orient(points)
}
function orient(points){
 torso(points,'fit',targetFrame)
 rotation.multiplyQuaternions(targetFrame,restFrame)
 for(const i of ids)points[i].turn.copy(rotation)
 // Transfer the torso roll down each limb before aiming its segments.
 // Fingers, toes and the head inherit the last rotation in the chain.
 for(const chain of chains){
  for(let j=0;j<chain.length-1;j++){
   const p=points[chain[j]],child=points[chain[j+1]]
   from.subVectors(child.origin,p.origin).applyQuaternion(p.turn).normalize()
   to.subVectors(child.fit,p.fit).normalize()
   p.turn.premultiply(q.setFromUnitVectors(from,to))
   child.turn.copy(p.turn)
  }
 }
}
const chains=[[1,2,3,4],[5,6,7,8],[16,17,18],[29,30,31],[13,14]]
export function ragdoll(actor,a,age,sim,old,mix=1){
 const r=actor.ragdoll??=create(actor,a)
 if(a.rag?.length===ids.length*3){
  let offset=0,changed=!r.synced
  const fade=Math.min(1,age/65)
  for(const id of ids){
   const {point,origin}=r.points[id]
   offsetCheck.copy(point)
   point.fromArray(a.rag,offset)
   if(old?.rag)point.lerp(delta.fromArray(old.rag,offset),1-mix)
   if(fade<1)point.lerp(origin,1-fade)
   if(!point.equals(offsetCheck))changed=true
   offset+=3
  }
  if(!changed)return
  r.synced=true
 }else{
  // A live animation can extend a hand beyond cover before the fall begins.
  // Start each joint on the reachable side and preserve its launch velocity.
  if(!r.initialized)for(const i of ids){
   const {point,prev,radius}=r.points[i]
   const root=r.points[0].point
   delta.subVectors(point,root)
   const fraction=sim.trace(root.x,root.y,root.z,delta.x,delta.y,delta.z,0)
   if(fraction<1){
    delta.multiplyScalar(Math.max(0,fraction-.01)-1)
    prev.add(delta);point.add(delta)
   }
   separate(point,prev,radius,sim)
  }
  r.initialized=true
  if(r.elapsed>=180)return
  const ticks=Math.min(180,r.elapsed+8,Math.floor(age*.09))
  while(r.elapsed<ticks){tick(r,sim);r.elapsed++}
 }
 fitPose(r,sim)
 for(const i of ids){
  const bone=actor.bones[i],p=r.points[i]
  bone.position.copy(p.fit).applyMatrix4(inv.copy(bone.parent.matrixWorld).invert())
  bone.parent.getWorldQuaternion(parent).invert()
  bone.quaternion.copy(parent).multiply(p.turn).multiply(p.rot)
  bone.updateMatrixWorld(true)
 }
}
const inv=new T.Matrix4()
