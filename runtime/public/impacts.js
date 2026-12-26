import * as T from './three.module.min.js'
import {assets} from './sound.js'
export function bulletHoles(scene,tex,audio){
 const plane=new T.PlaneGeometry(4.48,4.48)
 const perTexture=40
 const batches=[...new Set(assets.decals)].map(name=>{
  const material=new T.MeshBasicMaterial({
   map:tex(name),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  })
  const mesh=new T.InstancedMesh(plane,material,perTexture)
  mesh.frustumCulled=false;mesh.count=0
  scene.add(mesh)
  return mesh
 })
 const pose=new T.Object3D(),normal=new T.Vector3(),up=new T.Vector3(0,0,1)
 let last=0,round=-1,cursor=0
 return (s,onImpact)=>{
  if(round!==s.round){
   for(const group of batches)group.count=0
   last=cursor=0;round=s.round
  }
  let audible=0
  for(const record of s.impacts||[]){
   const [id,,,knife,x,y,z,nx,ny,nz,victim]=record
   if(id<=last)continue
   last=id
   onImpact(record)
   if(record[13]!=null){
    if(audible++<3)audio.contact(record[13],id,[x,y,z])
    continue
   }
   if(knife||victim!=null)continue
   if(audible++<3)audio.play(id%2?'impact':'impact2',.25,[x,y,z],140)
   const group=batches[cursor%batches.length]
   const slot=Math.floor(cursor/batches.length)%perTexture
   cursor++
   normal.set(nx,ny,nz).normalize()
   pose.position.set(x,y,z).addScaledVector(normal,.06)
   pose.quaternion.setFromUnitVectors(up,normal)
   pose.rotateZ(id*2.39996)
   pose.scale.setScalar(.92+.05*(id%5))
   pose.updateMatrix()
   group.setMatrixAt(slot,pose.matrix)
   group.count=Math.max(group.count,slot+1)
   group.instanceMatrix.needsUpdate=true
  }
 }
}
