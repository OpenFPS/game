// Smoke, blasts and flashes.
import * as T from './three.module.min.js'
const clamp=T.MathUtils.clamp,step=T.MathUtils.smoothstep
// Bullets, bots and hit marks treat smoke as a ball of this size (runtime/match.mjs).
const REACH=152
// Cells across a cloud. It spreads from cell to cell, so it fills a room, goes through a door and stays behind a wall.
export const CELLS=16
const middle=CELLS/2,neighbours=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
// How full each cell is, in a texture that blends between them. Half means the edge of the smoke, so that it ends where
// the wall is and not at the next cell. fill(n) looks at n more cells and says whether any are left.
export function spread(trace,[x,y,z],radius){
 const size=2*radius/(CELLS-2),full=new Uint8Array(CELLS**3),reached=new Uint8Array(CELLS**3),queue=[[middle,middle,middle]]
 const at=(i,j,k)=>(k*CELLS+j)*CELLS+i
 const start=at(middle,middle,middle)
 full[start]=255;reached[start]=1
 let head=0
 function fill(n){
  for(;n-->0&&head<queue.length;head++){
   const [i,j,k]=queue[head],here=at(i,j,k),from=[x+(i-middle)*size,y+(j-middle)*size,z+(k-middle)*size]
   for(const [a,b,c] of neighbours){
    const next=[i+a,j+b,k+c]
    if(next.some(v=>v<1||v>=CELLS-1)||Math.hypot(...next.map(v=>v-middle))*size>radius+size)continue
    const there=at(...next)
    if(reached[there])continue
    const free=trace(...from,a*size,b*size,c*size,0)
    if(free>=1){reached[there]=1;full[there]=255;queue.push(next)}
    else if(free>.5)full[there]=Math.max(full[there],255*(free-.5)/free)
    else full[here]=Math.min(full[here],127.5/(1-free))
   }
  }
  return head<queue.length
 }
 // Between 0 and 1, at any place.
 function thick(px,py,pz){
  const [i,j,k]=[px-x,py-y,pz-z].map(v=>Math.round(v/size)+middle)
  return [i,j,k].some(v=>v<0||v>=CELLS)?0:full[at(i,j,k)]/255
 }
 return {size,full,fill,thick}
}
// Billows that repeat in every direction: round heads of three sizes, each around a point of its own.
function billows(size=32){
 const data=new Uint8Array(size**3)
 const layers=[[3,.58],[6,.28],[12,.14]].map(([n,much])=>[n,much,Float32Array.from({length:3*n**3},(_,i)=>{const s=Math.sin(i*127.1+n*311.7)*43758.5453;return s-Math.floor(s)})])
 let i=0
 for(let z=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let high=0
  for(const [n,much,points] of layers){
   const px=x*n/size,py=y*n/size,pz=z*n/size,a=Math.floor(px),b=Math.floor(py),c=Math.floor(pz)
   let near=1
   for(let k=c-1;k<c+2;k++)for(let j=b-1;j<b+2;j++)for(let h=a-1;h<a+2;h++){
    const t=3*(((k+n)%n*n+(j+n)%n)*n+(h+n)%n)
    near=Math.min(near,(h+points[t]-px)**2+(j+points[t+1]-py)**2+(k+points[t+2]-pz)**2)
   }
   high+=much*(1-near)
  }
  data[i++]=255*high
 }
 return volume(data,size,T.RepeatWrapping)
}
function volume(data,size,wrap=T.ClampToEdgeWrapping){
 const texture=new T.Data3DTexture(data,size,size,size)
 texture.format=T.RedFormat
 texture.minFilter=texture.magFilter=T.LinearFilter
 texture.wrapS=texture.wrapT=texture.wrapR=wrap
 texture.unpackAlignment=1;texture.needsUpdate=true
 return texture
}
// A cloud is drawn as thin sheets that face the eye, the farthest first. Whatever stands in it hides the sheets behind it
// and is covered by those in front.
const vertexShader=`
uniform vec3 centre;uniform float radius,sheet;
attribute float order;
varying vec3 at;
void main(){
 vec3 c=(viewMatrix*vec4(centre,1.)).xyz;
 float along=radius-(order+.5)*sheet,wide=sqrt(max(0.,radius*radius-along*along));
 vec3 v=vec3(c.xy+position.xy*2.*wide,c.z-along);
 if(v.z>-2.)v=vec3(0.);
 at=cameraPosition+(vec4(v,0.)*viewMatrix).xyz;
 gl_Position=v.z<0.?projectionMatrix*vec4(v,1.):vec4(2.,2.,2.,1.);
}`
const fragmentShader=`
precision highp sampler3D;
uniform vec3 centre,shade,lit;uniform float radius,sheet,cell,opacity,age,grown,glow,dense;uniform sampler3D cells,billow;
varying vec3 at;
void main(){
 vec3 ray=normalize(at-cameraPosition);
 // Shifting each pixel along its line of sight hides the steps between the sheets.
 float shift=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 vec3 p=at+ray*sheet*(shift-.5),q=(p-centre)/radius;
 float body=clamp(texture(cells,(p-centre)/(cell*${CELLS}.)+${(middle+.5)/CELLS}).r*4.-2.,0.,1.);
 float far=length(q)/grown;
 if(body<=0.||far>=1.)discard;
 // Turned, so that nothing in the pattern lines up with the walls.
 vec3 w=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6)*p/(radius*1.1)+vec3(.012,.008,-.02)*age*.02;
 float high=texture(billow,w).r;
 float thick=body*smoothstep(0.,.3,1.-far-.5*(1.-high));
 float alpha=1.-exp(-dense*opacity*thick*sheet);
 if(alpha<.004)discard;
 const vec3 sun=vec3(.38,.3,.87);
 float light=.55+.33*dot(q,sun)+1.5*(high-texture(billow,w+mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6)*sun*.07).r);
 light=mix(light,smoothstep(.62,1.05,high+.35*(1.-far)-.1),glow);
 gl_FragColor=vec4(mix(shade,lit,clamp(light,0.,1.)),alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
export function clouds(scene,sim,handheld){
 const sheets=handheld?20:32,billow=billows(),shown=new Map(),spare=[],colors=[new T.Color(),new T.Color()]
 const card=new T.InstancedBufferGeometry()
 card.setIndex([0,1,2,2,1,3]);card.instanceCount=sheets
 card.setAttribute('position',new T.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,-.5,.5,0,.5,.5,0],3))
 card.setAttribute('order',new T.InstancedBufferAttribute(Float32Array.from({length:sheets},(_,i)=>i),1))
 // Inside smoke there is nothing to see but smoke. The gun is drawn later, on top.
 const veil=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,
  uniforms:{much:{value:0}},vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'uniform float much;void main(){gl_FragColor=vec4(.64,.635,.61,much);}'}))
 veil.frustumCulled=false;veil.renderOrder=10;veil.visible=false
 scene.add(veil)
 function make(){
  const uniforms=Object.fromEntries(Object.entries({billow,cells:volume(new Uint8Array(CELLS**3),CELLS),centre:new T.Vector3(),
   shade:new T.Color(),lit:new T.Color(),radius:1,sheet:1,cell:1,opacity:0,age:0,grown:1,glow:0,dense:0}).map(([k,value])=>[k,{value}]))
  const mesh=new T.Mesh(card,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false}))
  mesh.frustumCulled=false
  return mesh
 }
 function cloud(o,radius,lift){
  const key=o.kind+o.start+'/'+o.p
  let c=shown.get(key)
  if(!c){
   const mesh=spare.pop()??make(),u=mesh.material.uniforms,[x,y,z]=o.p
   // It starts a little above the ground, or as far as there is room.
   const p=[x,y,z+lift*clamp(sim.trace(x,y,z,0,0,lift,0)-.1,0,1)]
   c={mesh,u,p,room:spread(sim.trace.bind(sim),p,radius),filling:true}
   mesh.position.set(...p);u.centre.value.set(...p)
   u.radius.value=radius;u.sheet.value=2*radius/sheets;u.cell.value=c.room.size
   u.cells.value.image.data=c.room.full
   scene.add(mesh);shown.set(key,c)
  }
  if(c.filling){c.filling=c.room.fill(160);c.u.cells.value.needsUpdate=true}
  c.seen=true
  return c
 }
 // `flash` lights up the surroundings of a blast.
 function draw(s,eye,flash){
  let blind=0
  for(const o of s.effects){
   const age=s.frame-o.start
   if(o.kind==='smoke'){
    const {mesh,u,p,room}=cloud(o,REACH*1.35,18),fade=Math.min(1,o.life/90),grown=1-(1-clamp(age/36,0,1))**3
    u.age.value=age;u.grown.value=.25+.75*grown;u.opacity.value=fade*fade;u.dense.value=.075;u.glow.value=0
    u.shade.value.set(0x7c7a76);u.lit.value.set(0xd8d5cc)
    // Only for an eye that is in the smoke, not for one behind a wall beside it.
    const inside=grown*fade*room.thick(eye.x,eye.y,eye.z)*(1-step(Math.hypot(eye.x-p[0],eye.y-p[1],eye.z-p[2]),REACH*.66,REACH*1.02))
    blind=Math.max(blind,inside);mesh.visible=inside<.985
    continue
   }
   // Fire bursts out, then turns to smoke. The bomb's is much larger.
   const size=o.size||1,big=size>1,fade=Math.min(1,o.life/(big?45:14)),reach=big?640:130
   const {u}=cloud(o,reach,big?60:20),cool=step(age,big?4:2,big?30:16)
   if(age<9*size)flash(o.p,fade*1.65)
   u.age.value=age*(big?3:6);u.grown.value=big?1-Math.exp(-(age+1)/9):1-Math.exp(-(age+2)/4);u.opacity.value=fade;u.dense.value=big?.02:.075
   u.glow.value=1-cool
   if(o.kind==='he'){
    u.lit.value.lerpColors(colors[0].set(0xffe08c),colors[1].set(0x6b645d),cool)
    u.shade.value.lerpColors(colors[0].set(0xd2500f),colors[1].set(0x2e2a27),cool)
   }else{u.lit.value.set(0xffffff);u.shade.value.set(0xffffff)}
  }
  veil.material.uniforms.much.value=blind;veil.visible=blind>.004
  for(const [key,c] of shown){
   if(c.seen){c.seen=false;continue}
   shown.delete(key);scene.remove(c.mesh);c.mesh.visible=true;spare.push(c.mesh)
  }
 }
 // One to make the shader ready with, so that the first grenade does not wait for it.
 draw.sample=make()
 return draw
}
