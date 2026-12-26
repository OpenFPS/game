// Smoke, blasts and flashes.
import * as T from './three.module.min.js'
const clamp=T.MathUtils.clamp,step=T.MathUtils.smoothstep
// Bullets, bots and hit marks treat smoke as a ball of this size (runtime/match.mjs).
const REACH=152
// A soft round cloud: dense in the middle, ragged at the rim.
function cloud(size=128){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=size
 const ctx=canvas.getContext('2d'),image=ctx.createImageData(size,size)
 const cell=(x,y)=>{const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n)}
 const noise=(x,y)=>{
  const i=Math.floor(x),j=Math.floor(y),u=step(x-i,0,1),v=step(y-j,0,1)
  return (cell(i,j)*(1-u)+cell(i+1,j)*u)*(1-v)+(cell(i,j+1)*(1-u)+cell(i+1,j+1)*u)*v
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=2*x/(size-1)-1,v=2*y/(size-1)-1
  let rough=0
  for(const [k,much] of [[3,.5],[7,.3],[15,.2]])rough+=much*noise((u+2)*k,(v+2)*k)
  const at=4*(y*size+x),shade=205+50*rough
  image.data[at]=image.data[at+1]=image.data[at+2]=shade
  image.data[at+3]=255*(1-step(Math.hypot(u,v)+.55*(rough-.5),.4,.88))
 }
 ctx.putImageData(image,0,0)
 const texture=new T.CanvasTexture(canvas)
 texture.colorSpace=T.SRGBColorSpace
 return texture
}
export function clouds(scene,sim,handheld){
 const soft=cloud(),puffs=[],settled=new Map(),dark=new T.Color(),light=new T.Color()
 const amount=handheld?16:28
 // Inside smoke there is nothing to see but smoke. The gun is drawn later, on top.
 const veil=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,
  uniforms:{much:{value:0}},vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'uniform float much;void main(){gl_FragColor=vec4(.64,.635,.61,much);}'}))
 veil.frustumCulled=false;veil.renderOrder=10;veil.visible=false
 scene.add(veil)
 let used=0
 function puff(x,y,z,size,opacity,turn){
  if(!puffs[used]){
   const sprite=new T.Sprite(new T.SpriteMaterial({map:soft,transparent:true,depthWrite:false}))
   puffs.push(sprite);scene.add(sprite)
  }
  const sprite=puffs[used++],{material}=sprite
  sprite.visible=true
  sprite.position.set(x,y,z);sprite.scale.setScalar(size)
  material.opacity=opacity;material.rotation=turn
  return material.color
 }
 // Where the parts of a cloud come to rest: spread over a dome, but never behind a wall.
 function places(key,[x,y,z]){
  let list=settled.get(key)
  if(!list){
   list=Array.from({length:amount},(_,k)=>{
    const high=(k+.5)/amount,flat=Math.sqrt(1-high*high),turn=k*2.39996,far=REACH*(k%4?.68:.3)
    const way=[Math.cos(turn)*flat*far,Math.sin(turn)*flat*far,high*far]
    const free=clamp(sim.trace(x,y,z+18,...way,0)-.08,0,1)
    return [...way.map(v=>v*free),high]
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
  for(const [k,[dx,dy,dz,high]] of list.entries()){
   const sway=6*Math.sin(age*.011+k*1.7)
   const color=puff(x+dx*grown+sway,y+dy*grown-sway,z+18+dz*grown,REACH*(.42+.93*grown),fade,k*2.4+(k%2?1:-1)*age*.0016)
   color.lerpColors(dark.set(0x8d8c88),light.set(0xd2d0c8),.25+.75*high)
  }
  return key
 }
 // `flash` lights up the surroundings of a blast.
 return function draw(s,eye,flash){
  used=0;veil.material.uniforms.much.value=0
  const present=new Set()
  for(const o of s.effects){
   const age=s.frame-o.start
   if(o.kind==='smoke'){present.add(smoke(o,age,eye));continue}
   // Fire bursts out, then turns to smoke. The bomb's is much larger.
   const size=o.size||1,big=size>1,fade=Math.min(1,o.life/(big?45:14)),radius=big?460*(1-Math.exp(-age/9)):110*(1-Math.exp(-(age+2)/4))
   if(age<9*size)flash(o.p,fade*1.65)
   for(let k=0;k<(big?18:9);k++){
    const angle=k*2.4+age*.001,r=k<3?0:radius*.6
    const color=puff(o.p[0]+Math.cos(angle)*r,o.p[1]+Math.sin(angle)*r,o.p[2]+radius*.46*(.6+Math.sin(k*1.63)),radius*(k<3?1.9:1.3),fade,angle)
    if(o.kind==='he')color.lerpColors(light.set(k<3?0xffc766:0xff8a2a),dark.set(0x4a4541),step(age,big?4:2,big?30:16))
    else color.set(0xffffff)
   }
  }
  veil.visible=veil.material.uniforms.much.value>.004
  for(let k=used;k<puffs.length;k++)puffs[k].visible=false
  for(const key of settled.keys())if(!present.has(key))settled.delete(key)
 }
}
