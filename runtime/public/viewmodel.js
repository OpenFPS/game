import {paint,dressGloves} from './paint.js'
import {manifest,binary} from './payload.js'
import {studioIndices} from './studio.js'
import {cycleDelta,strideLength} from './gait.js'
import {knifeTime,drawTime,clipTime,pinTicks} from './timing.js'
import {silencerTime,reloading,reloadTicks} from './catalog.js'
import * as T from './three.module.min.js'
import {library} from './actors.js'
import {eyepiece,redDot,sights,clearGlass} from './scope.js'
const tip=new T.Vector3()
const catalog=await manifest('views.json')
const clamp=T.MathUtils.clamp
const one=new T.Vector3(1,1,1)
const q=new T.Quaternion(),next=new T.Quaternion(),pos=new T.Vector3(),to=new T.Vector3()

// From the space of the models to that of the camera.
const axes=new T.Matrix4().set(0,-1,0,0,0,0,1,0,-1,0,0,0,0,0,0,1)

async function build(code,tex){
 const info=catalog[code]
 const bytes=await binary(info.file)
 const group=new T.Group(),bones=Array.from({length:info.bones},()=>new T.Bone())
 const rig=new T.Skeleton(bones)
 // Bones already contain bind-relative transforms in model space.
 const {panes=[],lamps=[]}=sights[code]??{}
 for(const [part,[texture,offset,count,n]] of info.parts.entries()){
  if(lamps.includes(part))continue
  const g=new T.BufferGeometry()
  const raw=new T.InterleavedBuffer(new Float32Array(bytes,offset,count*10),10)
  const skin=new T.InterleavedBuffer(new Uint8Array(bytes,offset,count*40),40)
  for(const [name,dim,index] of [['position',3,0],['normal',3,3],['uv',2,6]]){
   g.setAttribute(name,new T.InterleavedBufferAttribute(raw,dim,index))
  }
  g.setAttribute('skinIndex',new T.InterleavedBufferAttribute(skin,4,32))
  g.setAttribute('skinWeight',new T.InterleavedBufferAttribute(skin,4,36,true))
  g.setIndex(new T.BufferAttribute(studioIndices(n,new Uint32Array(bytes,offset+count*40,n)),1))
  const mesh=new T.SkinnedMesh(g,panes.includes(part)?clearGlass():new T.MeshStandardMaterial({
   map:tex(texture),color:texture?0xffffff:0x313336,side:T.DoubleSide,roughness:.65,metalness:.08
  }))
  mesh.bindMode=T.DetachedBindMode
  mesh.bind(rig,new T.Matrix4());mesh.frustumCulled=false
  mesh.userData.texture=texture
  group.add(mesh)
 }
 const samples=new Float32Array(bytes)
 // The packed P90 cartridge stack sits 4.2 units above its housing.
 // Keep the correction in magazine space as the reload rotates the assembly.
 const stack=code==='p90'&&bones.length===112
 const offsetLocal=stack&&new T.Vector3(0,0,-4.2).applyQuaternion(
  new T.Quaternion().fromArray(samples,info.clips.idle[0]/4+27*7+3).invert())
 const offsetWorld=new T.Vector3()
 let previous,previousFraction=0,changed=-1e4
 const source=bones.map(()=>({p:new T.Vector3(),q:new T.Quaternion()}))
 function pose(action,fraction,now){
  // A second swing may restart the same clip before recovery finishes.
  const restart=fraction<previousFraction-.25
  previousFraction=fraction
  if(code==='knife'&&(previous!==action||restart)){
   changed=previous&&action!=='draw'?now:-1e4
   previous=action
   for(let i=0;i<bones.length;i++)bones[i].matrixWorld.decompose(source[i].p,source[i].q,one)
   one.setScalar(1)
  }
  const blend=1-T.MathUtils.smoothstep(now-changed,0,action==='idle'?180:85)
  let index=0
  const [offset,count]=info.clips[action]||info.clips.idle
  const frame=clamp(fraction,0,1)*(count-1),base=Math.floor(frame),weight=frame-base
  let a=offset/4+base*bones.length*7,b=a+(base<count-1?bones.length*7:0)
  for(const bone of bones){
   pos.fromArray(samples,a).lerp(to.fromArray(samples,b),weight)
   q.fromArray(samples,a+3).slerp(next.fromArray(samples,b+3),weight)
   if(blend>0){pos.lerp(source[index].p,blend);q.slerp(source[index].q,blend)}
   if(stack&&index===27)offsetWorld.copy(offsetLocal).applyQuaternion(q)
   if(stack&&index>=58)pos.add(offsetWorld)
   index++
   bone.matrixWorld.compose(pos,q,one)
   a+=7;b+=7
  }
 }
 group.matrixAutoUpdate=false
 // The scope looks straight ahead when the gun is held still.
 const glass=eyepiece(code)
 if(glass){
  const {bone,place,level}=glass.userData
  pose('idle',0,0)
  level.setFromRotationMatrix(new T.Matrix4().extractRotation(axes.clone().multiply(bones[bone].matrixWorld).multiply(place))).invert()
  group.add(glass)
 }
 const dot=redDot(code)
 if(dot)group.add(dot)
 return {group,glass,dot,pose,bones,clips:info.clips,reset(){
  previous=undefined;previousFraction=0;changed=-1e4
 }}
}

export function createHands(scene,tex,cue){
 const cache=new Map(),retryAt=new Map()
 let progress=-1
 let active,drawAt=0,shotAt=-10000,shots=0,phase=0,bob=0,vertical=0,sway=0,tilt=0,previousYaw,previousPitch
 function preload(code){
  if(!catalog[code]||cache.has(code))return
  cache.set(code,null)
  return build(code,tex).then(model=>{
   model.group.visible=false;scene.add(model.group);cache.set(code,model)
  }).catch(e=>{cache.delete(code);retryAt.set(code,performance.now()+3000);throw e})
 }
 function update(a,code,spec,now,dt,visible,elapsed,local,movement=a.p,frame=0,yaw=a.yaw,pitch=a.pitch,cycle=a.cycle,own=dt){
  // This runs every frame. After a failed download, wait before asking again.
  if(!(performance.now()<retryAt.get(code)))preload(code)?.catch(error=>console.warn(error.message))
  const model=cache.get(code)
  if(active!==model){
   if(active)active.group.visible=false
   active=model;model?.reset();progress=-1;drawAt=now;shotAt=-10000;shots=a.heard??a.shots
  }
  if(!model)return
  const {group,clips}=model
  dressGloves(group,a.glove)
  paint(group,code==='c4'||a.selected||a.throwDelay>24?0:a.finish,true)
  const bare=a.suppressed?.[code]===false
  for(const index of catalog[code].silencer||[])group.children[index].visible=!bare||!!a.attach
  const pose=(action,t)=>{
   model.pose(bare&&clips[action+'_us']?action+'_us':action,t,now)
   // Bolt sounds must still play under a scope, so fire stays on the snapshot clock.
   if(local)cue(code,action==='fire'?'':action,t,drawAt)
  }
  group.visible=visible
  if(!a.reload)progress=-1
  const fired=a.heard??a.shots
  // A shot through a scope shows no gun, but the bolt is worked right after it, in full view.
  if(fired!==shots){if(fired>shots)shotAt=now;shots=fired}
  if(!visible)return
  const pull=pinTicks(a)
  const fire=code==='knife'&&a.stab?'stab':clips.alternate&&shots%2===0?'alternate':'fire'
  const duration=code==='knife'?knifeTime(a.stab):clips[fire]?clipTime(clips[fire]):0
  let lower=0
  if(a.attach&&silencerTime(code.replace('_sil',''),a)){
   pose(bare?'attach':'detach',1-(a.attach-elapsed)/silencerTime(code.replace('_sil',''),a))
  }else if(code==='c4'&&a.progress)pose('fire',(a.progress+elapsed)/180)
  // The last pull frames move both hands off screen for the backswing.
  // Pause on the visible grip until release, then complete the backswing.
  else if(a.prime?.key===code)pose('pull',Math.min(pull,Math.max(0,frame-a.prime.start+elapsed))/(pull+3))
  else if(a.throwDelay>39)pose('pull',(pull+42-a.throwDelay+elapsed)/(pull+3))
  else if(a.throwDelay>24)pose('fire',(39-a.throwDelay+elapsed)/15)
  else if(a.reload){
   // Run at display cadence. Correct snapshot jitter without reversing the clip.
   const total=reloadTicks(code.replace('_sil',''),a,a.shells),target=total-a.reload+elapsed
   if(progress<0||Math.abs(target-progress)>7)progress=target
   else{
    const step=dt*60
    progress+=step*clamp(1+(target-progress-step)*.12,.78,1.22)
   }
   const {t,stage,part}=reloading(code.replace('_sil',''),a,Math.max(0,total-progress))
   if(clips.reload)pose('reload',t)
   else pose(stage??'start',part??t)
  }else if(now-shotAt<duration)pose(fire,(now-shotAt)/duration)
  else if(clips.draw&&now-drawAt<drawTime(code,a)&&shotAt<drawAt){
   const t=(now-drawAt)/drawTime(code,a)
   // The opening flourish releases the handle. Use the gripped recovery
   // and raise both hands together before the first legal attack (250 ms).
   if(code==='knife'){
    lower=12*Math.max(0,1-t/.48)**2
    pose('draw',.56+.44*t)
   }else pose('draw',t)
  }
  // This knife's "idle" is a full inspection with two flips. Stay
  // in the ready pose and use the continuous breathing and movement below.
  else if(code==='knife')pose('idle',0)
  else{
   const period=Math.max(2400,1000*(clips.idle[1]-1)/clips.idle[2])
   pose('idle',((now-Math.max(drawAt,shotAt))%period)/period)
  }
  const speed=Math.min(1,Math.hypot(movement[3],movement[4])/230)
  bob+=(speed*movement[6]-bob)*(1-Math.exp(-dt*17))
  if(movement[6]){
   const velocity=Math.hypot(movement[3],movement[4])
   phase=(phase+dt*velocity/strideLength(velocity,movement[7]))%1
   if(cycle!=null)phase=(phase+cycleDelta(phase,cycle)*(1-Math.exp(-dt*8))+1)%1
  }
  const angle=phase*2*Math.PI
  vertical+=(clamp(-movement[5]/950,-.32,.36)-vertical)*(1-Math.exp(-dt*14))
  // Turning is in the player's own time, also in slow motion.
  const decay=Math.exp(-own*12)
  sway=clamp(sway*decay+Math.sin(yaw-(previousYaw??yaw))*1.2,-.65,.65)
  tilt=clamp(tilt*decay+(pitch-(previousPitch??pitch))*.9,-.47,.47)
  previousYaw=yaw;previousPitch=pitch
  group.matrix.makeRotationZ(.008*bob*Math.cos(angle)+sway*.022).multiply(axes)
  // Bring the grip inward as the arms are cropped. The muzzle uses this
  // same matrix so flashes still track the barrel while bobbing.
  const inset=code==='elite'?0:spec?.slot===1?.52:.72
  group.matrix.setPosition(sway+.19*bob*Math.sin(angle)-inset,-.48-lower-tilt+vertical+.14*bob*Math.sin(angle*2)+.04*Math.sin(now*.00165),-1)
  group.matrixWorldNeedsUpdate=true
  for(const lens of [model.glass,model.dot])lens?.matrix.multiplyMatrices(model.bones[lens.userData.bone].matrixWorld,lens.userData.place)
  const tips=library.view[code]
  if(tips){
   const [bone,point]=tips[a.shots%tips.length]
   return tip.fromArray(point).applyMatrix4(model.bones[bone].matrixWorld).applyMatrix4(group.matrix)
  }
 }
 // The glass of the scope in view, if any.
 return {preload,update,get glass(){return active?.group.visible?active.glass:undefined}}
}
