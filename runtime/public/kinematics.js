import {cycleDelta,runThreshold,strideLength} from './gait.js'
import {knifeTime,pinTicks} from './timing.js'
import * as T from './three.module.min.js'
import {createGrips} from './grip.js'
import {shop,reloading} from './catalog.js'
export function animator(library,frames){
const {clips}=library
const q=new T.Quaternion(),q2=new T.Quaternion(),v=new T.Vector3(),v2=new T.Vector3()
const axes=new T.Quaternion(),turn=new T.Quaternion(),right=new T.Vector3(0,1,0),up=new T.Vector3(0,0,1)
const forward=new T.Vector3(1,0,0)
const barrelAxes=Object.fromEntries(Object.entries(library.weapons).map(([code,[m]])=>[
 code,new T.Vector3(-m[4],-m[5],-m[6]).normalize()
]))
const directions=['n','ne','e','se','s','sw','w','nw']
// Sample local positions and shortest-arc rotations before composing the hierarchy.
function sample(bones,key,time,weight=1,additive=false){
 if(weight<=0)return
 const [offset,count,lo,hi]=clips[key]
 const frame=T.MathUtils.clamp(time,0,1)*(count-1),base=Math.floor(frame),t=frame-base
 const stride=(hi-lo)*7
 let a=offset+stride*base,b=a+(base<count-1?stride:0)
 for(let j=lo;j<hi;j++,a+=7,b+=7){
  const bone=bones[j]
  v.fromArray(frames,a).lerp(v2.fromArray(frames,b),t)
  q.fromArray(frames,a+3).slerp(q2.fromArray(frames,b+3),t)
  if(additive){
   bone.position.addScaledVector(v,weight)
   if(weight<1)q.slerp(q2.identity(),1-weight)
   bone.quaternion.multiply(q)
  }else if(weight===1){bone.position.copy(v);bone.quaternion.copy(q)}
  else{bone.position.lerp(v,weight);bone.quaternion.slerp(q,weight)}
 }
}
const alias={ak47:'ak',m4a1:'m4',m249para:'m249',m3super90:'m3s90',g3sg1:'g3',elite:'elites',he:'gren',flash:'gren',smoke:'gren'}
const armType=code=>alias[code]||(shop[code]?.slot===1?'pistol':code)
const applyGrip=createGrips(library,sample,armType)
function poseBody(actor,a,old,mix,code,models,now,dt){
 const {bones,body}=actor
 const vx=T.MathUtils.lerp(old.p[3],a.p[3],mix),vy=T.MathUtils.lerp(old.p[4],a.p[4],mix)
 const speed=Math.hypot(vx,vy)
 const grounded=!!(mix<.5?old:a).p[6]
 const yaw=body.rotation.z
 const crouch=T.MathUtils.clamp((72-T.MathUtils.lerp(old.p[7],a.p[7],mix))/18,0,1)
 const walking=speed<runThreshold
 actor.walking=walking
 const motion=crouch>.5?'crouch_walk':walking?'walk':'run'
 const dx=body.position.x-actor.x,dy=body.position.y-actor.y
 const travel=Math.hypot(dx,dy)
 actor.x=body.position.x;actor.y=body.position.y
 // Cycle distance from the toe displacement during the planted frames.
 if(grounded&&travel<32)actor.phase=(actor.phase+travel/strideLength(speed,72-18*crouch))%1
 if(a.cycle!=null){
  const from=old.cycle??a.cycle
  actor.phase=(from+cycleDelta(from,a.cycle)*mix+1)%1
 }
 actor.action=code
 actor.stride=grounded?Math.min(1,speed/72):0
 const idle=actor.clock??(now/2000%1)
 sample(bones,'idle_lower',idle)
 sample(bones,'crouch_idle_lower',idle,crouch)
 if(actor.stride>.002){
  if(speed>2){
   const target=(yaw-Math.atan2(vy,vx))*4/Math.PI
   actor.heading=(target%8+8)%8
  }
  const heading=actor.heading||0,first=Math.floor(heading),blend=heading-first
  const suffix='a_'+motion
  const second=blend*actor.stride
  sample(bones,suffix+directions[first],actor.phase,(actor.stride-second)/(1-second))
  sample(bones,suffix+directions[(first+1)%8],actor.phase,second)
 }
 if(!grounded){
  const time=T.MathUtils.clamp((300-T.MathUtils.lerp(old.p[5],a.p[5],mix))/600,.01,.99)
  sample(bones,'jump',time)
  // The jump clip is authored for a standing origin. During an air tuck
  // the origin has already risen 18 units, so retain the crouched pelvis.
  if(crouch>0){
   const jumpZ=bones[0].position.z
   sample(bones,'crouch_idle_lower',time,crouch)
   // Let the knees fold before lowering the pelvis. Linear root motion
   // otherwise pushes a trailing toe below the hull mid-transition.
   bones[0].position.z=T.MathUtils.lerp(jumpZ,bones[0].position.z,crouch)
  }
 }
 // Both sides reconstruct the outgoing clip from the transition tick.
 let from=a.blendFrom
 const blend=from?1-T.MathUtils.smoothstep(actor.frame-from.at,0,7.2):0
 if(blend>0){
  sampleUpper(actor,from={...from,mix:a.mix},from,1,from.code,speed,crouch,motion,idle)
  for(let i=9;i<bones.length;i++){
   actor.transition[i].p.copy(bones[i].position)
   actor.transition[i].q.copy(bones[i].quaternion)
  }
 }
 sampleUpper(actor,a,old,mix,code,speed,crouch,motion,idle)
 if(blend>0){
  for(let i=9;i<bones.length;i++){
   bones[i].position.lerp(actor.transition[i].p,blend)
   bones[i].quaternion.slerp(actor.transition[i].q,blend)
  }
 }
 // A small shared hit reaction decays on simulation ticks.
 const age=actor.frame-a.hurtFrame
 const flinch=age>=0&&age<36?(a.id%2?1:-1)*.04*Math.exp(-age/6):0
 const pitch=T.MathUtils.lerp(old.pitch,a.pitch,mix)
 const pelvis=bones[0].quaternion
 axes.copy(pelvis).invert().multiply(turn.setFromAxisAngle(right,-pitch+flinch))
 axes.multiply(turn.setFromAxisAngle(up,flinch)).multiply(pelvis)
 bones[9].quaternion.premultiply(axes)
 if(code==='none')hang(actor)
 applyGrip(actor,a,code)
 return crouch
}
// Empty hands: the arms hang down and swing against the legs.
const at=new T.Vector3(),end=new T.Vector3(),facing=new T.Quaternion(),above=new T.Quaternion(),heading=new T.Quaternion()
function point(bones,j,k,x,y,z){
 const bone=bones[j]
 bone.getWorldPosition(at);bones[k].getWorldPosition(end)
 bone.parent.getWorldQuaternion(above)
 v.subVectors(end,at).normalize().applyQuaternion(facing.copy(above).invert())
 v2.set(x,y,z).normalize().applyQuaternion(heading).applyQuaternion(facing)
 bone.quaternion.premultiply(turn.setFromUnitVectors(v,v2))
 bone.updateMatrixWorld(true)
}
// The back and shoulders stand as in the rest pose, which faces -y where a body faces +x.
const upright=[9,10,11,12,13,14,15,16,17,18,28,29,30,31],quarter=new T.Quaternion().setFromAxisAngle(up,Math.PI/2)
let rest
function hang(actor){
 const {bones,body}=actor
 body.updateMatrixWorld(true);body.getWorldQuaternion(heading)
 rest??=upright.map(j=>quarter.clone().multiply(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().fromArray(library.actors[0].inverse[j]).invert())))
 upright.forEach((j,k)=>{
  const bone=bones[j]
  bone.parent.getWorldQuaternion(above).invert()
  bone.quaternion.copy(above).multiply(heading).multiply(rest[k])
  bone.updateMatrixWorld(true)
 })
 for(const [side,arm,first,hand,finger] of [[1,16,17,18,19],[-1,29,30,31,32]]){
  const swing=Math.sin((actor.phase+(side>0?0:.5))*2*Math.PI)*actor.stride*.55
  point(bones,arm,first,swing+.03,side*.2,-1)
  point(bones,first,hand,swing*1.25+.28+.25*actor.stride,side*.02,-1)
  point(bones,hand,finger,swing*1.25+.2,side*-.04,-1)
 }
}
function sampleUpper(actor,a,old,mix,code,speed,crouch,motion,idle){
 const {bones}=actor
 const weapon=armType(code.replace('_sil',''))
 const stance=crouch>.5?(speed>8?'crouch_walk':'crouch_idle'):speed>8?motion:'idle'
 const upper=stance+'_upper_'+weapon
 const key=clips[upper]?upper:'idle_upper_pistol'
 const period=clips[key][4]*60
 const upperIdle=period&&actor.frame!=null?(actor.frame%period)/period:idle
 sample(bones,key,speed>8?actor.phase:upperIdle)
 const reload=stance+'_reload_'+weapon
 if(a.reload){
  const left=old.reload>=a.reload?T.MathUtils.lerp(old.reload,a.reload,mix):a.reload
  const {t,stage,part}=reloading(code.replace('_sil',''),a,left)
  if(clips[reload])sample(bones,reload,t)
  else if(clips[reload+'_start']){
   sample(bones,reload+(stage==='insert'?'_loop':'_'+(stage??'start')),part??t)
  }
 }
 const posture=crouch>.5?'crouch':'stand'
 const pull=pinTicks(a)
 // Follow the held pin pull on the same frame clock as the first person arms.
 if(a.prime&&a.prime.key===code){
  const held=T.MathUtils.clamp(((actor.frame??a.prime.start)-a.prime.start),0,pull)
  sample(bones,stance+'_shoot_gren1',held/pull/2)
 }else if(a.throwDelay>24){
  const left=old.throwDelay>=a.throwDelay?T.MathUtils.lerp(old.throwDelay,a.throwDelay,mix):a.throwDelay
  sample(bones,stance+'_shoot_gren1',left>42?(pull+42-left)/pull/2:(60-left)/36)
 }
 if(code==='c4'&&a.progress)sample(bones,posture+'_shoot_c4_layer',T.MathUtils.lerp(old.progress||0,a.progress,mix)/180)
 // The shared clips carry a pelvis rotation that varies with stride and stance.
 // Stabilize the barrel in body space before adding shot kick and aim pitch.
 if(barrelAxes[code]&&!a.reload){
  const pelvis=bones[0].quaternion,spine=bones[9].quaternion
  v.copy(barrelAxes[code]).applyQuaternion(bones[45].quaternion).applyQuaternion(spine).applyQuaternion(pelvis)
  axes.copy(pelvis).invert().multiply(turn.setFromUnitVectors(v,forward)).multiply(pelvis)
  spine.premultiply(axes)
 }
 const age=actor.frame-a.fired
 if(age>=0&&age<72&&a.firedCode===code.replace('_sil','')&&!a.reload){
  const kind=weapon==='elites'?'elites_'+(a.shots%2?'l':'r'):weapon==='pistol'?'pistol':'rifle'
  const layer=weapon==='knife'?(crouch>.5?'stand_crouch_knife_layer':'stand_shoot_knife'+stance+'_layer'):posture+'_shoot_'+kind+'_layer'
  const time=(age*1000/60)/(weapon==='knife'?knifeTime(a.stab):1000*clips[layer][4])
  if(time<1)sample(bones,layer,time,Math.min(1,(1-time)*4),true)
 }
}
return {poseBody,sample}
}
