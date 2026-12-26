import * as T from './three.module.min.js'
import {library} from './actors.js'
import {tracerEvery} from './catalog.js'

export function combatFX(scene,hands,actors,tex){
 const flame=library.flash.map(name=>tex(name))
 const burst=()=>{
  const sprite=new T.Sprite(new T.SpriteMaterial({map:flame[0],blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false}))
  sprite.visible=false
  sprite.renderOrder=3
  return sprite
 }
 const local=burst()
 hands.add(local)
 for(const actor of actors)actor.flash=burst()
 const geo=new T.BoxGeometry(1,1,1)
 const materials=[0xa1170d,0x691509,0xffd37a,0xfff2ce,0xd8bf93,0xb9986c].map(color=>new T.MeshBasicMaterial({color}))
 const particles=Array.from({length:48},()=>{
  const mesh=new T.Mesh(geo,materials[0])
  scene.add(mesh);mesh.visible=false
  return {mesh,velocity:new T.Vector3()}
 })
 const dust=tex(library.dust),strike=tex(library.strike)
 const clouds=Array.from({length:10},()=>{
  const sprite=new T.Sprite(new T.SpriteMaterial({map:dust,depthWrite:false,transparent:true}))
  sprite.visible=false;scene.add(sprite)
  return {sprite}
 })
 // A short streak that flies from the shooter to where a bullet landed. Rifles and
 // SMGs show every third, pistols and shotguns every one, snipers and Elites none.
 const tracerSpeed=6000,tracerLength=110
 const glow=new T.MeshBasicMaterial({color:0xffdf9e,blending:T.AdditiveBlending,transparent:true,opacity:.6,depthWrite:false,fog:false})
 const tracers=Array.from({length:24},()=>{
  const mesh=new T.Mesh(geo,glow)
  mesh.visible=false;scene.add(mesh)
  return {mesh,from:new T.Vector3(),way:new T.Vector3(),at:0,end:0}
 })
 const hit=new T.Vector3()
 let streak=0
 function trace(id,shooter,self,x,y,z){
  const every=tracerEvery(shooter?.firedCode)
  if(!every||id%every||shooter.suppressed?.[shooter.firedCode]||shooter.firedCode==='tmp')return
  const tracer=tracers[streak++%tracers.length],{mesh,from,way}=tracer
  const [px,py,pz,,,,,height]=shooter.p
  way.subVectors(hit.set(x,y,z),from.set(px,py,pz+height-13))
  const range=way.length()
  // Your own start further out, clear of the gun in view.
  tracer.at=shooter.id===self?70:24;tracer.end=range
  if(range<tracer.at+tracerLength){tracer.at=range;return}
  way.divideScalar(range)
  mesh.position.copy(from);mesh.lookAt(hit)
 }
 let cursor=0,cloud=0,bearing=0,until=0
 function impact(record,self,players){
  const [id,,by,knife,x,y,z,nx,ny,nz,victim,head,armor]=record
  if(!knife)trace(id,players[by],self,x,y,z)
  if(victim!=null)actors[victim].impulse=[-nx,-ny,-nz]
  if(victim===self){
   bearing=Math.atan2(ny,nx);until=performance.now()+480
   return
  }
  if(knife&&victim==null&&record[13]==null)return
  const puff=clouds[cloud++%clouds.length],{sprite}=puff
  const flesh=victim!=null&&!armor
  sprite.material.map=flesh?strike:dust
  sprite.material.rotation=id*2.4
  sprite.material.color.set(flesh?0xffffff:armor?0x9aabae:0xe2cfa8)
  sprite.position.set(x+2*nx,y+2*ny,z+2*nz)
  sprite.visible=true
  puff.age=0;puff.duration=flesh?.18:armor?.16:.32
  puff.size=flesh?23:armor?14:24
  const count=victim==null?4:head?13:9
  for(let i=0;i<count;i++){
   const p=particles[cursor++%particles.length],{mesh,velocity}=p
   const spark=(armor||record[13]!=null)&&i%2===0
   mesh.material=materials[(spark?2:victim==null?4:0)+(i&1)]
   mesh.visible=true
   mesh.position.set(x+nx,y+ny,z+nz)
   const angle=i*2.4+id,r=28+12*(i%4)
   velocity.set(nx*r+Math.cos(angle)*54,ny*r+Math.sin(angle)*54,nz*r+Math.cos(2*angle)*60+30)
   mesh.rotation.set(angle,angle*2,angle*3)
   p.life=p.duration=.14+.03*(i%5)
   p.size=spark?.66:victim==null?.9:1.5
  }
 }
 function shot(a,code,index){
  actors[a.id].shot=code==='knife'||code==='tmp'||a.suppressed?.[code]||code.endsWith('_sil')?null:{at:performance.now(),code,index}
 }
 // Your own shots up to `heard` have been shown already.
 function receive(s,prev,worldCode,self,heard=0){
  const now=performance.now()
  if(!prev){
   until=0
   for(const p of clouds)p.sprite.visible=false
   for(const t of tracers)t.at=t.end
   for(const p of particles)p.mesh.visible=false
  }
  for(const a of s.players){
   const actor=actors[a.id],old=prev?.players[a.id]
   if(!old){
    actor.stride=0
    actor.fellAt=actor.shot=actor.action=null
    actor.walking=actor.heading=actor.x=actor.y=undefined;actor.impulse=actor.ragdoll=null
    actor.flash.visible=false
    continue
   }
   if(!a.hp&&old.hp)actor.fellAt=now
   const code=worldCode(a)
   if(a.shots>old.shots&&(library.weapons[code]||code==="knife")&&!(a.id===self&&a.shots<=heard))shot(a,code,a.shots)
  }
 }
 function show(sprite,actor,code,now,size){
  const shot=actor.shot,age=shot?Math.max(0,now-shot.at):Infinity
  sprite.visible=age<88&&shot.code===code
  if(!sprite.visible)return false
  const seed=shot.index+actor.phase*5
  sprite.material.map=flame[shot.index%flame.length]
  sprite.material.rotation=seed*2.4
  sprite.material.opacity=Math.min(1,(88-age)/54)
  sprite.scale.setScalar(size*(1-age*.004))
  return true
 }
 function world(actor,now){
  const {gun,current,flash}=actor
  if(!show(flash,actor,current,now,21))return
  if(flash.parent!==gun)gun.add(flash)
  const tips=library.weapons[current][1]
  flash.position.fromArray(tips[actor.shot.index%tips.length])
 }
 function render(watch,held,tip,light,now,dt,yaw,indicator){
  const visible=tip&&show(local,actors[watch.id],held,now,8)
  if(visible){
   local.position.copy(tip)
   light.position.copy(tip);light.intensity=78*local.material.opacity
  }else{local.visible=false;light.intensity=0}
  indicator.style.opacity=T.MathUtils.clamp((until-now)/360,0,1)
  if(until>now)indicator.style.transform='translate(-50%,-50%) rotate('+(yaw-bearing)+'rad)'
  for(const tracer of tracers){
   const {mesh,from,way,at,end}=tracer
   mesh.visible=at<end
   if(!mesh.visible)continue
   const head=Math.min(end,at+tracerLength)
   mesh.position.copy(from).addScaledVector(way,(at+head)/2)
   mesh.scale.set(.55,.55,head-at)
   tracer.at+=tracerSpeed*dt
  }
  for(const puff of clouds){
   const {sprite}=puff
   if(!sprite.visible)continue
   puff.age+=dt
   const t=puff.age/puff.duration
   if(t>=1){sprite.visible=false;continue}
   sprite.scale.setScalar(puff.size*(.52+.7*t))
   sprite.material.opacity=(1-t)*.88
   sprite.position.z+=dt*12
  }
  for(const p of particles){
   if(!p.mesh.visible)continue
   p.life-=dt
   if(p.life<=0){p.mesh.visible=false;continue}
   p.velocity.z-=370*dt
   p.mesh.position.addScaledVector(p.velocity,dt)
   p.mesh.rotation.x+=dt*15
   const size=p.size*p.life/p.duration
   p.mesh.scale.set(size,size,size*2)
  }
 }
 return {receive,impact,world,render,shot}
}
