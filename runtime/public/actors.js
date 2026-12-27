import {paint,dressGloves} from './paint.js'
import {manifest,binary} from './payload.js'
import {studioIndices} from './studio.js'
import * as T from './three.module.min.js'
export const library=await manifest('players.json')
const bytes=await binary(library.file)
const frames=new Float32Array(bytes)
const {parents}=library
import {ragdoll,plantFeet} from './body-physics.js'
import {animator} from './kinematics.js'
const {poseBody,sample}=animator(library,frames)
// The reduced skeleton binds the ring and little fingers directly to
// the wrist. Give their distal vertices a shared knuckle pivot. Work
// on a copy so the packed player data stays reusable by other scenes.
function fingerWeights(actor,skin,raw){
 const wrist=new T.Matrix4().fromArray(actor.inverse[31]),p=new T.Vector3()
 let copy
 for(let i=0;i<raw.count;i++){
  const j=i*40
  if(skin.array[j+32]!==31)continue
  p.fromArray(raw.array,i*10).applyMatrix4(wrist)
  if(p.x<=3.7||p.z<=.05)continue
  copy??=skin.array.slice()
  for(let n=32;n<36;n++)if(copy[j+n]===31)copy[j+n]=parents.length
 }
 return copy?new T.InterleavedBuffer(copy,40):skin
}
function meshes(actor,tex){
 return actor.parts.map(([texture,offset,count,indices])=>{
  const g=new T.BufferGeometry()
  const raw=new T.InterleavedBuffer(new Float32Array(bytes,offset,count*10),10)
  const skin=fingerWeights(actor,new T.InterleavedBuffer(new Uint8Array(bytes,offset,count*40),40),raw)
  for(const [name,dim,index] of [['position',3,0],['normal',3,3],['uv',2,6]])
   g.setAttribute(name,new T.InterleavedBufferAttribute(raw,dim,index))
  g.setAttribute('skinIndex',new T.InterleavedBufferAttribute(skin,4,32))
  g.setAttribute('skinWeight',new T.InterleavedBufferAttribute(skin,4,36,true))
  g.userData.texture=texture
  g.setIndex(new T.BufferAttribute(studioIndices(indices,new Uint32Array(bytes,offset+count*40,indices)),1))
  return [g,new T.MeshStandardMaterial({map:tex(texture),color:texture?0xffffff:0x53575a,side:T.DoubleSide,roughness:.85})]
 })
}
const templatesByTexture=new WeakMap()
export function makeActors(scene,tex,icon,count=6){
 if(!templatesByTexture.has(tex))templatesByTexture.set(tex,library.actors.map(actor=>meshes(actor,tex)))
 const templates=templatesByTexture.get(tex)
 return Array.from({length:count},(_,id)=>{
  const body=new T.Group(),team=id%2
  const bones=parents.map(()=>new T.Bone())
  parents.forEach((parent,j)=>(parent<0?body:bones[parent]).add(bones[j]))
  const fingers=new T.Bone()
  bones[31].add(fingers)
  const outfits=[]
  let active
  function dress(model=0){
   const index=team+2*model
   if(active===index)return
   if(active!=null)body.remove(...outfits[active])
   if(!outfits[index]){
    const inverses=library.actors[index].inverse.map(data=>data?new T.Matrix4().fromArray(data):new T.Matrix4())
    const skeleton=new T.Skeleton([...bones,fingers],[...inverses,inverses[31].clone()])
    outfits[index]=templates[index].map(([geometry,material])=>{
     const mesh=new T.SkinnedMesh(geometry,material.clone())
     mesh.userData.texture=geometry.userData.texture
     mesh.bind(skeleton,new T.Matrix4());mesh.frustumCulled=false
     return mesh
    })
   }
   active=index;body.add(...outfits[index])
  }
  dress()
  body.visible=false;scene.add(body)
  const marker=new T.Sprite(icon)
  marker.scale.setScalar(16);body.add(marker)
  const transition=bones.map(()=>({p:new T.Vector3(),q:new T.Quaternion()}))
  return {body,bones,fingers,dress,transition,marker,guns:{},stride:0,phase:id/6}
 })
}
// Hostages: one body each, nothing in their hands. The map brings a few more people than it needs, and who
// is held changes with the round. Everyone in a match works it out alike, so nobody has to be told.
export function heldPeople(round,count,all){
 const order=Array.from({length:all},(_,k)=>k)
 let r=Math.imul(round+1,0x9e3779b1)>>>0
 for(let k=0;k<count;k++){
  r=Math.imul(r^r>>>15,0x2c1b3c6d)>>>0
  const j=k+(r>>>7)%(all-k);[order[k],order[j]]=[order[j],order[k]]
 }
 return order.slice(0,count)
}
// Each person is points once and corners at three levels of detail: [at, points, [at, corners] ...].
function meshesOf([image,parts],data,tex){
 const map=tex(image)
 return parts.map(([at,count,...levels],hair)=>{
  const raw=new T.InterleavedBuffer(new Float32Array(data,at,count*10),10),skin=new T.InterleavedBuffer(new Uint8Array(data,at,count*40),40)
  const material=new T.MeshStandardMaterial({map,roughness:hair?.55:.82,side:hair?T.DoubleSide:T.FrontSide})
  if(hair){ // The shape of the strands is a small grey picture in the same sheet.
   material.alphaTest=.42
   material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    vec2 lock=(vMapUv*vec2(1536.,1024.)-vec2(1280.,768.))/256.;
    diffuseColor.a=texture2D(map,(vec2(1408.,640.)+1.+lock*126.)/vec2(1536.,1024.)).g;`)}
  }
  return {material,shapes:levels.map(([from,n])=>{
   const g=new T.BufferGeometry()
   for(const [name,dim,index] of [['position',3,0],['normal',3,3],['uv',2,6]])g.setAttribute(name,new T.InterleavedBufferAttribute(raw,dim,index))
   g.setAttribute('skinIndex',new T.InterleavedBufferAttribute(skin,4,32));g.setAttribute('skinWeight',new T.InterleavedBufferAttribute(skin,4,36,true))
   g.setIndex(new T.BufferAttribute(new Uint16Array(data,from,n),1))
   return g
  })}
 })
}
export function makeCivilians(scene,count,people,data,tex){
 const looks=people.list.map(p=>meshesOf(p,data,tex))
 const inverses=library.actors[0].inverse.map(data=>data?new T.Matrix4().fromArray(data):new T.Matrix4())
 return Array.from({length:count},(_,k)=>{
  const body=new T.Group(),bones=parents.map(()=>new T.Bone()),fingers=new T.Bone()
  parents.forEach((parent,j)=>(parent<0?body:bones[parent]).add(bones[j]))
  const skeleton=new T.Skeleton(bones,inverses),meshes=[0,1].map(()=>{
   const mesh=new T.SkinnedMesh(looks[k][0].shapes[0],looks[k][0].material)
   mesh.bind(skeleton,new T.Matrix4());mesh.frustumCulled=false;body.add(mesh)
   return mesh
  })
  // Whose face it is this round, and how fine it has to be from here.
  function show(who,level){
   meshes.forEach((mesh,i)=>{
    const part=looks[who][i]
    mesh.visible=!!part
    if(part){mesh.geometry=part.shapes[level];mesh.material=part.material}
   })
  }
  show(k%looks.length,0)
  body.visible=false;scene.add(body)
  return {body,show,bones,fingers,marker:new T.Object3D(),transition:bones.map(()=>({p:new T.Vector3(),q:new T.Quaternion()})),guns:{},stride:0,phase:k/4}
 })
}
export function poseCivilian(actor,a,old,mix,now,dt,sim){
 poseBody(actor,a,old,mix,'none',null,now,dt)
 if(sim)plantFeet(actor,sim,(mix<.5?old:a).p[6],a.landedAt)
}
function heldModel(actor,code,models){
 if(actor.current===code&&actor.gun.visible)return
 if(actor.gun)actor.gun.visible=false
 actor.gun=null;actor.current=null
 const gear=library.gear[code],model=models[gear?.[2]?code+"_held":code]
 if(!model)return
 let gun=actor.guns[code]
 if(!gun){
  gun=actor.guns[code]=model.clone()
  const mount=gear?.[1]||library.weapons[code]?.[0]
  if(mount){gun.matrixAutoUpdate=false;gun.matrix.fromArray(mount)}
  actor.bones[gear?.[0]??45].add(gun)
 }
 actor.current=code;actor.gun=gun;gun.visible=true
}
export function poseActor(actor,a,old,mix,code,models,now,dt,sim){
 actor.dress(a.model)
 dressGloves(actor.body,a.glove,a.model)
 const crouch=poseBody(actor,a,old,mix,code,models,now,dt)
 const curl=actor.curl
 actor.fingers.rotation.z=-curl
 actor.fingers.position.set(4*(1-Math.cos(curl))+.8*Math.sin(curl),4*Math.sin(curl)-.8*(1-Math.cos(curl)),0)
 if(sim)plantFeet(actor,sim,(mix<.5?old:a).p[6],a.landedAt)
 actor.marker.position.z=87-17*crouch
 heldModel(actor,code,models)
 paint(actor.gun,code==='knife'||code===a.loadout[a.weapon]||code===a.loadout[a.weapon]+'_sil'?a.finish:0)
 if(actor.gun&&a.throwDelay>24&&a.throwDelay<=36)actor.gun.visible=false
}

export function fallen(actor,a,now,sim,old,mix){
 const {body,marker,bones,gun}=actor
 body.position.fromArray(a.p);body.rotation.z=a.yaw
 marker.visible=false
 if(gun)gun.visible=false
 const age=Math.max(0,now-actor.fellAt)
 if(sim&&actor.action)return ragdoll(actor,a,age,sim,old,mix)
 sample(bones,'death1',age/1500,Math.min(1,age/110))
}
