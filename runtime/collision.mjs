// Build the collision data of a map from plain shapes, without any map editor.
//
//   const data=buildCollision({solids:[box([0,0,-16],[2048,2048,0]),ramp(...)],props:map.props})
//
// `solids` are convex: each a list of planes [nx,ny,nz,distance], where a point is
// inside when n·p <= distance for all of them. Write the result as map.collision.
// Bullets go through thin solids. Say what one is made of with made('wood',box(...)); the
// names are in materials.mjs, and the default is concrete.
// Players, bullets, grenades, weapons, bodies and props all collide with it.
import {materialCode} from './materials.mjs'
import {mobileSolid} from './public/solids.js'
import * as T from './public/three.module.min.js'
const rad=Math.PI/180

export const box=([x0,y0,z0],[x1,y1,z1])=>[[-1,0,0,-x0],[1,0,0,x1],[0,-1,0,-y0],[0,1,0,y1],[0,0,-1,-z0],[0,0,1,z1]]
export const made=(material,planes)=>Object.assign([...planes],{code:materialCode(material)})
// A box whose top slopes from z0 at one end of `axis` ('x' or 'y') to z1 at the other.
export function ramp([x0,y0,z0],[x1,y1,z1],axis='x',up=1){
 const j=axis==='x'?0:1,run=[x1-x0,y1-y0][j],length=Math.hypot(run,z1-z0),n=[0,0,run/length]
 n[j]=-up*(z1-z0)/length
 const low=[x0,y0,z0];low[j]=up>0?low[j]:[x1,y1][j]
 return [...box([x0,y0,z0],[x1,y1,z1]),[...n,n[0]*low[0]+n[1]*low[1]+n[2]*low[2]]]
}
// Barrels, tyres and axles are 24-sided brushes that the engine moves about.
function propSolid([name,x,y,z,pitch,yaw,roll]){
 const [half,radius,middle]=name.includes('barrel')?[[14,14,22.5],14,22.5]:name.includes('tire')?[[14,5,14],14,0]:[[5,30,5],5,0]
 const axis=name.includes('barrel')?2:1,[u,v]=[0,1,2].filter(j=>j!==axis),planes=[]
 for(let j=0;j<3;j++)for(const side of [-1,1]){const n=[0,0,0];n[j]=side;planes.push([...n,half[j]+(j===2?side*middle:0)])}
 for(let k=0;k<18;k++){const n=[0,0,0];n[u]=Math.cos(k*Math.PI/9);n[v]=Math.sin(k*Math.PI/9);planes.push([...n,radius])}
 const turn=new T.Matrix4().makeRotationFromEuler(new T.Euler(roll*rad,pitch*rad,yaw*rad,'ZYX')),p=new T.Vector3()
 return planes.map(([a,b,c,d])=>{p.set(a,b,c).applyMatrix4(turn);return [p.x,p.y,p.z,d+p.x*x+p.y*y+p.z*z]})
}
// Corners are where three planes meet inside all the others.
function bounds(planes){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],n=planes.length
 for(let a=0;a<n;a++)for(let b=a+1;b<n;b++)for(let c=b+1;c<n;c++){
  const [A,B,C]=[planes[a],planes[b],planes[c]]
  const bc=[B[1]*C[2]-B[2]*C[1],B[2]*C[0]-B[0]*C[2],B[0]*C[1]-B[1]*C[0]],det=A[0]*bc[0]+A[1]*bc[1]+A[2]*bc[2]
  if(Math.abs(det)<1e-6)continue
  const ca=[C[1]*A[2]-C[2]*A[1],C[2]*A[0]-C[0]*A[2],C[0]*A[1]-C[1]*A[0]],ab=[A[1]*B[2]-A[2]*B[1],A[2]*B[0]-A[0]*B[2],A[0]*B[1]-A[1]*B[0]]
  const p=[0,1,2].map(j=>(A[3]*bc[j]+B[3]*ca[j]+C[3]*ab[j])/det)
  if(planes.every(q=>q[0]*p[0]+q[1]*p[1]+q[2]*p[2]<=q[3]+.01))for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],p[j]);hi[j]=Math.max(hi[j],p[j])}
 }
 if(!lo.concat(hi).every(Number.isFinite))throw Error('A solid is empty or not closed')
 return [...lo,...hi]
}
export function buildCollision({solids,props=[]}){
 const all=[...solids,...props.filter(p=>mobileSolid(p[0])).map(propSolid)]
 if(!all.length)throw Error('A map needs at least one solid')
 const out=[0],items=all.map(planes=>{
  // The engine tells movable props apart by their 24 planes.
  const code=planes.code??0
  if(planes.length===24&&solids.includes(planes))planes=[...planes,planes[0]]
  const ref=out.length
  out.push(planes.length,code,...planes.flat())
  return {ref,bounds:bounds(planes)}
 })
 out[0]=out.length
 // Binary tree in depth-first order: bounds, where to go on a miss, and the solid.
 const add=list=>{
  const at=out.length,around=[0,1,2,3,4,5].map(j=>(j<3?Math.min:Math.max)(...list.map(i=>i.bounds[j])))
  out.push(...around,0,list.length===1?list[0].ref:0)
  if(list.length>1){
   const axis=[0,1,2].sort((a,b)=>around[b+3]-around[b]-around[a+3]+around[a])[0]
   list.sort((a,b)=>a.bounds[axis]+a.bounds[axis+3]-b.bounds[axis]-b.bounds[axis+3])
   add(list.slice(0,list.length>>1));add(list.slice(list.length>>1))
  }
  out[at+6]=out.length
 }
 add(items)
 if(out.length>1e6)throw Error('Map collision is too large')
 return new Float32Array(out)
}
