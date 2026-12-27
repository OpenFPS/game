// The office workers. Their bodies are made here, ring by ring, around the skeleton that every player
// shares, so they walk and fall with the same clips. In the rest pose a body faces -y with its arms out.
import * as T from './three.module.min.js'
const looks=[
 {shirt:0xd9dfe6,tie:0x7a1f24,trousers:0x2c323c,hair:0x33241a,skin:0xc99373,glasses:true},
 {shirt:0x9fb7cf,tie:0x22314f,trousers:0x4a4236,hair:0x15120f,skin:0x8a5b41},
 {shirt:0xe4dfd0,tie:0x2f5a43,trousers:0x35302b,hair:0x8a6a3e,skin:0xdaa98a,glasses:true},
 {shirt:0xc5b9cf,tie:0x3a2c46,trousers:0x272c34,hair:0x5b5550,skin:0xb98263}
]
const shoes=0x1b1511,belt=0x17110d
export function civilian(index){
 const look=looks[index%looks.length],position=[],color=[],bone=[],weight=[],faces=[],paint=new T.Color()
 function vertex(p,tint,bones){
  position.push(...p);paint.set(tint);color.push(paint.r,paint.g,paint.b)
  const total=bones.reduce((s,[,w])=>s+w,0)
  for(let k=0;k<4;k++){bone.push(bones[k]?.[0]??0);weight.push((bones[k]?.[1]??0)/total)}
  return position.length/3-1
 }
 // A limb: rings of `sides` points across the way from one centre to the next. Each ring is
 // [centre, half width, half depth, colour, bones]. `ahead` is where the depth points.
 function limb(rings,sides=12,ahead=[0,-1,0]){
  const way=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),rows=[]
  rings.forEach(([c,wide,deep,tint,bones],k)=>{
   const a=rings[Math.max(0,k-1)][0],b=rings[Math.min(rings.length-1,k+1)][0]
   way.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
   v.set(...ahead);v.addScaledVector(way,-v.dot(way)).normalize();u.crossVectors(way,v)
   rows.push(Array.from({length:sides},(_,j)=>{
    const s=Math.sin(2*Math.PI*j/sides)*wide,t=Math.cos(2*Math.PI*j/sides)*deep
    return vertex([0,1,2].map(i=>c[i]+u.getComponent(i)*s+v.getComponent(i)*t),tint,bones)
   }))
  })
  for(let k=1;k<rows.length;k++)for(let j=0;j<sides;j++){
   const n=(j+1)%sides,[a,b,c,d]=[rows[k-1][j],rows[k-1][n],rows[k][j],rows[k][n]]
   faces.push(a,b,c,b,d,c)
  }
  for(const [row,flip] of [[rows[0],true],[rows.at(-1),false]])for(let j=1;j<sides-1;j++)faces.push(row[0],...(flip?[row[j+1],row[j]]:[row[j],row[j+1]]))
 }
 // A rounded lump. `cut` leaves out part of it, `tint` may depend on the place.
 function lump(c,r,bones,tint,shape=p=>p,rows=9,sides=14){
  const ids=[]
  for(let k=0;k<=rows;k++)for(let j=0;j<sides;j++){
   const a=Math.PI*k/rows,b=2*Math.PI*j/sides,p=shape([Math.sin(a)*Math.sin(b),-Math.sin(a)*Math.cos(b),Math.cos(a)])
   ids.push(vertex(p.map((x,i)=>c[i]+x*r[i]),typeof tint==='function'?tint(p):tint,bones))
  }
  for(let k=0;k<rows;k++)for(let j=0;j<sides;j++){
   const n=(j+1)%sides,[a,b,d,e]=[k*sides+j,k*sides+n,(k+1)*sides+j,(k+1)*sides+n].map(i=>ids[i])
   faces.push(a,d,b,b,d,e)
  }
 }
 const {shirt,tie,trousers,hair,skin}=look
 limb([
  [[0,.4,36.6],5.6,4.3,trousers,[[0,1]]],[[0,.4,40],6.7,4.7,trousers,[[0,1]]],[[0,.7,43],6.3,4.5,trousers,[[0,1],[9,.5]]],
  [[0,.75,43.05],6.4,4.6,belt,[[0,1],[9,.5]]],[[0,.8,44.4],6.35,4.6,belt,[[0,.5],[9,1]]],[[0,.8,44.45],6.4,4.7,shirt,[[0,.5],[9,1]]],
  [[0,1,48],6.6,4.8,shirt,[[10,1]]],[[0,1.2,52],7.2,5,shirt,[[11,1]]],[[0,1.4,56.5],7.8,5,shirt,[[11,.5],[12,.8]]],
  [[0,1.6,60],7.7,4.5,shirt,[[12,1]]],[[0,1.8,62.2],5.6,3.7,shirt,[[12,1]]],[[0,1.7,63.6],3.3,3.1,shirt,[[12,1],[13,.4]]],[[0,1.4,64.8],2.7,2.8,shirt,[[12,.4],[13,1]]]],16)
 limb([[[0,1.6,63],2.1,2.3,skin,[[13,1]]],[[0,.6,68.4],2.2,2.5,skin,[[13,.5],[14,1]]]],10)
 // The tie lies on the front of the shirt.
 const front=[[64.2,-1.5,.75],[62.6,-2.3,.8],[60,-3.05,.95],[56.5,-3.75,1.15],[52,-3.95,1.35],[48,-3.95,1.5],[46.4,-3.9,.3]]
 limb(front.map(([z,y,w],k)=>[[0,y,z],w,.22,tie,z>61?[[12,1]]:z>54?[[11,.5],[12,.8]]:z>50?[[11,1]]:[[10,1]]]),6)
 for(const s of [1,-1]){
  const [thigh,calf,foot,toe,upper,fore,hand,tip]=s>0?[1,2,3,4,16,17,18,19]:[5,6,7,8,29,30,31,32],clavicle=s>0?15:28
  limb([[[3.3*s,.2,40.5],3.5,4.3,trousers,[[0,.7],[thigh,1]]],[[3.9*s,0,35],3.5,4,trousers,[[thigh,1]]],[[4.05*s,.2,27],2.9,3.2,trousers,[[thigh,1]]],
   [[4.1*s,.4,21.6],2.5,2.8,trousers,[[thigh,1],[calf,1]]],[[4.15*s,1,14],2.4,2.7,trousers,[[calf,1]]],[[4.2*s,1.6,6],2.2,2.5,trousers,[[calf,1]]],[[4.2*s,1.7,3.4],2.35,2.8,trousers,[[calf,.6],[foot,1]]]],10)
  lump([4.35*s,-1.1,1.55],[1.85,5.3,1.75],[[foot,1],[toe,.3]],shoes,([x,y,z])=>[x*(y>0?.85:1),y,z<0?z*.88:z*(y<0?.72:1.1)],7,10)
  limb([[[5*s,1.8,60.6],2.5,2.6,shirt,[[clavicle,1],[12,1]]],[[7.6*s,2,60.1],2.6,2.7,shirt,[[upper,1],[clavicle,1.2]]],[[9.4*s,2.1,58.7],2.55,2.6,shirt,[[upper,1],[clavicle,.3]]],[[11.5*s,2.2,56.7],2.35,2.35,shirt,[[upper,1]]],
   [[15.9*s,2.6,51.6],2,2.05,shirt,[[upper,1],[fore,1]]],[[19.5*s,2.5,47.3],1.8,1.85,shirt,[[fore,1]]],[[22.4*s,2.4,43.8],1.55,1.6,shirt,[[fore,1]]],[[22.45*s,2.4,43.75],1.1,1.2,skin,[[fore,1],[hand,.5]]],[[23.4*s,2.4,42.6],1.05,1.35,skin,[[hand,1]]]],10)
  limb([[[23.3*s,2.4,42.7],.95,1.3,skin,[[hand,1]]],[[24.7*s,2.2,41.2],1,1.75,skin,[[hand,1]]],[[26*s,2,39.8],.85,1.6,skin,[[hand,.5],[tip,1]]],[[26.9*s,2,37.6],.6,1.3,skin,[[tip,1]]],[[26.8*s,2.2,36.6],.35,.8,skin,[[tip,1]]]],8)
  limb([[[23.7*s,1.3,41.8],.5,.5,skin,[[hand,1]]],[[23.9*s,.2,40],.42,.42,skin,[[hand,1]]],[[23.9*s,-.2,39],.25,.25,skin,[[hand,1]]]],6)
  lump([3.05*s,.4,70.6],[.5,.85,1.25],[[14,1]],skin,p=>p,5,7)
 }
 const head=[[14,1]]
 lump([0,-.35,70.9],[3.15,3.85,4.75],head,([x,y,z])=>z<-.86?new T.Color(skin).multiplyScalar(.9).getHex():skin,([x,y,z])=>[x*(z<-.2?1+.28*(z+.2):1),y*(z<-.35&&y>0?.72:1)-(z<-.5&&y<0?-.05:0),z],14,18)
 // Nose, eyes, brows and mouth.
 limb([[[0,-3.7,71.3],.3,.35,skin,head],[[0,-4.45,69.9],.55,.55,skin,head],[[0,-4.1,69.4],.6,.4,skin,head]],7)
 for(const s of [1,-1]){
  lump([1.2*s,-3.62,71.2],[.52,.32,.3],head,0xe9e4dc,p=>p,5,8);lump([1.2*s,-3.86,71.2],[.24,.16,.26],head,0x201812,p=>p,4,6)
  limb([[[.6*s,-3.95,72.15],.2,.2,hair,head],[[1.3*s,-3.85,72.35],.22,.2,hair,head],[[2*s,-3.4,72.1],.15,.15,hair,head]],5,[0,-1,0])
  if(look.glasses){
   const ring=Array.from({length:9},(_,k)=>{const a=k*Math.PI/4;return [[1.25*s+.92*Math.cos(a),-4.15+.12*Math.abs(Math.cos(a)),71.15+.74*Math.sin(a)],.1,.1,0x15161a,head]});limb(ring,4,[0,-1,.01])
   limb([[[2.1*s,-3.95,71.4],.1,.1,0x15161a,head],[[3.1*s,-1,71.4],.1,.1,0x15161a,head],[[3.2*s,.3,71.2],.1,.1,0x15161a,head]],4,[0,0,1])
  }
 }
 if(look.glasses)limb([[[-.4,-4.2,71.4],.1,.1,0x15161a,head],[[.4,-4.2,71.4],.1,.1,0x15161a,head]],4,[0,0,1])
 lump([0,-3.72,68.35],[.95,.3,.2],head,new T.Color(skin).multiply(new T.Color(0xc98a80)).getHex(),p=>p,4,8)
 // Hair: a cap over the crown that comes down at the back and the temples.
 lump([0,.1,71.35],[3.42,4,4.72],head,hair,([x,y,z])=>{
  const edge=y<-.35?.52:y<.1?.12:-.42,low=z<edge
  return low?[x*.86,y*.86,edge*.9]:[x,y,z]
 },14,20)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3))
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(bone,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(weight,4))
 g.setIndex(faces);g.computeVertexNormals()
 return g
}
