// Smoke, blasts and flashes.
import * as T from './three.module.min.js'
const clamp=T.MathUtils.clamp,step=T.MathUtils.smoothstep
// Bullets, bots and hit marks treat smoke as a ball of this size (runtime/match.mjs).
const REACH=152
// Billows, drawn once: how thick they are, and which way their surface leans across and up.
function billows(size=128){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=size
 const ctx=canvas.getContext('2d'),image=ctx.createImageData(size,size),high=new Float32Array(size*size)
 const cell=(x,y,n)=>{const v=Math.sin((x%n)*127.1+(y%n)*311.7+n)*43758.5453;return v-Math.floor(v)}
 const noise=(x,y,n)=>{
  const i=Math.floor(x),j=Math.floor(y),u=step(x-i,0,1),v=step(y-j,0,1)
  return (cell(i,j,n)*(1-u)+cell(i+1,j,n)*u)*(1-v)+(cell(i,j+1,n)*(1-u)+cell(i+1,j+1,n)*u)*v
 }
 // Folding the noise over leaves round heads with creases between them.
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)for(const [k,much] of [[3,.56],[6,.27],[12,.12],[24,.05]])
  high[y*size+x]+=much*(1-Math.abs(2*noise(x/size*k,y/size*k,k)-1))
 const at=(x,y)=>high[(y+size)%size*size+(x+size)%size]
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=4*(y*size+x)
  image.data[i]=255*at(x,y)
  image.data[i+1]=128+700*(at(x-1,y)-at(x+1,y))
  image.data[i+2]=128+700*(at(x,y-1)-at(x,y+1))
  image.data[i+3]=255
 }
 ctx.putImageData(image,0,0)
 const texture=new T.CanvasTexture(canvas)
 texture.wrapS=texture.wrapT=T.RepeatWrapping
 texture.flipY=false
 return texture
}
// One puff is a ball of smoke. Each pixel asks how much of the ball lies along its line of sight, up to the floor, walls
// and ceiling around it (`low`, `top`), so it thins out against them. A flat card would be cut off in a hard line.
const vertexShader=`
uniform vec3 middle;uniform float radius,turn;
varying vec3 at;varying vec2 across;
void main(){
 vec3 c=(viewMatrix*vec4(middle,1.)).xyz;
 float far=max(length(c),.01),near=max(far-radius*.6,4.);
 // Facing the eye, and large enough for the outline of the ball at this distance; all around when the eye is in it.
 vec3 way=normalize(mix(vec3(0.,0.,-1.),c/far,smoothstep(.7,1.2,far/radius)));
 vec3 side=normalize(cross(way,vec3(0.,1.,.001))),up=cross(side,way);
 float wide=far>radius*1.05?1./sqrt(1.-radius*radius/(far*far)):4.;
 vec3 v=near*(way+(side*position.x+up*position.y)*2.*wide*radius/max(far,radius));
 at=cameraPosition+(vec4(v,0.)*viewMatrix).xyz;
 across=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*position.xy*2.*wide;
 gl_Position=projectionMatrix*vec4(v,1.);
}`
const fragmentShader=`
uniform vec3 middle,low,top,shade,lit;uniform float radius,turn,opacity,seed,glow;uniform sampler2D map;
varying vec3 at;varying vec2 across;
void main(){
 vec3 ray=at-cameraPosition;float start=length(ray);ray/=start;
 vec3 off=cameraPosition-middle;
 float b=dot(off,ray),q=b*b-dot(off,off)+radius*radius;
 if(q<=0.)discard;
 float reach=sqrt(q),from=max(-b-reach,start),to=reach-b;
 vec3 one=(low-cameraPosition)/ray,two=(top-cameraPosition)/ray,enter=min(one,two),leave=max(one,two);
 from=max(from,max(enter.x,max(enter.y,enter.z)));
 to=min(to,min(leave.x,min(leave.y,leave.z)));
 if(to<=from)discard;
 vec3 rough=texture2D(map,across*.42+seed).rgb;
 float body=reach/radius,thick=smoothstep(0.,.8,body-.7*(1.-rough.r));
 float alpha=opacity*(1.-exp(-2.4*thick*(to-from)/radius));
 if(alpha<.004)discard;
 vec2 lean=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*(rough.gb*2.-1.);
 vec3 n=(vec4(lean,0.,0.)*viewMatrix).xyz*.3+(off+ray*(-b-reach))/radius;
 float light=clamp(.5+.4*dot(n,vec3(.38,.3,.87))+.45*(rough.r-.62),0.,1.);
 gl_FragColor=vec4(mix(shade,lit,mix(light,smoothstep(.42,.86,rough.r+.25*body-.12),glow)),alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
const wide=new T.Vector3(1,1,1).multiplyScalar(1e5)
export function clouds(scene,sim,handheld){
 const map=billows(),card=new T.PlaneGeometry(1,1),puffs=[],settled=new Map(),dark=new T.Color(),light=new T.Color()
 const amount=handheld?16:28
 // Inside smoke there is nothing to see but smoke. The gun is drawn later, on top.
 const veil=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,
  uniforms:{much:{value:0}},vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'uniform float much;void main(){gl_FragColor=vec4(.64,.635,.61,much);}'}))
 veil.frustumCulled=false;veil.renderOrder=10;veil.visible=false
 scene.add(veil)
 let used=0
 function ball(seed){
 const uniforms=Object.fromEntries(Object.entries({map,middle:new T.Vector3(),low:new T.Vector3(),top:new T.Vector3(),
  shade:new T.Color(),lit:new T.Color(),radius:0,turn:0,opacity:0,glow:0,seed}).map(([k,value])=>[k,{value}]))
 return new T.Mesh(card,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false}))
 }
 function puff(x,y,z,radius,opacity,turn,room,glow=0){
  if(!puffs[used]){
   const mesh=ball(used*.37%1)
   mesh.frustumCulled=false
   puffs.push(mesh);scene.add(mesh)
  }
  const mesh=puffs[used++],{uniforms:u}=mesh.material
  mesh.visible=true
  mesh.position.set(x,y,z);u.middle.value.set(x,y,z)
  u.radius.value=radius;u.opacity.value=opacity;u.turn.value=turn;u.glow.value=glow
  if(room){u.low.value.fromArray(room);u.top.value.fromArray(room,3)}
  else{u.low.value.copy(wide).negate();u.top.value.copy(wide)}
  return u
 }
 // The space around a point, as far as `far` each way: west, south, floor, east, north, ceiling.
 function around(x,y,z,far){
  return [[-far,0,0],[0,-far,0],[0,0,-far],[far,0,0],[0,far,0],[0,0,far]].map((way,k)=>{
   const free=sim.trace(x,y,z,...way,0)
   return free>0&&free<1?[x,y,z][k%3]+way[k%3]*free:Math.sign(k-2.5)*1e5
  })
 }
 // Where the parts of a cloud come to rest: spread over a dome, but never behind a wall.
 function places(key,[x,y,z]){
  let list=settled.get(key)
  if(!list){
   list=Array.from({length:amount},(_,k)=>{
    const high=(k+.5)/amount,flat=Math.sqrt(1-high*high),turn=k*2.39996,far=REACH*(k%4?.68:.3)
    const way=[Math.cos(turn)*flat*far,Math.sin(turn)*flat*far,high*far]
    const free=clamp(sim.trace(x,y,z+18,...way,0)-.08,0,1)
    const [dx,dy,dz]=way.map(v=>v*free)
    return [dx,dy,dz,high,around(x+dx,y+dy,z+18+dz,REACH)]
   })
   settled.set(key,list)
  }
  return list
 }
 function smoke(o,age,eye){
  const key=o.start+'/'+o.p,fade=Math.min(1,o.life/90),grown=1-(1-clamp(age/36,0,1))**3
  const [x,y,z]=o.p,inside=grown*fade*(1-step(Math.hypot(eye.x-x,eye.y-y,eye.z-z),REACH*.66,REACH*1.02))
  veil.material.uniforms.much.value=Math.max(veil.material.uniforms.much.value,inside)
  const list=places(key,o.p)
  if(inside>.985)return key
  for(const [k,[dx,dy,dz,high,room]] of list.entries()){
   const sway=6*Math.sin(age*.011+k*1.7)
   const u=puff(x+dx*grown+sway,y+dy*grown-sway,z+18+dz*grown,REACH*(.2+(k%3?.4:.48)*grown),fade,k*2.4+(k%2?1:-1)*age*.0016,room)
   u.shade.value.set(0x74726e);u.lit.value.set(0xdedbd2).multiplyScalar(.82+.18*high)
  }
  return key
 }
 // `flash` lights up the surroundings of a blast.
 function draw(s,eye,flash){
  used=0;veil.material.uniforms.much.value=0
  const present=new Set()
  for(const o of s.effects){
   const age=s.frame-o.start
   if(o.kind==='smoke'){present.add(smoke(o,age,eye));continue}
   // Fire bursts out, then turns to smoke. The bomb's is much larger.
   const size=o.size||1,big=size>1,fade=Math.min(1,o.life/(big?45:14)),radius=big?460*(1-Math.exp(-age/9)):110*(1-Math.exp(-(age+2)/4))
   if(age<9*size)flash(o.p,fade*1.65)
   const cool=step(age,big?4:2,big?30:16),key=o.kind+o.start+'/'+o.p
   present.add(key)
   if(!settled.has(key))settled.set(key,around(o.p[0],o.p[1],o.p[2]+4,big?460:130))
   const room=settled.get(key)
   for(let k=0;k<(big?18:9);k++){
    const angle=k*2.4+age*.001,r=k<3?0:radius*.6
    const u=puff(o.p[0]+Math.cos(angle)*r,o.p[1]+Math.sin(angle)*r,o.p[2]+radius*.46*(.6+Math.sin(k*1.63)),radius*(k<3?.86:.6),fade,angle,room,1-cool)
    if(o.kind==='he'){
     u.lit.value.lerpColors(light.set(k<3?0xffeaa8:0xffbe58),dark.set(0x6b645d),cool)
     u.shade.value.lerpColors(light.set(k<3?0xf08a2c:0xb8400f),dark.set(0x2e2a27),cool)
    }else{u.lit.value.set(0xffffff);u.shade.value.set(0xffffff)}
   }
  }
  veil.visible=veil.material.uniforms.much.value>.004
  for(let k=used;k<puffs.length;k++)puffs[k].visible=false
  for(const key of settled.keys())if(!present.has(key))settled.delete(key)
 }
 // One to make the shader ready with, so that the first grenade does not wait for it.
 draw.sample=ball(0)
 return draw
}
