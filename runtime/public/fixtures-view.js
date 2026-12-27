// What a map's fixtures look like: panes, the pieces of what breaks, and the garage gate.
import * as T from './three.module.min.js'
import {gateLift} from './fixtures.js'
import {world} from './lighting.js'
const looks={glass:[0xcfe4e6,.6,3.6,.14],cardboard:[0x5f4a30,1,5,.5],plastic:[0x262628,1,3,.7],pottery:[0x6b3623,1,3.4,.7],wood:[0x54402a,1,6,.8]}
// Streaks of light across the glass.
function shine(){
 const c=document.createElement('canvas');c.width=c.height=128
 const g=c.getContext('2d'),s=g.createLinearGradient(0,0,128,128)
 for(const [at,a] of [[0,.04],[.22,.05],[.3,.19],[.36,.06],[.44,.15],[.5,.05],[.72,.04],[.8,.12],[.86,.04],[1,.04]])s.addColorStop(at,'rgba(214,232,238,'+a+')')
 g.fillStyle=s;g.fillRect(0,0,128,128)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace
 return t
}
export async function drawFixtures(scene,map,tex,geometry,audio){
 const panes=[],box=new T.BoxGeometry(1,1,1),look=map.glass&&new T.MeshBasicMaterial({map:shine(),transparent:true,depthWrite:false,side:T.DoubleSide})
 for(const [,...b] of map.glass||[]){
  const pane=new T.Mesh(box,look)
  pane.position.set(...[0,1,2].map(j=>(b[j]+b[j+3])/2));pane.scale.set(...[0,1,2].map(j=>Math.min(b[j+3]-b[j],j<2&&b[j+3]-b[j]<6?.6:1e4)))
  pane.renderOrder=2;scene.add(pane);panes.push(pane)
 }
 let gate
 if(map.gate){
  gate=world(await geometry(map.gate.geo),{...map,ranges:map.gate.ranges},tex)
  gate.frustumCulled=false;scene.add(gate)
 }
 // Pieces: flat chips that fly, fall and lie for a moment.
 const most=140,chips=Object.fromEntries(Object.entries(looks).map(([kind,[color,opacity]])=>{
  const mesh=new T.InstancedMesh(box,new T.MeshLambertMaterial({color,transparent:opacity<1,opacity,emissive:color,emissiveIntensity:.05}),most)
  mesh.count=0;mesh.frustumCulled=false;scene.add(mesh)
  return [kind,{mesh,live:[]}]
 }))
 const pose=new T.Object3D()
 function burst(kind,lo,hi,count,push=[0,0,0]){
  const {live}=chips[kind],[,,size,thick]=looks[kind],r=()=>Math.random()
  for(let k=0;k<count;k++){
   if(live.length>=most)live.shift()
   const s=size*(.4+1.1*r())
   live.push({p:[0,1,2].map(j=>lo[j]+(hi[j]-lo[j])*r()),v:[0,1,2].map(j=>push[j]+(r()-.5)*90+(j===2?20:0)),turn:[r()*6,r()*6,r()*6],spin:[r()*12-6,r()*12-6],size:[s,s*(.5+.6*r()),thick*(.6+.6*r())],floor:lo[2]-(kind==='glass'?60:2)-6*r(),age:0})
  }
 }
 const kinds=new Map(map.fragile?.map(([id,,kind])=>[id,kind])),sizes=new Map(map.loose?.map(l=>[l[0],l[4]]))
 function receive(s,prev,floorAt){
  const fresh=!prev||prev.round!==s.round||prev===s
  if(fresh)for(const c of Object.values(chips))c.live.length=0
  const broken=s.broken||0,before=fresh?broken:prev.broken||0
  panes.forEach((pane,k)=>{
   pane.visible=!(broken>>>k&1)
   if(before>>>k&1||pane.visible)return
   const [,...b]=map.glass[k],lo=b.slice(0,3),hi=b.slice(3)
   burst('glass',lo,hi,46)
   for(const c of chips.glass.live.slice(-46))c.floor=floorAt(c.p)+.3
   audio.play('glass',.5,pane.position.toArray(),420)
  })
  if(fresh)return
  if(s.gate!=null&&prev.gate==null)audio.play('gate',.5,map.gate.at,420)
  for(const [id,kind] of kinds){
   const o=s.debris?.[id],old=prev.debris?.[id]
   if(!o||o[2]>-8000||old&&old[2]<-8000)continue
   const at=old?old.slice(0,3):map.props[id].slice(1,4),r=Math.max(3,(sizes.get(id)??12)*.8)
   const lo=at.map((v,j)=>v-(j===2?0:r)),hi=at.map((v,j)=>v+(j===2?1.4*r:r)),floor=floorAt([at[0],at[1],at[2]+6])
   burst(kind,lo,hi,Math.round(8+r))
   for(const c of chips[kind].live.slice(-Math.round(8+r)))c.floor=floor+.3
   audio.play(kind,.42,at,260)
  }
  for(const [,,,x,y,z,cans] of map.soda||[])for(const id of cans)if(s.debris?.[id]&&!prev.debris?.[id])audio.play('can',.45,[x,y,z],200)
 }
 function render(s,live,dt){
  if(gate)gate.position.z=gateLift(map,{gate:s.gate,frame:live})
  for(const {mesh,live} of Object.values(chips)){
   if(!live.length&&!mesh.count)continue
   while(live.length&&live[0].age>7)live.shift()
   live.forEach((c,k)=>{
    c.age+=dt
    if(c.p[2]>c.floor){
     c.v[2]-=800*dt
     for(let j=0;j<3;j++)c.p[j]+=c.v[j]*dt
     c.turn[0]+=c.spin[0]*dt;c.turn[1]+=c.spin[1]*dt
     if(c.p[2]<=c.floor){c.p[2]=c.floor;c.turn[0]=c.turn[1]=0}
    }
    pose.position.fromArray(c.p);pose.rotation.set(...c.turn);pose.scale.fromArray(c.size).multiplyScalar(Math.min(1,Math.max(0,7-c.age)));pose.updateMatrix()
    mesh.setMatrixAt(k,pose.matrix)
   })
   mesh.count=live.length;mesh.instanceMatrix.needsUpdate=true
  }
 }
 return {receive,render}
}
