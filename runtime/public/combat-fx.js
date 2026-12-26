import * as T from './three.module.min.js'
import {library} from './actors.js'
import {tracerEvery} from './catalog.js'
import {throughLens} from './lens.js'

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
 // A short streak that flies from the tip of the gun to where a bullet landed. Rifles and
 // SMGs show every third, pistols and shotguns every one, snipers and Elites none.
 // Flat ribbons that face the camera, all in one draw call.
 const tracerSpeed=6000,tracerLength=110,most=24
 const ribbons=new T.BufferGeometry(),corners=new Float32Array(most*12)
 ribbons.setAttribute('position',new T.BufferAttribute(corners,3).setUsage(T.DynamicDrawUsage))
 ribbons.setIndex(Array.from({length:most},(_,k)=>[0,1,2,2,1,3].map(n=>n+4*k)).flat())
 const glow=new T.Mesh(ribbons,new T.MeshBasicMaterial({color:0xffdf9e,blending:T.AdditiveBlending,transparent:true,opacity:.75,depthWrite:false,fog:false,side:T.DoubleSide}))
 glow.frustumCulled=false;glow.visible=false;scene.add(glow)
 const tracers=Array.from({length:most},()=>({from:new T.Vector3(),to:new T.Vector3(),way:new T.Vector3(),shooter:null,at:0,end:0}))
 let streak=0
 function trace(id,shooter,x,y,z){
  const every=tracerEvery(shooter?.firedCode)
  if(!every||id%every||shooter.suppressed?.[shooter.firedCode]||shooter.firedCode==='tmp')return
  const tracer=tracers[streak++%most]
  tracer.to.set(x,y,z)
  // It leaves with the next frame, once everybody stands where that frame shows them.
  tracer.shooter=shooter;tracer.at=0;tracer.end=Infinity
 }
 // Where the barrel of a shooter ends in the world, as seen on this screen.
 function muzzle(out,shooter,watch,tip,camera,view){
  const actor=actors[shooter.id]
  if(shooter.id===watch.id){
   if(tip)return throughLens(out,tip,camera,view).applyMatrix4(camera.matrixWorld)
  }else if(actor.body.visible&&actor.gun&&library.weapons[actor.current]){
   const tips=library.weapons[actor.current][1]
   actor.gun.updateWorldMatrix(true,false)
   return out.fromArray(tips[shooter.shots%tips.length]).applyMatrix4(actor.gun.matrixWorld)
  }
  const [px,py,pz,,,,,height]=shooter.p
  return out.set(px,py,pz+height-13)
 }
 const near=new T.Vector3(),side=new T.Vector3(),spot=new T.Vector3()
 function flyTracers(watch,tip,camera,view,dt){
  let n=0
  for(const tracer of tracers){
   const {from,to,way}=tracer
   if(tracer.at>=tracer.end)continue
   if(tracer.shooter){
    muzzle(from,tracer.shooter,watch,tip,camera,view);tracer.shooter=null
    tracer.end=way.subVectors(to,from).length();way.divideScalar(tracer.end||1)
    if(tracer.end<96){tracer.at=tracer.end;continue}
   }
   const head=Math.min(tracer.end,tracer.at+tracerLength)
   for(const [k,along] of [tracer.at,head].entries()){
    spot.copy(from).addScaledVector(way,along);near.subVectors(spot,camera.position)
    const away=near.length()
    side.crossVectors(way,near)
    if(side.lengthSq()<1e-6)side.setFromMatrixColumn(camera.matrixWorld,0)
    // As thin next to your gun as further away, and never thinner than a pixel or so.
    side.setLength(Math.max(Math.min(.275,away*.003),away*.0009))
    for(const [m,sign] of [-1,1].entries()){
     const c=(n*4+k*2+m)*3
     corners[c]=spot.x+sign*side.x;corners[c+1]=spot.y+sign*side.y;corners[c+2]=spot.z+sign*side.z
    }
   }
   tracer.at+=tracerSpeed*dt;n++
  }
  glow.visible=n>0
  if(!n)return
  ribbons.setDrawRange(0,n*6);ribbons.attributes.position.needsUpdate=true
 }
 let cursor=0,cloud=0,bearing=0,until=0
 function impact(record,self,players){
  const [id,,by,knife,x,y,z,nx,ny,nz,victim,head,armor]=record
  if(!knife)trace(id,players[by],x,y,z)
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
   for(const t of tracers){t.at=t.end=0;t.shooter=null}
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
 function render(watch,held,tip,light,now,dt,yaw,indicator,camera,view){
  const visible=tip&&show(local,actors[watch.id],held,now,8)
  if(visible){
   local.position.copy(tip)
   light.position.copy(tip);light.intensity=78*local.material.opacity
  }else{local.visible=false;light.intensity=0}
  indicator.style.opacity=T.MathUtils.clamp((until-now)/360,0,1)
  if(until>now)indicator.style.transform='translate(-50%,-50%) rotate('+(yaw-bearing)+'rad)'
  flyTracers(watch,tip,camera,view,dt)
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
