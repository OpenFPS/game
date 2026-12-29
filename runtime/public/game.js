import {preferences} from './settings.js'
import {models as teamModels,skinCode} from './collection.js'
import {paint,loadPatterns,releasePaint} from './paint.js'
import {createScope,ownCrosshair,reflex} from './scope.js'
import {scoreboard} from './scoreboard.js'
import {studioIndices} from './studio.js'
import {idlePhase,worldCode} from './timing.js'
import {combatFX} from './combat-fx.js'
import {library,makeActors,poseActor,fallen,makeCivilians,heldPeople,poseCivilian} from './actors.js'
import {touchTarget} from './target.js'
import {recordButtons} from './presses.js'
import {trigger} from './shots.js'
import {timeline} from './timeline.js'
import {bindings} from './bindings.js'
import {advance} from './movement.js'
import {winsToMatch,shop,gunOf,calls,radioGroups,scopes} from './catalog.js'
import {settle,seen,calm} from './recoil.js'
import {panels,icons,scopeStyle,onLook} from './panels.js'
import {packLook,readLook,defaults as plainLook} from './look.js'
import * as T from './three.module.min.js'
const $=id=>document.getElementById(id)
import {createSunlight} from './sunlight.js'
import {world,feet,contact,heads,muzzles,castStart,castEnd,pulse,propMaterial} from './lighting.js'
import {manifest,binary,prepare,background} from './payload.js'
import {mapInfo,combine,mapFiles,mapName} from './maps.js'
import {skyDome} from './sky.js'
const onDust=mapName==='dust2'
const hitboxData=manifest('hitboxes.json')
const [map,paths,windowLight,voices,banks,views,patterns]=await Promise.all([Promise.all(mapFiles.map(manifest)).then(combine),...[mapInfo.radar,'windows.json','radio.json','match-audio.json','views.json','patterns.json'].map(manifest)])
$('load').textContent='Loading map, models and physics…'
const core=Promise.all([binary(map.images).then(data=>new Blob([data])),binary(map.bundle),
 map.propBundle&&binary(map.propBundle),binary(map.collision),map.people&&binary(map.people.file),WebAssembly.instantiateStreaming(fetch(new URL('motion.wasm',import.meta.url)))])
async function asset(file,Type){
 const span=map.offsets[file]
 return span?new Type(bundle,span[0],span[1]/Type.BYTES_PER_ELEMENT):new Type(await binary(file))
}
const hitboxes=await hitboxData
const handheld=matchMedia('(pointer:coarse)').matches
const renderer=new T.WebGLRenderer({antialias:!handheld})
document.body.append(renderer.domElement)
// Keep distant window grilles (0.196 units off the wall) resolvable in
// the world depth buffer. Hands retain their own close projection.
const scene=new T.Scene(),camera=new T.PerspectiveCamera(74,1,4,10000)
camera.up.set(0,0,1)
scene.add(camera)
scene.background=new T.Color(0x9fcce1)
scene.fog=new T.FogExp2(onDust?0xf6dfbc:new T.Color(...map.haze),.00016)
// Scale the 3D buffer only. Avoid jumping between 1080p and ultrawide
// native resolution when the camera crosses a doorway.
const budgets=handheld?[350000,520000,720000,920000]:[921600,1440000,2073600,2764800,3686400,4953600]
let tier=2,measureAt=0,frames=0,slow=0,steady=0,lobbyFrame=0
const profiles={low:[.65,518400],medium:[.85,921600],high:[1,2073600],ultra:[2,8294400]}
const quality=$('quality')
{ // One setting used to cover touch and mouse. The mouse starts anew, as its counts now mean something else.
 const old=Number(preferences.getItem('dust.sensitivity'))
 if(handheld&&old&&preferences.getItem('dust.touchSpeed')==null)preferences.setItem('dust.touchSpeed',String(Math.round(old>20?old:old/5.21*100)))
}
for(const name of ['quality','mouseSpeed','touchSpeed','verticalSpeed','scopedSpeed','opacityTouch']){
 const field=$(name)
 const saved=preferences.getItem('dust.'+name)
 if(saved!=null&&(name!=='quality'||Object.hasOwn(profiles,saved)||saved==='auto'))field.value=saved
 field.oninput=()=>{
  preferences.setItem('dust.'+name,field.value)
  if(name==='quality'){tier=2;resize()}
  if(name==='opacityTouch')document.body.style.setProperty('--touch-opacity',field.value/100)
 }
}
document.body.style.setProperty('--touch-opacity',$('opacityTouch').value/100)
// Sensitivity is Counter-Strike's: 0.022 degrees per mouse count, times this number.
const countAngle=.022*Math.PI/180
// Until you choose one, it is what makes the view follow the hand like the cursor does: move the
// mouse as far as brings the cursor to something on the screen, and the aim lands on it.
const viewFov=74,clamp=T.MathUtils.clamp
function matchCursor(){
 const angle=2*Math.tan(viewFov*Math.PI/360)/innerHeight
 $('mouseSpeed').value=clamp(angle/countAngle,.5,20).toFixed(2)
}
$('mouseMatch').onclick=()=>{preferences.setItem('dust.mouseSpeed','');matchCursor()}
let scopeFov=0,scopeCode='',facing=[0,0]
// The crosshair on the screen: yours, or that of the player you are watching.
let shownLook=scopeStyle(),lookText
function lookThrough(watch,own){
 if(own){shownLook=scopeStyle();lookText=undefined;return}
 if(lookText!==(watch.look??'')){lookText=watch.look??'';shownLook=readLook(lookText)||plainLook}
}
const scope=createScope(renderer,viewFov,()=>shownLook)
// Only your settings and the scope change how fast the view turns.
function lookSpeed(up){
 // Counter-Strike slows a scoped mouse by the ratio of the horizontal fields of view.
 return (up?$('verticalSpeed').value/100:1)*(scopeFov?scopeFov/90*$('scopedSpeed').value/100:1)
}
let lobbyDirty=true
function resize(){
 lobbyDirty=true
 if(!preferences.getItem('dust.mouseSpeed'))matchCursor()
 const [limit,pixels]=profiles[quality.value]||[handheld?1.5:1,budgets[tier]]
 const ratio=Math.min(limit,devicePixelRatio,Math.sqrt(pixels/(innerWidth*innerHeight)))
 const width=Math.round(innerWidth*ratio),height=Math.round(innerHeight*ratio)
 if(renderer.domElement.width!==width||renderer.domElement.height!==height)renderer.setSize(width,height,false)
 measureAt=performance.now();frames=slow=steady=0
 renderer.domElement.style.width='100vw';renderer.domElement.style.height='100dvh'
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
}
resize();onresize=resize
renderer.domElement.addEventListener('webglcontextrestored',()=>{lobbyDirty=true})
const [packedImages,bundle,propData,collision,staff,local]=await core
$('load').textContent='Building geometry…'
const textures=[],sceneryTextures=new Set()
const cache={},loader=new T.TextureLoader()
function tex(name,linear=false){
 if(!name)return null
 if(cache[name])return cache[name]
 const span=map.slices[name]
 const url=span?URL.createObjectURL(packedImages.slice(span[0],span[0]+span[1],name.endsWith('.png')?'image/png':'image/jpeg')):name
 let t
 textures.push(new Promise(resolve=>{
  const finish=error=>{if(span)URL.revokeObjectURL(url);resolve(error)}
  t=loader.load(url,()=>finish(null),undefined,()=>finish(name))
 }))
 t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=linear?T.NoColorSpace:T.SRGBColorSpace;t.anisotropy=linear?1:4
 return cache[name]=t
}
async function geometry(file,model){
 const g=new T.BufferGeometry()
 const span=map.propOffsets?.[file]
 const data=span?new Float32Array(propData,span[0],span[1]/4):await asset(file,Float32Array)
 const buf=new T.InterleavedBuffer(data,8)
 function attr(name,n,i){g.setAttribute(name,new T.InterleavedBufferAttribute(buf,n,i))}
 attr('position',3,0);attr('uv',2,model?6:3)
 if(model)attr('normal',3,3)
 else{attr('bakedUV',2,5);attr('paint',1,7)}
 return g
}
const geo=await geometry(map.renderGeo||map.geo)
const architecture=world(geo,map,tex)
// Live shadows, where the map says how strong its sun is.
const sunlight=map.sunlight&&createSunlight(renderer,map,{handheld,low:quality.value==='low'})
let beyond
scene.add(architecture)
if(map.far){
 // What stands beyond the map, drawn small and close to the eye. It moves a little as you walk, and
 // what is really there is drawn over it.
 const distant=world(await geometry(map.far.geo),{...map,ranges:map.far.ranges},tex,true)
 distant.renderOrder=-30;distant.frustumCulled=false
 const clear=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({colorWrite:false}))
 // Depth can only be cleared while it may be written.
 clear.renderOrder=-29;clear.frustumCulled=false;clear.onAfterRender=()=>renderer.clearDepth()
 scene.add(distant,clear);beyond=distant
}
// Windows that never break are part of the building, but one sees through them.
if(map.panes)scene.add(world(await geometry(map.panes.geo),{...map,ranges:map.panes.ranges},tex,false,true))
// Fill depth once for opaque architecture before the expensive lightmap
// and shadow shaders. Use the identical projection to avoid depth seams.
if(!handheld){
 const depth=new T.Mesh(geo,new T.ShaderMaterial({
  vertexShader:architecture.material[0].vertexShader,
  fragmentShader:'void main(){gl_FragColor=vec4(0.);}',
  side:T.DoubleSide,colorWrite:false
 }))
 depth.renderOrder=-20
 scene.add(depth)
}
$('load').textContent='Preparing players…'
const sky=skyDome(map)
if(map.far)sky.renderOrder=-40
scene.add(sky)
if(map.sky?.every(Boolean)){
 const faces=[[1,0,0],[-1,0,0],[0,-1,0],[0,1,0],[0,0,1],[0,0,-1]]
 sky.visible=false
 const cube=new T.Group()
 for(const [i,dir] of faces.entries()){
  const texture=tex(map.sky[i])
  sceneryTextures.add(texture)
  texture.wrapS=texture.wrapT=T.ClampToEdgeWrapping
  texture.flipY=true
  const mesh=new T.Mesh(new T.PlaneGeometry(9000,9000),new T.MeshBasicMaterial({map:texture,depthWrite:false,fog:false}))
  mesh.position.set(...dir).multiplyScalar(4500)
  mesh.up.set(0,0,1)
  if(i>3)mesh.up.set(i===4?-1:1,0,0)
  mesh.lookAt(0,0,0);mesh.renderOrder=-10
  cube.add(mesh)
 }
 scene.add(cube);sky.userData.cube=cube
}
import {moverIds,movingCover} from './solids.js'
import {fixtures} from './fixtures.js'
import {drawFixtures} from './fixtures-view.js'
const movers=new Set(moverIds(map))
const movable=new Map(),casters=new Map()
const debrisEuler=new T.Euler()
function updateDebris(s,prior,mix){
 for(const item of movable.values()){
  const {index,group,i,base,work,scale}=item
  const o=s.debris?.[index]
  if(!o&&!item.active)continue
  if(o&&item.rest&&o[0]===item.rest[0]&&o[1]===item.rest[1]&&o[2]===item.rest[2]&&o[8]===item.rest[8]&&o[9]===item.rest[9]&&o[10]===item.rest[10])continue
  item.rest=null
  item.active=!!o
  if(o){
   const last=prior.debris?.[index]||o
   if(o.length>=11){
    if(o[0]===last[0]&&o[1]===last[1]&&o[2]===last[2]&&o[8]===last[8]&&o[9]===last[9]&&o[10]===last[10])item.rest=o
    const angle=k=>shortest(last[k]??o[k],o[k],mix)
    work.makeRotationFromEuler(debrisEuler.set(angle(10),angle(8),angle(9),'ZYX')).scale(scale)
   }else work.makeRotationZ(shortest(last[6],o[6],mix)).multiply(base)
   work.setPosition(T.MathUtils.lerp(last[0],o[0],mix),T.MathUtils.lerp(last[1],o[1],mix),T.MathUtils.lerp(last[2],o[2],mix))
  }
  item.slot.matrix=o?work:base
  sunlight?.move(index,o&&work)
  item.slot.changed=true
  item.slot.bounds.copy(group.geometry.boundingSphere).applyMatrix4(item.slot.matrix)
 }
}
// A single instanced batch can span both bomb sites. Cull its individual
// static bounds and rewrite the visible prefix only on membership changes.
const spatial=[],frustum=new T.Frustum(),clipMatrix=new T.Matrix4()
const nearbyCasters=[],projectionPoint=new T.Vector3(),shadowBounds=new T.Sphere()
function shadowCasters(){
 nearbyCasters.length=0
 for(const item of casters.values()){
  item.distance=camera.position.distanceToSquared(item.bounds.center)
  // Keep the shadow visible when its caster is just outside the view.
  if(item.distance>=1000000)continue
  shadowBounds.copy(item.bounds)
  shadowBounds.radius+=36
  if(frustum.intersectsSphere(shadowBounds))nearbyCasters.push(item)
 }
 nearbyCasters.sort((a,b)=>a.distance-b.distance)
 let j=0
 for(const obj of items.values()){
  if(j>=4||camera.position.distanceToSquared(obj.position)>360000)continue
  const p=obj.position
  projectionPoint.set(0,9,0).applyQuaternion(obj.quaternion)
  castStart[j].set(p.x-projectionPoint.x,p.y-projectionPoint.y,p.z+2,4)
  castEnd[j++].set(p.x+projectionPoint.x,p.y+projectionPoint.y,p.z+2,1)
 }
 for(let i=0;j<castStart.length;j++,i++){
  const item=nearbyCasters[i]
  if(!item){castStart[j].w=0;break}
  const name=map.props[item.index][0],[low,high,wide]=map.casts?.[name]??(name.includes('barrel')?[1,44,15]:[0,0,13])
  for(const v of [castStart[j],castEnd[j]]){
   const first=v===castStart[j]
   projectionPoint.set(0,0,first?low:high).applyMatrix4(item.matrix)
   v.set(projectionPoint.x,projectionPoint.y,projectionPoint.z,first?wide:1-T.MathUtils.smoothstep(item.distance,490000,1000000))
  }
 }
}
// Pose the entire roster for shadows, flash lighting and ragdoll transitions.
// Cull only the final draw. The bound includes the full weapon and ally marker.
const actorBounds=new T.Sphere(new T.Vector3(),112)
function cullScenery(eye){
 camera.updateMatrixWorld()
 frustum.setFromProjectionMatrix(clipMatrix.copy(eye.projectionMatrix).multiply(eye.matrixWorldInverse))
 if(state)for(const actor of avatars){
  const {body,fellAt}=actor
  if(!body.visible||fellAt!=null)continue
  // Submit each new kit once before culling. This prepares skinned meshes
  // at spawn instead of uploading a whole team on the first camera turn.
  if(actor.drawnKit!==actor.gun||actor.drawnModel!==actor.model){
   // Held meshes also have independent frustum checks in Three.
   if(!handheld&&actor.gun)for(const part of actor.gun.children){
    if(part.material?.map)renderer.initTexture(part.material.map)
   }
   actor.drawnKit=actor.gun;actor.drawnModel=actor.model
   continue
  }
  actorBounds.center.copy(body.position)
  actorBounds.center.z+=40
  if(!frustum.intersectsSphere(actorBounds))body.visible=false
 }
 shadowCasters()
 const sharp=camera.projectionMatrix.elements[5]/(DETAIL[quality.value]??(handheld?1.8:[1.8,1.4,1.1][tier]??.9))
 for(const {items,levels} of spatial){
  for(const level of levels){level.count=0;level.changed=false}
  for(const item of items){
   if(!frustum.intersectsSphere(item.bounds))continue
   // The finest model is for what fills a good part of the view. A fifth of that will do with the plainest.
   const big=levels.length>1&&item.bounds.radius*sharp/Math.max(1,camera.position.distanceTo(item.bounds.center))
   const level=levels[big===false||big>.17?0:big>.045?1:2],{group,slots,count}=level
   if(slots[count]!==item||item.changed){
    group.setMatrixAt(count,item.matrix)
    if(item.light)group.setColorAt(count,item.light)
    if(item.sides)light(group,count,item.sides)
    slots[count]=item;level.changed=true;item.moved=item.changed
   }
   level.count++
  }
  for(const item of items)if(item.moved)item.changed=item.moved=false
  for(const {group,count,changed} of levels){
   group.count=count;group.visible=count>0
   if(!changed)continue
   group.instanceMatrix.needsUpdate=true
   if(group.instanceColor)group.instanceColor.needsUpdate=true
   const {lightA,lightB}=group.geometry.attributes
   if(lightA)lightA.needsUpdate=lightB.needsUpdate=true
  }
 }
}
// How much plainer than usual the props may be at each quality.
const DETAIL={low:3,medium:1.6,high:1,ultra:.6}
function light(group,i,sides){
 const {lightA,lightB}=group.geometry.attributes
 lightA.setXYZ(i,sides[0],sides[1],sides[2]);lightB.setXYZ(i,sides[3],sides[4],sides[5])
}
async function addScenery(){
 const batches=new Map(),small=new Set(map.loose.map(([i])=>i))
 map.props.forEach(([name,x,y,z,pitch,yaw,roll,,scale],index)=>{
  let decor=map.decor?.[index]
  // The replacement arches and squares have asymmetric local bounds.
  // Align their sills to the BSP openings after scaling the taller models.
  if(name.endsWith('/du_window_2x4_arch.mdl'))z-=32*(1-scale[2])
  if(name.endsWith('/du_window_4x4_square.mdl'))z-=16*(1-scale[2])
  // These two narrow arches sit on solid plaster. The packed replacement
  // is a recessed mesh with the entire panel behind its mounting plane.
  if(name.endsWith('/du_window_2x6_arch_flat.mdl'))
   decor=[map.scenery['models/props/de_dust/du_window_4x8_arch_flat.mdl'],[x,y,z-8],[1,.5,.75]]
  const [parts,position,size,kind,rotation=yaw]=decor||[map.scenery?.[name],[x,y,z],scale]
  if(!parts)return
  const facade=(map.lights??windowLight)[index],sides=map.sides?.[index]
  const rock=name.includes('rockcliff'),loose=small.has(index)||movers.has(index)
  const matrix=new T.Matrix4().makeRotationFromEuler(new T.Euler(...[roll,pitch,rotation].map(T.MathUtils.degToRad),'ZYX'))
  matrix.scale(new T.Vector3(...size)).setPosition(...position)
  for(const [material,file] of parts){
   const key=[material,file,rock,loose,kind==='sky',!!facade,!!sides].join('/')
   if(!batches.has(key))batches.set(key,{material,file,rock,loose,beyond:kind==='sky',items:[]})
   batches.get(key).items.push({index,matrix,sides,light:facade&&new T.Color(...facade)})
  }
 })
 const meshes=new Map()
 await Promise.all(Array.from(batches.values(),async({material,file,rock,loose,beyond,items})=>{
  const files=[file,...map.levels?.[file]??[]]
  for(const f of files)if(!meshes.has(f))meshes.set(f,geometry(f,true))
  const paint=propMaterial(map,tex,material,rock,!!items[0].light,!loose,!!items[0].sides)
  sceneryTextures.add(paint.uniforms.skin.value)
  const levels=(await Promise.all(files.map(f=>meshes.get(f)))).map(shared=>{
   if(!shared.boundingSphere)shared.computeBoundingSphere()
   let geo=shared
   if(items[0].sides){
    geo=new T.BufferGeometry();geo.boundingSphere=shared.boundingSphere
    for(const [name,value] of Object.entries(shared.attributes))geo.setAttribute(name,value)
    for(const name of ['lightA','lightB'])geo.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(items.length*3),3))
   }
   const group=new T.InstancedMesh(geo,paint,items.length)
   items.forEach(({matrix,light:tone,sides},i)=>{
    group.setMatrixAt(i,matrix)
    if(tone)group.setColorAt(i,tone)
    if(sides)light(group,i,sides)
   })
   scene.add(group)
   return {group,slots:items.slice()}
  })
  const [{group}]=levels
  if(!beyond)sunlight?.add(group.geometry,items.map(i=>i.matrix),{picture:map.cutout?.includes(material)&&paint.uniforms.skin.value,movable:loose?items.map(i=>i.index):[]})
  group.frustumCulled=!loose
  if(loose||items.length>1||levels.length>1){
   for(const item of items)item.bounds=group.geometry.boundingSphere.clone().applyMatrix4(item.matrix)
   for(const level of levels)level.group.frustumCulled=false
   spatial.push({items,levels})
  }
  if(loose)items.forEach(({index,matrix},i)=>{
   const slot=items[i]
   movable.set(group.id+":"+i,{index,group,slot,scale:new T.Vector3().setFromMatrixScale(matrix),base:matrix,work:new T.Matrix4()})
   if(movers.has(index))casters.set(index,slot)
  })
 }))
}

// The props' sheet at twice the size, for screens that show it. It comes in later, as nothing waits for it.
function sharpen(){
 if(handheld||!map.sheetHigh||quality.value==='low'||navigator.connection?.saveData)return
 new T.ImageLoader().load(map.sheetHigh,image=>{
  const t=cache[map.sheet]
  t.dispose();t.image=image;t.needsUpdate=true
 })
}
const crate=new T.MeshLambertMaterial({map:tex(map.ranges.find(a=>a[0].includes('ducrtlrgsd'))?.[2]),color:0xc6ab89})
const shutters=new T.MeshLambertMaterial({color:0x594536})
const stone=new T.MeshLambertMaterial({color:0xc59f72})
const drumMaterial=new T.MeshLambertMaterial({map:tex(map.ranges.find(a=>a[0].includes('stonewall02c'))?.[2]),color:0xe1cdab})
// The round walls under domes: middle, foot, top and radius.
for(const [x,y,foot,top,radius] of map.drums??[]){
 const drum=new T.Mesh(new T.CylinderGeometry(radius,radius,top-foot,48),drumMaterial)
 drum.rotation.x=Math.PI/2;drum.position.set(x,y,(top+foot)/2);scene.add(drum)
 drum.updateMatrix();sunlight?.add(drum.geometry,[drum.matrix])
}
const box=new T.BoxGeometry()
for(const [index,[name,x,y,z,,yaw]] of map.props.entries()){
 if(map.decor?.[index])continue
 if(map.scenery?.[name])continue
 const group=new T.Group()
 group.position.set(x,y,z);group.rotation.z=yaw*Math.PI/180
 const block=(mat,w,h,d,a=0,b=0,c=0)=>{
  const obj=new T.Mesh(box,mat);obj.scale.set(w,h,d);obj.position.set(a,b,c);group.add(obj)
 }
 const size=Number(name.match(/crate_(\d+)/)?.[1])
 const win=name.match(/window_(\d)x(\d+)/)
 if(size)block(crate,size,size,size)
 else if(win){
  const w=win[1]*8,h=win[2]*8
  block(stone,5,w+7,h+7);block(shutters,8,w,h);block(stone,10,2,h)
 }else continue
 scene.add(group)
}

// Batch repeated architecture by material to keep draw calls low.
for(const mat of [stone,shutters,crate]){
 const blocks=[]
 scene.traverse(o=>{if(o.material===mat&&o.geometry===box)blocks.push(o)})
 if(!blocks.length)continue
 const batch=new T.InstancedMesh(box,mat,blocks.length)
 blocks.forEach((obj,j)=>{
  obj.updateWorldMatrix(true,false)
  batch.setMatrixAt(j,obj.matrixWorld);obj.removeFromParent()
 })
 scene.add(batch)
}
function symbol(text,color){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=128
 const ctx=canvas.getContext('2d')
 ctx.fillStyle=color;ctx.textAlign='center';ctx.font='900 92px Arial'
 ctx.fillText(text,64,96)
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 return map
}
for(const [letter,x,y,z] of onDust?[['A',1160,2480,96],['B',-1536,2680,0]]:[]){
 const paint=symbol(letter,'#b43816')
 const tile=new T.Mesh(new T.PlaneGeometry(116,116),new T.MeshBasicMaterial({map:paint,transparent:true,depthWrite:false}))
 tile.position.set(x,y,z+1);scene.add(tile)
 const ring=new T.Mesh(new T.RingGeometry(54,58,48),new T.MeshBasicMaterial({color:0xb43816}))
 ring.position.set(x,y,z+1);scene.add(ring)
 const flag=new T.Sprite(new T.SpriteMaterial({map:symbol(letter,'#ffcf63'),depthWrite:false}))
 flag.scale.setScalar(55);flag.position.set(x,y,z+122);scene.add(flag)
}
const allyIcon=new T.SpriteMaterial({map:symbol('▼','#6deaff'),depthWrite:false})

async function loadModel(parts){
 const group=new T.Group()
 await Promise.all(parts.map(async ([name,file,skin])=>{
  const g=await geometry(file,true)
  g.setIndex(new T.BufferAttribute(studioIndices(g.attributes.position.count),1))
  if(skin){
   const bytes=await asset(skin,Uint8Array)
   const data=new T.InterleavedBuffer(bytes,8)
   g.setAttribute('skinIndex',new T.InterleavedBufferAttribute(data,4,0))
   g.setAttribute('skinWeight',new T.InterleavedBufferAttribute(data,4,4,true))
  }
  const part=new T.Mesh(g,new T.MeshStandardMaterial({map:tex(name),color:name?0xffffff:0x505354,side:T.DoubleSide}))
  part.userData.texture=name;group.add(part)
 }))
 return group
}
const models=await Promise.all(map.actors.slice(2).map(loadModel))
const sunward=map.sun??[-.366,-.341,.866]
scene.add(new T.AmbientLight(0xfff5ec,1.65))
const sun=new T.DirectionalLight(0xfff1d4,2.1)
sun.position.set(...sunward);scene.add(sun)
import {connect} from './network.js'
import {updateDeaths} from './deaths.js'
import {cycleDelta} from './gait.js'
import {LocalMotion,EyeHeight} from './local-motion.js'
import {createHands} from './viewmodel.js'
const hands=new T.Scene(),view=new T.PerspectiveCamera(59,camera.aspect,.1,100)
const handFill=new T.AmbientLight(0xfff8f0,2.1),handSun=sun.clone()
// Broad cool sky bounce gives dark metal a readable edge in covered areas.
// Keep it in view space while the warm key follows the map sun.
const handBounce=new T.DirectionalLight(0xd5e6ff,.9)
handBounce.position.set(-.72,.64,.28)
hands.add(handFill,handSun,handBounce)
const sunRay=map.sun?map.sun.map(v=>v*900):[-330,-307,780]
const eyeLighting={},lightPoint=new T.Vector3()
function sunshine(obj,p,now,dt){
 if(!obj.checkAt||now>=obj.checkAt){
  obj.checkAt=now+96
  obj.targetSun=sim.trace(p.x,p.y,p.z,...sunRay,0)===1?1:0
 }
 obj.sunlight=T.MathUtils.lerp(obj.sunlight??obj.targetSun,obj.targetSun,1-Math.exp(-dt*9))
 return obj.sunlight
}
const muzzleLight=new T.PointLight(0xffb257,0,35,1.4)
muzzleLight.position.set(3,-1,-13);hands.add(muzzleLight)
renderer.autoClear=false
import {animationCues} from './cues.js'
const firstPerson=createHands(hands,tex,animationCues(map.events,url=>audio.play(url,.27,null,220,'weapons')))
const worldGuns={ak47:models[0],deagle:models[1]}
async function loadWeapon(code){
 const held=library.gear[code]?.[2]
 if(held)worldGuns[code+'_held']=await loadModel(held)
 if(worldGuns[code])return
 const parts=map.objective?.[code]||(code==='knife'?map.knifeParts:code.endsWith('_sil')?map.silenced[code.slice(0,-4)]:map.arsenal[code]?.parts)
 if(!parts)throw Error('Missing weapon '+code)
 worldGuns[code]=await loadModel(parts)
 const lens=reflex(code)
 if(lens)worldGuns[code].add(lens)
}
const volumes=[]
const sphere=new T.SphereGeometry(2,12,8)
const thrown=new T.MeshBasicMaterial({color:0x394134})
const projectiles=new Map()
function lightVisible(x,y,z){
 const eye=camera.position
 return sim.trace(eye.x,eye.y,eye.z,x-eye.x,y-eye.y,z-eye.z,0)>=.995
}
function effects(s,mix,prior){
 for(const model of projectiles.values())model.visible=false
 let i=0
 drawClouds(s,camera.position,(p,light)=>{if(lightVisible(...p))pulse.set(...p,light)})
 for(const obj of s.thrown){
  if(worldGuns[obj.kind]){
   const key=obj.owner+'/'+obj.kind+'/'+(obj.born||0)
   let mesh=projectiles.get(key)
   if(!mesh){
    mesh=worldGuns[obj.kind].clone()
    projectiles.set(key,mesh);scene.add(mesh)
   }
   const last=prior.thrown.find(g=>g.owner===obj.owner&&g.born===obj.born&&g.kind===obj.kind&&g.fuse>=obj.fuse)
   const pos=last?.p||obj.p
   mesh.visible=true
   mesh.position.set(...obj.p.map((v,j)=>T.MathUtils.lerp(pos[j],v,mix)))
   const speed=Math.hypot(...obj.v)
   if(obj.angles){
    const angle=k=>shortest(last?.angles?.[k]??obj.angles[k],obj.angles[k],mix)
    mesh.rotation.set(angle(2),angle(0),angle(1),'ZYX')
   }else if(speed>0){
    mesh.rotation.z=Math.atan2(obj.v[1],obj.v[0])
    mesh.rotation.y=(96-obj.fuse+mix)*.19
   }else mesh.rotation.y=Math.PI/2
   continue
  }
  if(!volumes[i]){volumes[i]=new T.Mesh(sphere,thrown);scene.add(volumes[i])}
  const mesh=volumes[i++]
  mesh.visible=true;mesh.position.set(...obj.p)
 }
 for(const [key,mesh] of projectiles)if(!mesh.visible){scene.remove(mesh);projectiles.delete(key)}
 for(;i<volumes.length;i++)volumes[i].visible=false
}

const avatars=makeActors(scene,tex,allyIcon,feet.length)
const workers=map.hostages?makeCivilians(scene,map.hostages.length,map.people,staff,tex):[]
const combat=combatFX(scene,hands,avatars,tex)

// Clones share geometry and textures with held models. The wrapper rotates
// around the footprint, keeping the lowest vertex on the traced floor.
const items=new Map()
function groundModel(code,finish){
 const model=worldGuns[code].clone(),root=new T.Group()
 paint(model,finish)
 const flat=code==='c4'||code==='c4_planted'
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 for(const part of model.children){
  if(!part.geometry)continue
  const pos=part.geometry.attributes.position.data.array
  for(let i=0;i<pos.length;i+=8)for(let k=0;k<3;k++){
   lo[k]=Math.min(lo[k],pos[i+k]);hi[k]=Math.max(hi[k],pos[i+k])
  }
 }
 const mid=lo.map((v,k)=>(v+hi[k])/2)
 if(!flat)model.rotation.y=Math.PI/2
 model.position.set(-mid[flat?0:2],-mid[1],(flat?-lo[2]:hi[0])+.12)
 root.userData.halfHeight=(hi[0]-lo[0])/2
 root.add(model);scene.add(root)
 return root
}
const lastTurn=new T.Quaternion(),lastAngles=new T.Euler()
function groundItems(s,prior,mix){
 function show(id,code,p,yaw,angles,finish){
  if(!worldGuns[code])return
  const key=s.round+'/'+id+'/'+code
  let obj=items.get(key)
  if(!obj){obj=groundModel(code,finish);items.set(key,obj)}
  const old=angles&&prior.drops?.find(d=>d.id===id&&d.angles)
  obj.position.fromArray(p)
  if(old)obj.position.lerp(lightPoint.fromArray(old.p),1-mix)
  if(angles){
   // A thrown gun points straight up or down at times, where three separate
   // angles swing wildly: turn it as a whole.
   obj.rotation.set(angles[2],angles[0],angles[1],'ZYX')
   if(old)obj.quaternion.slerp(lastTurn.setFromEuler(lastAngles.set(old.angles[2],old.angles[0],old.angles[1],'ZYX')),1-mix)
   // Rotate about the rigid body's center even when it lands upside down.
   const z=obj.userData.halfHeight
   obj.position.z+=z
   obj.position.add(lightPoint.set(0,0,-z).applyQuaternion(obj.quaternion))
  }else obj.rotation.set(0,0,yaw)
  obj.userData.frame=s.frame
 }
 if(s.bomb&&!s.result.includes('Detonation'))show('bomb','c4_planted',s.bomb,0)
 if(s.looseBomb)show('loose','c4',s.looseBomb,0)
 for(const item of s.drops||[])show(item.id,item.quiet&&map.silenced[item.code]?item.code+'_sil':item.code,item.p,item.yaw,item.angles,item.finish)
 for(const [key,obj] of items)if(obj.userData.frame!==s.frame||!key.startsWith(s.round+'/')){
  releasePaint(obj.children[0]);scene.remove(obj);items.delete(key)
 }
}
import {mixer} from './sound.js'
import {clouds} from './smoke.js'
import {told} from './mix.js'
import {told as weaponStats} from './arms.js'
import {worldNow,timeScale,setTimeScale} from './world-clock.js'
import {bulletHoles} from './impacts.js'
let mute=false
let team,id,state,prev,yaw=0,pitch=0,fire=false,kick=0,round=-1,weapon=0,seq=0,stamp=0,arrived=0
let drift=0,secondary=false,altTap=false,notice='',noticeUntil=0
let useUntil=0,tuckUntil=0,jumpUntil=0,reloadUntil=0,tapped=false,unlocked=false,hit=0,shellUntil=0,hurt=0,lobby,joining=false,offline=false
const keys=new Set(),buttons=[...document.querySelectorAll('#lobby .row button:not([id])')]
const key=k=>+keys.has(k)
const sim=local.instance.exports
const drawClouds=clouds(scene,sim,handheld)
const hull=new Uint8Array(collision)
new Uint8Array(sim.memory.buffer,sim.buffer(),hull.length).set(hull)
sim.init(hull.length/4)
const hullTree=new Float32Array(sim.memory.buffer,sim.buffer(),hull.length/4),solidHulls=movingCover(map,hullTree),changing=fixtures(map,hullTree)
const predicted=new Float32Array(sim.memory.buffer,sim.actor(),16)
import {surfaceIndex} from './acoustics.js'
const surfaceAt=surfaceIndex(map,geo.attributes.position.data.array)
const audio=mixer(map,sim,surfaceAt),impacts=bulletHoles(scene,tex,audio)
const rooms=await drawFixtures(scene,map,tex,geometry,audio)
const remote=timeline(),presses=recordButtons(),shots=trigger()
// Moves shown before the server confirms them, up to half a second.
const foresight=30
let pending=[],seenFrame
// How far the match has turned this player's view. Commands say how much of it they include.
let turn=0
function predict(i){if(i.turn!==turn)i={...i,yaw:i.yaw+turn-i.turn};advance(sim,i,state.players[id],state.players,state.result?undefined:state.carrier===id,state.movement)}
const modelFields=[$('tModel'),$('ctModel')]
const chosen=[null,null],savedModels=[0,0]
function displayModel(team,index){
 const field=modelFields[team]
 field.selectedIndex=index
 const portrait=$(team?'ctPortrait':'tPortrait'),src='outfit-'+team+'-'+index+'.jpg'
 if(portrait.getAttribute('src')!==src)portrait.src=src
}
for(const [team,field] of modelFields.entries()){
 for(const name of teamModels[team]){
  const option=document.createElement('option')
  option.textContent=name
  option.value=field.length
  field.append(option)
 }
 field.onchange=()=>{
  chosen[team]=field.selectedIndex
  displayModel(team,chosen[team])
 }
}
import {hudLayer,named} from './hud.js'
import {checkInfo,powers,reportLink} from './mod-info.js'
import {inline,markdown} from './markdown.js'
let drawMod
$('modLine').querySelector('button').onclick=()=>$('disclaimer').showModal()
$('disclaimer').onclick=e=>{if(e.target===$('disclaimer')||e.target.localName==='button')$('disclaimer').close()}
function updateLobby(){
 if(!lobby)return
 const n=+$('size').value
 buttons.forEach((b,t)=>{
  const count=lobby.roster.filter((s,j)=>s&&j%2===t).length
  modelFields[t].disabled=offline||joining
  b.disabled=offline||joining||count>=n
  $(t?'ctcount':'tcount').textContent=count+'/'+n
 })
}
$('size').onchange=updateLobby
$('visibility').onclick=async()=>{
 const button=$('visibility')
 button.disabled=true
 try{
  const res=await fetch('/community/'+(lobby.privateRoom?'public':'private'),{method:'POST'})
  if(!res.ok)throw Error()
  $('invite').open=true
 }catch{$('load').textContent='Could not switch visibility. Wait for an empty room.'}
 finally{button.disabled=!!lobby.size}
}
const weapons=new Set([...Object.keys(views),...Object.keys(map.objective),...Object.keys(map.silenced).map(k=>k+'_sil')])
loadPatterns(patterns,tex)
// A match starts with
// a knife and pistol, so the other first-person models and the sound banks can
// follow once the lobby is open. Both load on demand if they are needed sooner.
const starters=new Set(['knife','glock18','usp'])
const first=Object.keys(views).filter(code=>starters.has(code))
const later=Object.keys(views).filter(code=>!first.includes(code))
const tasks=[
 addScenery,
 ...first.map(code=>()=>firstPerson.preload(code)),
 ...Array.from(weapons,code=>()=>loadWeapon(code)),
 ...['penetrate.png','logo.png','tr-logo.png','ct-logo.png',
  ...teamModels.flatMap((names,t)=>names.map((_,i)=>'outfit-'+t+'-'+i+'.jpg'))].map(name=>async()=>{
  const image=new Image()
  image.src=name
  await image.decode()
 }),
 ...['Menu','Hud','Arms','Silenced','ClassicIcons','Death'].map(font=>()=>document.fonts.load('16px '+font))
]
$('load').textContent='Preparing weapons and sound…'
await prepare(tasks,(done,total)=>{$('load').textContent='Preparing match · '+Math.floor(done*100/total)+'%'})
$('load').textContent='Checking textures…'
const failed=(await Promise.all(textures)).find(Boolean)
if(failed)throw Error('Missing texture '+failed)
sunlight?.separate(geo,tex(map.lightmap,true))
sharpen()
renderer.domElement.addEventListener('webglcontextrestored',()=>sunlight?.restore())
textures.length=0
// A fast turn can expose dozens of unseen props in one frame. Upload their
// decoded maps during desktop loading, without forcing every weapon into VRAM.
if(!handheld){
 $('load').textContent='Preparing scenery…'
 sceneryTextures.add(allyIcon.map)
 for(const name of [...library.flash,library.dust,library.strike])sceneryTextures.add(cache[name])
 for(const texture of sceneryTextures)if(texture)renderer.initTexture(texture)
}
sceneryTextures.clear()
// Two at a time, so a slow connection keeps room for live match traffic.
background([...later.map(code=>()=>firstPerson.preload(code)),...banks.map(audio.bankTask)],2)
 .then(complete=>{if(complete)audio.checkSounds(voices)}).catch(error=>console.warn(error.message))
// Bots carry painted guns. Build that paint's shaders in the background now, not when the first one comes into view.
const samples=new T.Group()
for(const code of ['ak47','glock18','knife']){const gun=worldGuns[code].clone();paint(gun,1);samples.add(gun)}
samples.add(drawClouds.sample)
Promise.all([renderer.compileAsync(samples,camera,scene),scope.ready()]).catch(error=>console.warn(error.message))
$('load').textContent='Connecting to lobby…'
import {armory} from './armory.js'
const loadout=armory(worldGuns,tex,change=>{
 if(change.team!=null)chosen[change.team]=null
 net.customize(change)
})
// Others see your crosshair while they watch you.
let telling
function tellLook(){clearTimeout(telling);telling=setTimeout(()=>{if(id!=null)net.command({look:packLook(scopeStyle())})},150)}
onLook(tellLook)
const net=connect(map.geo,receive,(msg,closed)=>{
 $('load').textContent=msg
 if(closed){
  offline=true;capture();updateLobby();$('retry').hidden=false
  if(state){
   ui.close()
   $('lobby').style.display=''
   $('hud').hidden=true
   $('retry').focus()
  }
  releaseAim();$('message').textContent=msg
 }
})
// Some touch browsers retarget the compatibility click to the lobby background.
for(const button of buttons){
 let down
 button.onpointerdown=e=>{if(e.pointerType==='touch')down=e}
 button.onpointercancel=()=>{down=null}
 button.onpointerup=e=>{
  const start=down
  down=null
  if(!start||start.pointerId!==e.pointerId||button.disabled||joining)return
  if(Math.hypot(start.clientX-e.clientX,start.clientY-e.clientY)<12)button.click()
 }
}
buttons.forEach((b,t)=>b.onclick=()=>{
 if(joining||offline)return
 joining=true;updateLobby();enter()
 const mode=$('mode').value
 $('load').textContent='Joining team…'
 net.join({team:t,model:modelFields[t].selectedIndex,name:$('name').value,mode:mode==='auto'&&!lobby.lan&&!lobby.live?'ws':mode,size:+$('size').value})
})
let action=0,c4=false,radio=null,radioUntil=0
let following=null
function cycleView(direction){
 const alive=state.players.filter(a=>a.hp&&a.team===team)
 if(!alive.length)return
 const current=alive.findIndex(a=>a.id===following)
 following=alive[(Math.max(0,current)+direction+alive.length)%alive.length].id
}
let radioGroup='quick'
function toggleRadio(open,group='quick'){
 const menu=$('radioMenu')
 menu.hidden=!open
 if(!open)return
 radioGroup=group
 menu.replaceChildren()
 const title=document.createElement('b')
 title.textContent={KeyZ:'Radio commands',KeyX:'Group orders',KeyC:'Reports',quick:'Team radio'}[group]
 menu.append(title)
 for(const [slot,index] of radioGroups[group].entries()){
  const b=document.createElement('button')
  b.textContent=(slot+1)+'   '+calls[index]
  b.onclick=()=>callTeam(index)
  menu.append(b)
 }
 const close=document.createElement('button')
 close.textContent='0   Cancel'
 close.onclick=()=>toggleRadio(false)
 menu.append(close)
 if(touch.active)releaseAim()
}
function callTeam(index){
 if(index!=null)net.command({radio:index,round})
 toggleRadio(false)
}
$('radioMenu').onpointerdown=e=>e.stopPropagation()
$('radioMenu').onmousedown=e=>e.stopPropagation()
const binds=bindings(),hint=binds.label
$('panel').addEventListener('close',binds.cancel)
function equipment(cmd){net.command({...cmd,round,action:++action})}
let priming=null
let armed=false,knife=false,grenade='he',zoom=false,night=false
// Remember local selections immediately, even when two switches fit between
// server snapshots. Guns use inventory slots, grenades use their exact type.
const recentItems=[]
function heldItem(){
 return armed?grenade:c4?'c4':knife?'knife':weapon
}
function equip(item,slot=weapon){
 const old=heldItem()
 if(old!==item){
  cancelPrime()
  const index=recentItems.indexOf(old)
  if(index>=0)recentItems.splice(index,1)
  recentItems.unshift(old)
 }
 weapon=typeof item==='number'?item:slot
 knife=item==='knife';c4=item==='c4';zoom=false
 armed=typeof item==='string'&&!knife&&!c4
 if(armed){grenade=item;fire=tapped=secondary=altTap=false}
}
function quickSwitch(me){
 const current=heldItem()
 const available=item=>{
  if(item===current)return false
  if(typeof item==='number')return !!me.loadout[item]
  if(item==='c4')return state.carrier===id
  if(item==='knife')return true
  return me.grenades[item]>0&&!me.throwDelay&&!me.attach
 }
 const next=recentItems.find(available)??[weapon,1-weapon,'knife'].find(available)
 if(next!=null)equip(next)
}
const ui=panels(()=>state?.players[id],action=>net.command({...action,round}),()=>{
 releaseAim();zoom=false
},()=>{if(state&&!offline)enter()},key=>audio.play(key,.17),loadout)
document.querySelector('.sample').style.backgroundImage='linear-gradient(110deg,#65422811,#172b4255)'+(onDust?',url('+map.ranges.find(a=>a[0].includes('stonewall02c'))[2]+')':'')
const chat=$('chat'),historyLines=$('radioLine')
let teamOnly=false,hideLogAt=0
function logLine(text){
 const line=document.createElement('div')
 line.textContent=text
 historyLines.append(line)
 if(historyLines.childElementCount>5)historyLines.firstChild.remove()
 hideLogAt=performance.now()+9000
 historyLines.hidden=false
}
function receive(s){
 if(s.roundSkins)return loadout.startRound(s.roundSkins,s.glove)
 if(s.profile){
  for(const team of [0,1]){
   if(!s.lobby&&s.profile.models[team]!==savedModels[team])chosen[team]=null
   savedModels[team]=s.profile.models[team]
   displayModel(team,chosen[team]??savedModels[team])
  }
  loadout.receive(s.profile)
  if(s.award?.unlocked)logLine('Unlocked · '+(shop[s.award.code]?.name||'Knife')+' / '+s.award.unlocked)
  if(!s.lobby)return
 }
 if(s.chat){
  if(state&&s.round===round)logLine((s.dead?'*DEAD* ':'')+(s.teamOnly?'(TEAM) ':'')+state.names[s.from]+'  ·  '+s.chat)
  return
 }
 if(s.radio!=null){
  if(!state||s.round!==round||state.players[s.from]?.team!==team)return
  radio=s;radioUntil=performance.now()+4000
  logLine(state.names[s.from]+(s.location?' @ '+s.location:'')+' (RADIO)  '+calls[s.radio])
  audio.play(voices[team]?.[s.radio]||'select',.32,null,220,'radioVolume')
  return
 }
 if(s.equipment){
  if(s.round!==round)return
  if(!s.error){
   equip(s.knife?'knife':s.c4?'c4':s.slot,s.slot)
   audio.play('confirm',.15)
  }
  notice=s.error||(s.taken?'Picked up':'Dropped')
  noticeUntil=performance.now()+750
  return
 }
 if(s.receipt){
  if(!s.error&&(shop[s.key]?.cap||['rebuy','auto'].includes(s.key)))equip(s.slot)
  if(!s.error&&shop[s.key]?.group==='Grenades'){armed=false;grenade=s.key}
  ui.receipt(s)
  notice=s.error||(gunOf(state?.players[id],s.key)?.name||'Loadout')+' purchased'
  noticeUntil=performance.now()+1100
  return
 }
 if(s.lobby){
  lobby=s
  // Everything here comes from the host, so it is checked before it is shown.
  let mod
  try{mod=s.mod&&checkInfo(s.mod)}catch{}
  const {maker}=$('disclaimer').dataset,report=mod&&reportLink(s.mod,maker),[title,,link]=$('modLine').children
  $('modLine').hidden=!mod
  if(mod){
   title.textContent='Version '+mod.version+(maker?' · by '+maker:'')
   const [can,care]=$('disclaimer').querySelectorAll('p')
   can.textContent=mod.uses.length?'This game can '+mod.uses.map(k=>powers[k]).join(', ')+'.':'This game changes only what is on the screen.'
   care.textContent='It runs in a sandbox, cut off from your files, your accounts and other sites.'+(maker?' It passed the automatic checks, but nobody has reviewed it.':'')
  }
  link.hidden=!report;if(report)link.href=report
  $('modShort').hidden=!mod?.description;$('modShort').replaceChildren(...inline(mod?.description??''))
  $('modAbout').hidden=!mod?.about;$('modAbout').replaceChildren(markdown(mod?.about??''))
  $('mode').options[0].textContent=handheld?'Automatic':s.lan?'Auto · WebRTC first':'Auto · Local'
  $('visibility').hidden=!s.canManage
  $('visibility').disabled=!!s.size
  $('visibility').textContent=s.privateRoom?'Invite only · Make public':'Public · Make invite only'
  $('invite').hidden=!s.invite
  if(s.invite){
   $('roomLink').value=s.invite
   $('roomLink').onclick=e=>e.currentTarget.select()
  }
  if(s.size)$('size').value=s.size
  $('size').disabled=!!s.size
  $('kind').textContent=(s.solo?'SOLO':s.live?'LIVE':s.lan||s.invite?'LAN':'LOCAL')+' ROOM　 /　 '+(s.mod?'CUSTOM':mapInfo.goal.toUpperCase())
  $('roster').textContent=s.size?'In game · '+s.roster.filter(Boolean).join(', '):(s.mod?'':`First to ${winsToMatch} round wins. `)+'Bots fill open seats.'
  if(mod){
   $('lobby').classList.add('modLobby')
   const title=$('lobby').querySelector('h1');title.textContent=mod.name
   if(mod.cover){const img=document.createElement('img');img.src='cover-'+mod.cover+'.jpg';img.alt='';title.prepend(img)}
  }
  if(!joining)$('load').textContent=s.live||s.lan||s.invite?'Connected · Choose a team to join.':'Local play · Start in LAN mode for other devices.'
  updateLobby();return
 }
 if(s.busy){releaseAim();joining=false;updateLobby();$('load').textContent='Side full. Choose the other team.';return}
 if(s.team!=null){team=s.team;id=s.id;tellLook();$('load').textContent='Starting match…';return}
 if(id==null||s.round<round||state&&s.round===round&&s.frame<=state.frame)return
 if(!state){audio.join();$('lobby').style.display='none';$('hud').hidden=false}
 const me=s.players[id]
 if(s.carrier!==id)c4=false
 if(me.throwDelay>24||!me.grenades[grenade])armed=false
 if(!armed||s.result||s.round!==round)cancelPrime()
 if(!me.grenades[grenade])grenade=Object.keys(me.grenades).find(k=>me.grenades[k])||'he'
 if(s.round!==round){
  recentItems.length=0
  hit=shellUntil=0
  localMotion.reset();debt=0;viewer=-1
  clearInput();following=null;radio=null;toggleRadio(false);historyLines.replaceChildren();hideLogAt=0
  seenFrame=undefined;armed=false;yaw=me.yaw;turn=me.turn||0;pitch=me.pitch;round=s.round;c4=!!me.c4;knife=!!me.knife;zoom=false;kick=0;weapon=me.weapon;pending=[];state=null
 }
 // Poses and sounds both run on these times.
 const mix=told(s.mix)
 const guns=weaponStats(s.weapons)
 s.guns=guns
 for(const a of s.players){a.mix=mix;a.guns=guns}
 setTimeScale(s.timeScale)
 updateDeaths(s,id)
 solidHulls.update(s.debris||{});changing.update(s)
 prev=state||s
 const old=prev.players[id]
 if((me.turn||0)!==turn){yaw+=(me.turn||0)-turn;turn=me.turn||0}
 const able=!s.result&&s.frame>s.freeze
 shots.sync(me,able)
 if(!state||me.shots<old.shots)shots.reset()
 me.heard=Math.max(me.shots,shots.heard)
 audio.snapshot(s,prev,id,me.hp?id:following??id,shots.heard);combat.receive(s,state,worldCode,id,shots.heard);shots.told();rooms.receive(s,state,p=>p[2]-300*sim.trace(p[0],p[1],p[2],0,0,-300,0));impacts(s,record=>combat.impact(record,id,s.players))
 if(me.acquired?.frame>prev.frame){
  if(me.acquired.draw)equip(me.acquired.slot)
  notice='Picked up '+gunOf(me,me.acquired.code).name
  noticeUntil=performance.now()+950
 }
 for(const [k,h] of (s.hostages||[]).entries()){
  const boss=s.players[h.leader]
  if(boss&&s.round===prev.round&&prev.hostages?.[k].leader!==h.leader)audio.play(voices[1][calls.indexOf('Follow me')],.3,h.leader===id?null:[boss.p[0],boss.p[1],boss.p[2]+60],240,'radioVolume')
 }
 if(s.saved&&s.saved.frame!==prev.saved?.frame&&s.round===prev.round){notice=s.saved.by===id?'Hostage rescued  ·  $1000':'Hostage rescued';noticeUntil=performance.now()+1800}
 if(old.hp&&!me.hp){clearInput();toggleRadio(false);night=false}
 if(!me.hp&&!s.players[following]?.hp)following=s.players.find(a=>a.hp&&a.team===team)?.id??null

 kick=me.recoil||0;drift=me.drift||0
 if(me.weapon!==old.weapon||me.knife||me.attach)zoom=false
 if(!old.reload&&me.reload){reloadUntil=0;zoom=false}
 if(me.hits>old.hits)hit=performance.now()+260
 if(me.shots!==old.shots)shellUntil=0
 const shell=me.shellHit
 if(shell&&(!state||shell.frame!==old.shellHit?.frame)){
  hit=performance.now()+300
  shellUntil=performance.now()+650
  label($('shellHit'),shell.damage+' dmg · '+shell.hits+(shell.hits===1?' pellet':' pellets'))
 }
 if(old.hp>me.hp)hurt=performance.now()+280
 stamp=performance.now();arrived=worldNow(stamp);state=s;remote.push(s,arrived)
 if(me.p.length<16)predicted.fill(0,me.p.length<10?8:10)
 predicted.set(me.p)
 pending=pending.filter(i=>i.seq>s.acks[id])
 if(s.frame>s.freeze&&me.hp)for(const i of pending){predict(i);shots.step(i)}
 shots.settle()
 ownShot()
}
// Sound, flash and kick of a shot that has just left your gun.
function ownShot(){
 const n=shots.next(),me=state.players[id]
 if(!n)return
 me.heard=n
 audio.shot(me);combat.shot(me,worldCode(me),n)
}
// Off, the mouse feels as it does everywhere else on this computer. On, the system's pointer speed
// and acceleration are left out.
const rawMouse=$('rawMouse')
rawMouse.checked=preferences.getItem('dust.rawMouse')==='true'
rawMouse.onchange=()=>preferences.setItem('dust.rawMouse',rawMouse.checked)
let wantsAim=false,aimRequest=null,firstMotion=false
const surface=renderer.domElement
function clearInput(){
 cancelPrime()
 presses.reset()
 pad.reset()
 touch.reset()
 keys.clear();secondary=altTap=fire=tapped=false;reloadUntil=useUntil=tuckUntil=jumpUntil=hops=0
}
function releaseAim(){
 clearInput();aimRequest=null;wantsAim=unlocked=false;surface.style.cursor=''
 if(document.pointerLockElement===surface)document.exitPointerLock()
}
function enter(){
 if(offline||ui.active()||touch.active||pad.active)return
 // Keep clicks available immediately, but ignore cursor travel until the
 // browser has switched to relative motion or declined the request.
 firstMotion=true
 wantsAim=true;unlocked=document.pointerLockElement!==surface
 surface.style.cursor='none'
 if(!unlocked)return
 try{
  const lock=raw=>{
   const request=raw?surface.requestPointerLock({unadjustedMovement:true}):surface.requestPointerLock()
   aimRequest=request
   request?.catch(error=>{
    if(aimRequest!==request)return
    aimRequest=null
    if(raw&&error.name==='NotSupportedError')lock(false)
   })
  }
  lock(rawMouse.checked)
 }catch{aimRequest=null}
}
const either=name=>!!(key(name+'Left')||key(name+'Right'))
// Keep Escape captured in fullscreen even when a menu releases the mouse.
// Reuse the existing lock across pointer changes to avoid a gap on menu open.
let capturedKeys='',lockRequest=0,escapeLocked=false
function capture(){
 const keys=document.fullscreenElement&&!offline?['Escape',...binds.keyboard()]:[]
 const signature=keys.join(',')
 if(signature===capturedKeys)return
 capturedKeys=signature
 const request=++lockRequest
 escapeLocked=false
 if(!keys.length){navigator.keyboard?.unlock?.();return}
 if(!navigator.keyboard?.lock)return
 // A custom binding may not be a recognized physical key on this browser.
 async function lock(codes){
  try{
   await navigator.keyboard.lock(codes)
   if(request===lockRequest)escapeLocked=true
  }catch(error){
   if(request===lockRequest&&codes.length>1&&error.name==='InvalidAccessError')lock(['Escape'])
  }
 }
 lock(keys)
}
function menuShortcuts(){
 const buy=ui.section()==='buy',pause=ui.section()==='pause'
 const full=!!(document.fullscreenElement||document.webkitFullscreenElement)
 const warn=full&&!escapeLocked&&!handheld&&(buy||pause)
 const help=$('fullscreenHint')
 help.hidden=!warn&&!(pause&&escapeLocked)
 if(pause&&escapeLocked)label(help,'Tap Esc to resume. Hold Esc to exit fullscreen.')
 if(warn)label(help,'Esc exits fullscreen here. Press '+hint('Backquote')+' to open and close the menu instead.')
 const shortcut=handheld?'':buy?hint('KeyB')+(full&&!escapeLocked?'':' / Esc'):pause?hint('Backquote')+(full&&!escapeLocked?'':' / Esc'):''
 label($('dismiss'),shortcut?'Close　'+shortcut:'Close　×')
}
import {fullscreen} from './display.js'
document.addEventListener('fullscreenchange',capture)
document.addEventListener('webkitfullscreenchange',capture)
// The lobby fullscreen button works while prepare() is still loading assets.
capture()
function releaseAction(code){
 if(priming&&priming.code===code){
  const {short,key}=priming
  priming=null
  if(armed&&key===grenade&&state?.players[id]?.hp&&!ui.active()&&!offline)toss(short)
 }
 keys.delete(code)
 if(code==='Mouse0')fire=false
 if(code==='Mouse2')secondary=false
}
const editable=e=>e.target.closest?.('#name,#chat,#roomLink')
for(const type of ['selectstart','dragstart','contextmenu'])document.addEventListener(type,e=>{
 if(!editable(e)&&(document.body.classList.contains('mobile')||e.pointerType==='touch'))e.preventDefault()
})
$('nightButton').onclick=()=>{
 if(state?.players[id]?.nv)night=!night
 ui.close()
}
function cancelPrime(){
 if(!priming)return
 priming=null
 if(!offline)net.command({prime:false,round})
}
function prime(button){
 if(priming||!state||offline)return
 const me=state.players[id]
 if(!me.hp||me.throwDelay||me.attach||!me.grenades[grenade]||state.result)return
 if(state.frame<=state.freeze){notice='Throw after freeze time';noticeUntil=performance.now()+1200;return}
 priming={code:'Mouse'+button,key:grenade,short:button===2||!!either('Shift')}
 net.command({prime:grenade,round})
}
function toss(short){
 if(priming)return
 const me=state.players[id]
 const error=state.frame<=state.freeze?'Throw after freeze time':!me.grenades[grenade]?'No grenades':me.throwDelay?'Throw in progress':me.attach?'Finish attaching first':''
 if(error){notice=error;noticeUntil=performance.now()+1300;return}
 if(armed)equip(weapon)
 fire=tapped=secondary=altTap=zoom=false
 net.command({toss:grenade,short,round})
}
function pressAction(code){
 if(!code||!chat.hidden)return
 if(state&&!ui.active()&&(code==='Enter'||code==='KeyU')){
  teamOnly=code==='KeyU'
  toggleRadio(false);mouseHeld.clear();releaseAim()
  chat.placeholder=(teamOnly?'Team':'All')+'  ·  Enter to send, Esc to cancel'
  chat.hidden=false;chat.focus()
  return
 }
 if(code==='Mouse0'||code==='Mouse2'){
  if(!ui.active()&&state)aimButton(code==='Mouse0'?0:2)
  return
 }
 if(code==='WheelUp'||code==='WheelDown'){
  if(state&&!ui.active())cycleSlot(code==='WheelUp'?-1:1)
  return
 }
 if(state?.players[id]?.hp&&!ui.active()&&['KeyZ','KeyX','KeyC','KeyT'].includes(code)){
  const group=code==='KeyT'?'quick':code
  toggleRadio($('radioMenu').hidden||radioGroup!==group,group)
  return
 }
 if(!$('radioMenu').hidden){
  if(/^Digit[1-9]$/.test(code)){callTeam(radioGroups[radioGroup][Number(code.at(-1))-1]);return}
  if(['Escape','Digit0'].includes(code)){toggleRadio(false);return}
  if(['KeyJ','KeyK','KeyB','KeyO'].includes(code))toggleRadio(false)
 }
 if(code==='KeyJ'){ui.toggle('audio');return}
 if(state&&ui.hotkey({code})){return}
 if(state&&!ui.active()&&code==='KeyF'){fullscreen();return}
 if(code==='KeyK'){ui.toggle('custom');return}
 if(!state)return
 if(code==='KeyB'){ui.toggle('buy');return}
 if(ui.active())return
 const me=state.players[id]
 if(!me.hp&&code==='KeyQ'){cycleView(1);return}
 if(code==='KeyE'&&me.pickup!=null){equipment({take:me.pickup});return}
 if(code==='KeyQ')return quickSwitch(me)
 if(code==='Digit1'||code==='Digit2'){
  const slot=code==='Digit1'?0:1
  if(me.loadout[slot])equip(slot)
  return
 }
 if(code==='Digit3')return equip('knife')
 if(code==='Digit5'&&state.carrier===id)return equip(c4?weapon:'c4')
 if(code==='KeyG'){
  cancelPrime()
  if(c4)equipment({drop:'c4'})
  else if(!knife&&me.loadout[weapon])equipment({drop:me.loadout[weapon]})
  return
 }
 if(code==='KeyH')return toss(either('Shift'))
 if(code==='Digit4'){
  const stock=state.players[id].grenades,opts=Object.keys(stock).filter(k=>stock[k])
  if(!opts.length){notice='No grenades';noticeUntil=performance.now()+1300;return}
  if(me.throwDelay||me.attach){notice=me.attach?'Finish attaching first':'Throw in progress';noticeUntil=performance.now()+1100;return}
  cancelPrime()
  return equip(armed?opts[(opts.indexOf(grenade)+1)%opts.length]:grenade)
 }
 if(code==='Space'||code==='KeyY')jumpUntil=worldNow()+50
 if(code==='KeyY')tuckUntil=worldNow()+550
 keys.add(code)
 if(code==='KeyE')useUntil=worldNow()+50
 if(code==='KeyR')reloadUntil=worldNow()+250
 if(code==='KeyN'&&state.players[id].nv)night=!night
 if(code==='KeyM')mute=audio.mute()
 if(code==='KeyL'&&!document.pointerLockElement)location.reload()
}
function cycleSlot(direction){
 cancelPrime()
 if(!state.players[id].hp){cycleView(direction);return}
 const slots=[0,1,2].filter(k=>k===2||state.players[id].loadout[k])
 const slot=slots[(slots.indexOf(knife?2:weapon)+direction+slots.length)%slots.length]
 equip(slot===2?'knife':slot)
}
onkeydown=e=>{
 if($('installGuide').open||$('admission')?.open)return
 if(!chat.hidden){
  if(e.code==='Escape'||e.key==='Enter'&&!e.isComposing){
   e.preventDefault()
   const said=e.key==='Enter'?chat.value.trim():''
   // A code is between this player and the game. Everything else is chat.
   if(said.toLowerCase()==='/'+skinCode){net.customize({unlock:skinCode});logLine('Every skin is unlocked. Pick yours under Loadout.')}
   else if(said)net.command({chat:chat.value,teamOnly,round})
   chat.value='';chat.hidden=true;enter()
  }
  return
 }
 if(e.target.id==='name'||e.metaKey||offline)return
 if(binds.listening()){
  e.preventDefault()
  if(!e.repeat)binds.assign(e.code)
  return
 }
 const code=binds.resolve(e.code)
 if(e.code==='Escape'){
  if(state||ui.active())e.preventDefault()
  if(e.repeat)return
  if(ui.active()){e.preventDefault();ui.close();return}
  if(!$('radioMenu').hidden){e.preventDefault();toggleRadio(false);return}
  if(state){e.preventDefault();ui.toggle('pause')}
  return
 }
 // Like Escape, but browsers do not leave fullscreen for it. It closes any menu as well.
 if(code==='Backquote'&&(state||ui.active())&&!e.target.matches?.('input:not([type=checkbox],[type=range],[type=color]),textarea')){
  e.preventDefault()
  if(e.repeat)return
  if(ui.active())ui.close()
  else{toggleRadio(false);ui.toggle('pause')}
  return
 }
 // Numbered menus keep their printed shortcuts regardless of weapon binds.
 if(ui.active()){
  if(ui.section()==='pause'&&(e.code==='Digit0'||e.code==='Numpad0')){
   e.preventDefault();if(!e.repeat)ui.close();return
  }
  if(ui.section()==='buy'&&code==='KeyB'){
   e.preventDefault();if(!e.repeat)ui.close();return
  }
  if(ui.section()==='buy'&&ui.hotkey(e)){e.preventDefault();return}
  if(!e.repeat&&({KeyJ:'audio',KeyK:'custom'})[code]===ui.section()){
   e.preventDefault();ui.close()
  }
  return
 }
 if(!$('radioMenu').hidden&&/^(Digit|Numpad)[0-9]$/.test(e.code)){
  e.preventDefault();if(!e.repeat)pressAction('Digit'+e.code.at(-1));return
 }
 if(!state){
  if(!e.repeat&&['KeyK','KeyJ'].includes(code)&&e.target===document.body)pressAction(code)
  return
 }
 if(code||e.ctrlKey||e.altKey)e.preventDefault()
 if(!e.repeat)pressAction(code)
}
onkeyup=e=>chat.hidden&&releaseAction(binds.resolve(e.code))
onblur=()=>{
 mouseHeld.clear();toggleRadio(false);releaseAim()
 // A hidden tab can stop receiving animation frames before the next tick.
 sendInput(false)
}
oncontextmenu=e=>{if(state&&!ui.active()||binds.listening())e.preventDefault()}
window.addEventListener('wheel',e=>{
 if(!e.deltaY)return
 const physical=e.deltaY>0?'WheelDown':'WheelUp'
 if(binds.assign(physical)){e.preventDefault();return}
 if(!state||ui.active()||!document.pointerLockElement&&!unlocked)return
 e.preventDefault()
 const code=binds.resolve(physical)
 if(code==='Space'){hops=Math.min(3,hops+1);return}
 pressAction(code)
 if(code&&!code.startsWith('Wheel'))setTimeout(()=>releaseAction(code),65)
},{passive:false})
let recordedMouse=false
const mouseHeld=new Map()
window.addEventListener('click',e=>{
 if(recordedMouse){recordedMouse=false;e.preventDefault();e.stopPropagation()}
},true)
onmousedown=e=>{
 if(!chat.hidden)return
 recordedMouse=false
 const button=e.ctrlKey&&e.button===2&&!!(e.buttons&1)?0:e.button
 const physical='Mouse'+button
 if(binds.assign(physical)){
  e.preventDefault();recordedMouse=button===0
  return
 }
 if(!state||ui.active()||touch.active&&e.sourceCapabilities?.firesTouchEvents)return
 if(!document.pointerLockElement&&!unlocked&&!touch.active){enter();return}
 const code=binds.resolve(physical)
 if(code){e.preventDefault();mouseHeld.set(e.button,code);pressAction(code)}
}
onmouseup=e=>{releaseAction(mouseHeld.get(e.button));mouseHeld.delete(e.button)}
function aimButton(button){
 if(!$('radioMenu').hidden){toggleRadio(false);return}
 if(state&&!state.players[id].hp){cycleView(button===2?-1:1);return}
 if(state&&armed)return prime(button)
 if(button===2&&state){
  if(!pad.active&&!touch.active&&!document.pointerLockElement&&!unlocked){enter();return}
  if(c4)return
  const current=state.players[id],code=current.loadout[current.weapon]
  // Without a gun the knife is in hand, whatever was chosen last.
  if(knife||!code){secondary=altTap=true;return}
  if(['usp','m4a1','glock18','famas'].includes(code)){net.command({alt:true,code,round});return}
  if(shop[code]?.group==='Snipers'||['aug','sg552'].includes(code)){
   audio.play(map.soundbank?.awp?.zoom,.2,null,220,'weapons');zoom=shop[code].group==='Snipers'?(Number(zoom)+1)%3:!zoom
  }
 }
 if(id!=null&&button===0)fire=tapped=true
}
document.onpointerlockchange=()=>{
 if(document.pointerLockElement===surface){
  if(!wantsAim||ui.active())return releaseAim()
  aimRequest=null;firstMotion=true;unlocked=false
 }else if(!unlocked){
  const menu=wantsAim&&state&&!ui.active()&&document.hasFocus()&&!offline
  releaseAim()
  if(menu)ui.toggle('pause')
 }
 capture()
}
onmousemove=e=>{
 if(!wantsAim||ui.active()||aimRequest||(!unlocked&&document.pointerLockElement!==surface))return
 const dx=e.movementX,dy=e.movementY
 if(!dx&&!dy)return
 // Some browsers report the warp from the menu cursor to the game as
 // one large delta. Only guard the first nonzero sample, never live flicks.
 if(firstMotion){
  firstMotion=false
  if(Math.max(Math.abs(dx),Math.abs(dy))>64)return
 }
 const angle=$('mouseSpeed').value*countAngle
 yaw-=dx*angle*lookSpeed()
 pitch=clamp(pitch-dy*angle*lookSpeed(true),-1.54,1.54)
}
import {touchControls} from './touch.js'
const touch=touchControls((name,down,cancelled)=>{
 if(cancelled&&(name==='fire'||name==='alt'))cancelPrime()
 if(name==='fire'&&state&&!state.players[id].hp){if(down)cycleView(1);return}
 if(name==='radio'){if(down)toggleRadio($('radioMenu').hidden);return}
 if(down&&!$('radioMenu').hidden)toggleRadio(false)
 const menus={buy:'buy',audio:'audio',settings:'pause'}
 if(menus[name]){if(down)ui.toggle(menus[name]);return}
 if(name==='fire'){if(!down)return releaseAction('Mouse0');if(armed)return prime(0);fire=tapped=true;return}
 if(name==='alt'){
  if(down)aimButton(2)
  else{releaseAction('Mouse2');if($('holdScope').checked)zoom=false}
  return
 }
 const code={jump:'Space',duck:'KeyV',walk:'ShiftLeft',use:'KeyE',scores:'Tab',reload:'KeyR',swap:'KeyQ',knife:'Digit3',cycle:'Digit4',bomb:'Digit5',drop:'KeyG',toss:'KeyH'}[name]
 if(down)pressAction(code)
 else keys.delete(code)
},(dx,dy)=>{
 const rate=.005*$('touchSpeed').value/100
 yaw-=dx*rate*lookSpeed();pitch=clamp(pitch-dy*rate*lookSpeed(true),-1.54,1.54)
},()=>state&&!offline&&!ui.active())
import {controller} from './controller.js'
const pad=controller({
 action:(code,down)=>down?pressAction(code):releaseAction(code),
 clear:clearInput,
 context:()=>$('installGuide').open||$('disclaimer').open||offline||touch.editing||!chat.hidden||binds.listening()?'':ui.active()?'dialog':state?'play':'lobby',
 menu:()=>{if(ui.active())ui.close();else ui.toggle(state?'pause':'pad')},
 look:(dx,dy)=>{
  yaw-=dx*lookSpeed()
  pitch=clamp(pitch-dy*lookSpeed(true),-1.54,1.54)
 }
})
document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseAim();sendInput(false)}})
const localMotion=new LocalMotion(),eyeHeight=new EyeHeight(),tick=1/60
let debt=0
// Each wheel notch is its own jump, released for a tick before the next, so that
// scrolling can hop. Held together, quick notches would be one long press.
let hops=0,jumped=false
// Keep manual firing independent. A semi-auto needs a release between presses.
let autoPressed=false
function automatic(i){
 if(!touch.autoShoot()||pad.active||document.hidden||ui.active()||!chat.hidden||!$('radioMenu').hidden||
    state.result||state.frame<=state.freeze||performance.now()-stamp>250/Math.min(1,timeScale())||
    i.fire||i.secondary||i.reload||i.use||knife||c4||armed||priming)return false
 const me=state.players[id],code=me.loadout[weapon],gun=gunOf(me,code)
 if(!me.hp||me.blind||me.bolt||me.reload||me.progress||me.throwDelay||me.selected||me.knife||me.c4||
    !me.ammo||me.weapon!==weapon||!gun?.cap)return false
 if(autoPressed&&(!gun.fullAuto||me.modes?.[code]))return false
 const a=yaw+drift,b=clamp(pitch+kick,-1.54,1.54)
 return touchTarget(camera.position.toArray(),[Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b)],
   me,state,avatars,hitboxes,sim,gun.range)
}
function sendInput(simulate=true){
 if(!state||offline)return
 const hop=hops>0&&!jumped
 if(hop)hops--
 const i={aspect:Math.round(camera.aspect*100)/100,deepScope:zoom===2||undefined,yaw,turn,pitch,knife,c4,seenFrame,grenade:armed?grenade:undefined,zoom:!!zoom&&!state.players[id].bolt,secondary:secondary||altTap,fire:fire||tapped,weapon,round,seq:++seq,f:touch.f||pad.f||key('KeyW')-key('KeyS'),r:touch.r||pad.r||key('KeyD')-key('KeyA'),jump:hop||worldNow()<jumpUntil||!!key('Space')||!!key('KeyY'),walk:pad.walk||either('Shift'),duck:either('Control')||!!key('KeyV')||!!key('KeyY')||worldNow()<tuckUntil,use:!!key('KeyE')||worldNow()<useUntil,reload:worldNow()<reloadUntil||!!key('KeyR')}
 autoPressed=simulate&&automatic(i)
 if(autoPressed)i.fire=true
 jumped=i.jump
 presses.write(i)
 net.input(i);tapped=altTap=false
 if(simulate&&state.frame>state.freeze&&state.players[id].hp&&pending.length<foresight){
  pending.push(i);predict(i);shots.step(i);ownShot()
 }
}
function look(x,y,z,a,b){
 camera.position.set(x,y,z)
 camera.lookAt(x+Math.cos(a)*Math.cos(b),y+Math.sin(a)*Math.cos(b),z+Math.sin(b))
}
function label(node,value){
 if(node.textContent!==value)node.textContent=value
}
let lastRadar=0
function hostageTask(s){
 const safe=s.hostages.filter(h=>h.rescued).length,alive=s.hostages.filter(h=>h.hp&&!h.rescued),mine=alive.filter(h=>h.leader===id).length
 if(!team)return alive.length?'Guard the hostages  ·  '+alive.length+' held':''
 return mine?'Lead '+(mine===1?'the hostage':mine+' hostages')+' to the rescue zone':'Rescue the hostages  ·  '+safe+' / '+s.hostages.length+' safe'
}
function radar(p,heading){
 const ctx=$('radar').getContext('2d')
 ctx.clearRect(0,0,164,164)
 ctx.save();ctx.translate(82,82);ctx.rotate(heading-Math.PI/2)
 ctx.fillStyle='#a1dca14a'
 for(const [x,y,z,u,v] of paths)ctx.fillRect((x-p[0])/12,(p[1]-v)/12,(u-x)/12,(v-y)/12)
 ctx.font='bold 18px Arial';ctx.textAlign='center'
 const objective=!team&&(state.looseBomb||(state.carrier!=null&&state.carrier!==viewer&&state.players[state.carrier].p))
 for(const [x,y,tag] of [...(onDust?[[1160,2480,'A'],[-1536,2680,'B']]:[]),...(state.hostages?[...(team?map.rescue.map(b=>[(b[0]+b[3])/2,(b[1]+b[4])/2,'R']):[]),...state.hostages.filter(h=>h.p&&h.hp).map(h=>[h.p[0],h.p[1],'H'])]:[]),...(state.bomb?[[...state.bomb.slice(0,2),'✹']]:objective?[[...objective.slice(0,2),'C4']]:[])]){
  const dx=x-p[0],dy=p[1]-y,k=Math.max(12,Math.hypot(dx,dy)/65)
  ctx.save();ctx.translate(dx/k,dy/k);ctx.rotate(Math.PI/2-heading)
  ctx.fillStyle=tag==='✹'?'#ff6655':tag==='C4'?'#fff26b':tag==='H'?'#8dff9a':'#ffd88a';ctx.fillText(tag,0,6);ctx.restore()
 }
 if(radio&&performance.now()<radioUntil){
  const dx=radio.p[0]-p[0],dy=p[1]-radio.p[1],k=Math.max(12,Math.hypot(dx,dy)/67)
  ctx.beginPath();ctx.arc(dx/k,dy/k,9+3*Math.sin(performance.now()*.01),0,Math.PI*2)
  ctx.lineWidth=3;ctx.strokeStyle='#7df7ff';ctx.stroke()
 }
 // Draw upright markers over the map, keeping distant players on its rim.
 const ownSide=state.players[viewer]?.team??team
 const markers=[[0,0]]
 for(const a of state.players){
  if(!a.hp||a.id===viewer)continue
  const ally=a.team===ownSide&&!state.freeForAll
  const point=ally?a.p:state.contacts?.[a.id]
  if(!point)continue
  const age=ally?0:state.frame-point[2]
  if(age>=90)continue
  const dx=point[0]-p[0],dy=p[1]-point[1],scale=Math.max(12,Math.hypot(dx,dy)/73)
  // Separate contacts at the same bearing without moving them across
  // the player. Prefer the actual point, then try adjacent positions.
  let x=dx/scale,y=dy/scale
  const radius=Math.hypot(x,y),bearing=Math.atan2(y,x)
  for(let j=0;j<18&&markers.some(([u,v])=>(x-u)**2+(y-v)**2<144);j++){
   const r=Math.max(13,radius),angle=bearing+(j%2?-1:1)*(1+(j>>1))*13/r
   x=r*Math.cos(angle);y=r*Math.sin(angle)
  }
  markers.push([x,y])
  ctx.save();ctx.translate(x,y)
  ctx.globalAlpha=age<6?1:(90-age)/100
  ctx.strokeStyle='#07121c';ctx.lineWidth=2
  ctx.fillStyle=ally?'#77edff':'#ff5454'
  if(ally){
   ctx.rotate(-a.yaw)
   ctx.beginPath();ctx.moveTo(8,0);ctx.lineTo(-5,-5);ctx.lineTo(-3,0);ctx.lineTo(-5,5);ctx.closePath()
  }else{
   ctx.beginPath();ctx.arc(0,0,5,0,Math.PI*2)
  }
  ctx.stroke();ctx.fill()
  if(age>=6){
   ctx.rotate(Math.PI/2-heading)
   ctx.fillStyle='#fff';ctx.font='bold 10px Arial';ctx.fillText('?',0,3.5)
  }
  ctx.restore()
 }
 ctx.restore();ctx.fillStyle='#d2ff9c';ctx.font='bold 16px Arial';ctx.fillText('▲',74,87)
}
// Hostages stand in the shadows' places that no player uses.
const civil={pitch:0,loadout:[],weapon:0,unarmed:true,throwDelay:0,reload:0,shots:0,progress:0}
function drawHostages(s,motion,mix,now,dt,time,delta){
 const held=heldPeople(s.round,workers.length,map.people?.list.length??0),near=camera.projectionMatrix.elements[5]*(handheld||quality.value==='low'?26:44)
 for(const [k,worker] of workers.entries()){
  const a=motion.to.hostages?.[k],{body,bones}=worker,slot=s.players.length+k,spare=slot<feet.length
  body.visible=!!a?.p
  if(spare)feet[slot].z=-5000
  if(!body.visible){worker.fellAt=null;continue}
  const size=near/Math.max(1,camera.position.distanceTo(body.position))
  worker.show(held[k],size>.16?0:size>.055?1:2)
  const before=motion.from.hostages?.[k],old=!before?.p||a.placedAt>motion.from.frame?a:before
  if(a.hp)worker.fellAt=null
  else worker.fellAt??=now
  worker.frame=motion.from.frame+(motion.to.frame-motion.from.frame)*mix
  if(!a.hp)fallen(worker,{...civil,...a},now,sim,old.rag?old:undefined,mix)
  else{
   body.position.set(...[0,1,2].map(j=>T.MathUtils.lerp(old.p[j],a.p[j],mix)))
   body.rotation.z=shortest(old.yaw,a.yaw,mix)
   worker.clock=idlePhase(worker.frame)
   poseCivilian(worker,{...civil,...a},{...civil,...old},mix,now,dt,sim)
  }
  if(spare){bones[a.hp?3:0].getWorldPosition(feet[slot]);bones[a.hp?7:12].getWorldPosition(contact[slot]);if(a.hp){feet[slot].z-=4;contact[slot].z-=4;heads[slot].set(body.position.x,body.position.y,body.position.z+70,1);muzzles[slot].copy(heads[slot]).setZ(body.position.z+50)}}
  const sky=sunshine(worker,bones[12].getWorldPosition(lightPoint),time,delta)
  for(const part of body.children)if(part.isSkinnedMesh)part.material.color.setRGB(.63+.37*sky,.67+.33*sky,.73+.27*sky)
 }
}
const casting=[]
// Whether frames come quickly enough to draw moving shadows live. A device has to show it first, from 0 to 60.
let brisk=0,quickFrames=false
let last=performance.now(),viewer=-1,lastVz=0,compression=0,landingAt=0
// Only the local benchmark opts in. Avoid per-frame diagnostics in play.
const recordFrame=window.dustProfile
if(recordFrame)renderer.info.autoReset=false
const followPosition=new Float32Array(8)
const shortest=(from,to,t)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*t
function frame(now){
 pad.poll(now)
 if(document.hidden)return requestAnimationFrame(frame)
 loadout.tick(now)
 const started=recordFrame?performance.now():0
 if(recordFrame)renderer.info.reset()
 if(!state){
  if(now-lobbyFrame<100)return requestAnimationFrame(frame)
  lobbyFrame=now
 }
 // Keep HUD text at CSS resolution while reducing fill cost on large displays.
 if(!state||now-last>500){
  measureAt=now;frames=slow=steady=0
 }else if(quality.value==='auto'){
  frames++
  if(now-last>(handheld?35:21))slow++
  if(now-measureAt>=1800){
   const fps=frames*1000/(now-measureAt)
   const stressed=fps<(handheld?35:54)||slow>frames*.06
   const headroom=fps>(handheld?57:102)&&slow<=frames*.01
   steady=headroom?steady+1:0
   const cap=innerWidth*innerHeight*Math.min(devicePixelRatio,handheld?1.5:1)**2
   let next=tier
   if(stressed&&(handheld||tier>1||fps<45)&&tier>0&&cap>budgets[tier-1])next--
   else if(steady>=3&&tier<budgets.length-1&&cap>budgets[tier]*1.08)next++
   if(next!==tier){tier=next;resize()}
   measureAt=now;frames=slow=0
  }
 }
 brisk=Math.min(60,Math.max(0,brisk+(now-last<28?1:now-last>40?-4:0)))
 if(brisk>45)quickFrames=true;else if(!brisk)quickFrames=false
 const dt=Math.min(.05,(now-last)/1000);last=now
 if(ui.active())menuShortcuts()
 ui.update()
 if(!state){
  // The lobby camera and environment are static. Keep the UI live without
  // rendering the entire map every tenth of a second.
  if(!lobbyDirty)return requestAnimationFrame(frame)
  lobbyDirty=false
  look(...mapInfo.view)
 }
 else{
  const s=state,me=s.players[id],watch=me.hp?me:s.players[following]||me
  // `then` and `step` follow the match, which a mod may slow down. The rest is the player's own time.
  const then=worldNow(now),step=dt*timeScale(),motion=remote.read(then,timeScale())
  seenFrame=Math.round(motion.from.frame+(motion.to.frame-motion.from.frame)*motion.mix)
  const mix=motion.mix
  updateDebris(motion.to,motion.from,mix)
  let p=predicted,viewYaw,viewPitch
  if(watch!==me){
   const after=motion.to.players[watch.id],before=after.placedAt>motion.from.frame?after:motion.from.players[watch.id]
   p=followPosition
   for(let k=0;k<8;k++)p[k]=k===6?after.p[k]:T.MathUtils.lerp(before.p[k],after.p[k],mix)
   viewYaw=shortest(before.yaw,after.yaw,mix)
   viewPitch=T.MathUtils.lerp(before.pitch,after.pitch,mix)
  }
  yaw+=(key('ArrowLeft')-key('ArrowRight'))*dt*2.1
  pitch=clamp(pitch+(key('ArrowUp')-key('ArrowDown'))*dt*1.45,-1.54,1.54)
  // Run fixed prediction steps on the same clock as the display. Limit catch-up
  // after a pause and retain the fractional tick even when all inputs are acked.
  debt+=step
  while(debt>=tick){sendInput();debt-=tick}
  const active=me.hp&&!offline&&s.frame>s.freeze&&pending.length<foresight
  if(!active)localMotion.reset()
  const pos=active?localMotion.sample(then,p,debt):p
  const eyeZ=eyeHeight.sample(sim,p,pos,step,viewer!==watch.id)
  if(viewer!==watch.id)compression=0
  else if(p[6]&&lastVz< -160){
   compression=clamp((-lastVz-160)*.009,0,4.5)
   landingAt=then
  }
  lastVz=p[5]
  const elapsed=(then-landingAt)/65
  const dip=elapsed<8?compression*elapsed*Math.exp(1-elapsed):0
  viewer=watch.id
  const age=clamp((then-arrived)*.06,0,6)
  // Bullets climb further than the view does.
  const aim=settle(me.go?{go:me.go,push:me.push,source:me.source,flick:me.flick,mix:me.mix}:calm(),age),[rise,sway]=seen(aim)
  kick=aim.recoil;drift=aim.drift
  look(pos[0],pos[1],eyeZ-dip,watch===me?yaw+sway:viewYaw,watch===me?clamp(pitch+rise,-1.54,1.54):viewPitch)
  audio.listen(camera.position,watch===me?yaw+sway:viewYaw,watch===me?pitch+rise:viewPitch,now)
  pulse.w=0
  const day=sunshine(eyeLighting,camera.position,now,dt)
  // The view scene uses camera coordinates. Rotate world sunlight into
  // that frame so highlights track the environment as the player turns.
  camera.updateMatrixWorld()
  handSun.position.copy(sun.position).transformDirection(camera.matrixWorldInverse)
  handFill.intensity=1.97+.42*day;handSun.intensity=.58+day*1.52
  handBounce.intensity=.98-.50*day
  for(const h of heads)h.w=0
  for(const a of motion.to.players){
   const {body,guns,bones}=avatars[a.id]
   if(!s.players[a.id].hp){
    const actor=avatars[a.id]
    feet[a.id].z=-5000
    body.visible=actor.fellAt!=null&&a.id!==watch.id
    if(body.visible){
     fallen(actor,a.rag?a:s.players[a.id],then,sim,motion.from.players[a.id],mix)
     bones[0].getWorldPosition(feet[a.id])
     bones[12].getWorldPosition(contact[a.id])
    }
    continue
   }
   if(a.hp){feet[a.id].fromArray(a.id===watch.id?pos:a.p);contact[a.id].copy(feet[a.id])}
   else feet[a.id].z=-5000
   body.visible=a.hp>0&&s.players[a.id].hp>0&&a.id!==watch.id&&!a.hidden
   if(a.hp&&!a.hidden){
    const f=feet[a.id],height=a.p[7]-6
    heads[a.id].set(f.x,f.y,f.z+height,1)
    muzzles[a.id].set(f.x+24*Math.cos(a.yaw),f.y+24*Math.sin(a.yaw),f.z+height-10)
   }
   if(!body.visible)continue
   // Do not slide a teleported player across the map.
   const old=a.placedAt>motion.from.frame?a:motion.from.players[a.id],avatar=avatars[a.id]
   body.position.set(T.MathUtils.lerp(old.p[0],a.p[0],mix),T.MathUtils.lerp(old.p[1],a.p[1],mix),T.MathUtils.lerp(old.p[2],a.p[2],mix))
   avatar.model=a.model
   avatar.marker.visible=a.team===team&&!s.freeForAll
   body.rotation.z=shortest(old.yaw,a.yaw,mix)
   avatar.frame=motion.from.frame+(motion.to.frame-motion.from.frame)*mix
   avatar.clock=idlePhase(avatar.frame)
   poseActor(avatar,a,old,mix,worldCode(a),worldGuns,then,step,sim)
   bones[14].getWorldPosition(lightPoint)
   heads[a.id].set(lightPoint.x,lightPoint.y,lightPoint.z+3,1)
   bones[31].getWorldPosition(muzzles[a.id])
   bones[3].getWorldPosition(feet[a.id]).z-=4
   bones[7].getWorldPosition(contact[a.id]).z-=4
   combat.world(avatar,then)
   const sky=sunshine(avatar,avatar.bones[12].getWorldPosition(lightPoint),now,dt)
   for(const part of body.children)if(part.isSkinnedMesh)part.material.color.setRGB(.63+.37*sky,.67+.33*sky,.73+.27*sky)
   if(avatar.flash.visible){
    avatar.flash.getWorldPosition(lightPoint)
    if(lightPoint.distanceToSquared(camera.position)<450000&&lightVisible(lightPoint.x,lightPoint.y,lightPoint.z))pulse.set(lightPoint.x,lightPoint.y,lightPoint.z,avatar.flash.material.opacity)
   }
  }
  drawHostages(s,motion,mix,then,step,now,dt)
  const pistol=watch.weapon,code=watch.loadout[pistol],spec=gunOf(watch,code)
  const held=watch.throwDelay>24?watch.thrownKind:watch.selected?watch.selected:watch.c4||watch.progress&&!watch.team?'c4':watch.knife||!code?'knife':code
  lookThrough(watch,watch===me)
  facing=watch===me?[yaw,pitch]:[viewYaw,viewPitch]
  const level=watch===me?Number(zoom):watch.zoom||0
  scopeFov=held!==code||watch.bolt||watch.reload||!level?0:scopes[code]?.[level-1]||0
  const fov=scopeFov?2*Math.atan(Math.tan(scopeFov*Math.PI/360)*.75)*180/Math.PI:viewFov
  scopeCode=scopeFov?code:''
  if(camera.fov!==fov){
   // Scopes take about .05 s to zoom.
   camera.fov=Math.abs(camera.fov-fov)<.2?fov:fov+(camera.fov-fov)*Math.exp(-dt/.017)
   camera.updateProjectionMatrix()
  }
  groundItems(motion.to,motion.from,mix)
  effects(motion.to,mix,motion.from)
  const fromCycle=motion.from.players[watch.id].cycle,toCycle=motion.to.players[watch.id].cycle
  const cycle=watch===me?me.cycle:(fromCycle+cycleDelta(fromCycle,toCycle)*mix+1)%1
  const tip=firstPerson.update(watch,held,spec,then,step,!!watch.hp&&!scopeFov,clamp((then-arrived)*.06,0,3),watch===me,p,s.frame,watch===me?yaw:viewYaw,watch===me?pitch:viewPitch,cycle,dt)
  rooms.render(s,motion.live,step)
  combat.render(watch,held,tip,muzzleLight,then,step,yaw,$('hitDirection'),camera,view,s,motion.live)
  if(tip&&muzzleLight.intensity>0&&pulse.w<1){
   camera.updateMatrixWorld()
   lightPoint.copy(tip).applyMatrix4(camera.matrixWorld).sub(camera.position)
   const fraction=sim.trace(camera.position.x,camera.position.y,camera.position.z,lightPoint.x,lightPoint.y,lightPoint.z,0)
   lightPoint.multiplyScalar(fraction*.92).add(camera.position)
   pulse.set(lightPoint.x,lightPoint.y,lightPoint.z,muzzleLight.intensity/78)
  }
  const pickup=me.pickup==='c4'?'C4':gunOf(me,s.drops?.find(d=>d.id===me.pickup)?.code)?.name
  if(ui.section()==='pause'){
   $('nightButton').hidden=!me.hp||!me.nv
   label($('nightButton'),night?'Disable night vision':'Enable night vision')
  }
  const task=s.hostages?hostageTask(s):s.bomb?(team?'Defuse':'Defend')+' C4':team?'':s.carrier===id?'C4  ·  You':s.looseBomb?'Recover C4':s.carrier!=null?'C4  ·  '+s.names[s.carrier]:''
  label($('task'),s.result?'':task)
  historyLines.hidden=chat.hidden&&now>=hideLogAt
  $('task').classList.toggle('urgent',!!s.looseBomb||!!s.bomb)
  const t=Math.ceil(s.time/60),alive=side=>s.players.filter(a=>a.team===side&&a.hp).length
  label($('score'),(s.result?'Next round   ':s.bomb?'C4   ':'◷  ')+Math.floor(t/60)+':'+String(t%60).padStart(2,'0'))
  label($('objective'),s.freeForAll?'':'T  '+s.score[0]+'    ·    '+alive(0)+' vs '+alive(1)+'    ·    '+s.score[1]+'  CT')
  label($('status'),'✚ '+watch.hp+'     ◈ '+watch.armor+(watch.helmet?'  H':''))
  const mode=watch.attach?(watch.suppressed[code]?'DETACHING':'ATTACHING'):watch.suppressed?.[code]?'SUPPRESSED':watch.modes?.[code]?'BURST':''
  if(touch.active&&!touch.editing){
   const b=touch.buttons
   for(const key of ['buy','use','swap','knife','jump','reload','duck','walk','radio'])b[key].hidden=!me.hp
   label(b.fire,armed?'Throw':me.hp?'Fire':'Next')
   b.fire.hidden=!me.hp&&following==null
   label(b.alt,armed?'Short':watch.knife?'Stab':watch.suppressed?.[code]!=null?(watch.suppressed[code]?'Loud':'Quiet'):(['famas','glock18'].includes(code)?'Mode':'Zoom'))
   label(b.use,pickup?'Pick up':me.prompt?.split(' ')[0]||'Use')
   b.bomb.hidden=s.carrier!==id
   label(b.bomb,c4?'Back':'C4')
   b.drop.hidden=!c4&&!!watch.knife||!me.hp
   label(b.drop,c4?'Drop C4':'Drop')
   b.cycle.hidden=b.toss.hidden=!me.hp||!me.grenades[grenade]
   label(b.cycle,grenade.toUpperCase())
   label(b.toss,either('Shift')?'Short':'Throw')
   b.alt.hidden=!me.hp||!!watch.c4||!armed&&!watch.knife&&!['m4a1','usp','famas','glock18','aug','sg552'].includes(code)&&spec?.group!=='Snipers'
  }
  label($('gear'),!me.hp?mode:(mode&&held===code?mode+'    ':'')+(me.kit?'KIT    ':'')+(me.grenades[grenade]?(pad.active?pad.hint('Digit4')+'  ':touch.active?'':hint('KeyH')+'  ')+grenade.toUpperCase()+' ×'+me.grenades[grenade]+'    ':'')+(me.buy?(pad.active?pad.hint('KeyB')+'  BUY ':touch.active?'BUY ':hint('KeyB')+'  BUY ')+me.buy+'s     ':'')+'$'+me.cash)
  $('objectivebar').hidden=!watch.progress
  $('objectivebar').value=watch.progress/(team?(watch.kit?300:600):180)
  renderer.domElement.style.filter=night&&watch.nv?'grayscale(1) contrast(.68) brightness(.96) sepia(1) hue-rotate(65deg) saturate(2)':'none'
  // Nothing to see until three seconds are left. Then it clears, slowly at first.
  $('flash').style.opacity=Math.min(1,watch.blind/180)**2
  label($('weaponGlyph'),icons[held]||'')
  label($('ammo'),armed?grenade.toUpperCase()+(priming?(priming.short?'   RELEASE · SHORT':'   RELEASE · THROW'):'   HOLD TO PRIME'):held!==code?held.toUpperCase():spec.name.toUpperCase()+'   '+(watch.reload?'RELOADING':watch.ammo+' / '+watch.reserve))
  const quality=net.quality?.()||'solo'
  if($('net').dataset.quality!==quality)$('net').dataset.quality=quality
  if(s.physics&&$('net').dataset.physics!==s.physics)$('net').dataset.physics=s.physics
  label($('net'),net.info()+(s.physics==='sweep'?'   ·   Reduced physics':'')+(mute?'   ·   Muted':''))
  $('shellHit').hidden=now>=shellUntil||watch!==me
  ui.draw(watch,watch===me&&now<hit,fov,!!scopeFov&&!ownCrosshair(code,shownLook)||held===code&&spec?.group==='Snipers',shownLook)
  $('damage').style.opacity=clamp((hurt-now)/280,0,1)
  $('board').hidden=!key('Tab')
  if(key('Tab'))scoreboard($('board'),s,id)
  if(!offline)label($('message'),named(s.result,s.names)||(now<noticeUntil&&(!pickup||notice!=='Dropped')?notice:'')||(!me.hp?(watch===me?'Eliminated':'Watching '+s.names[watch.id]+(pad.active?'  ·  '+pad.hint('KeyQ')+' next':touch.active?'':'  ·  '+hint('KeyQ')+' next')):!pad.active&&!touch.active&&!document.pointerLockElement&&!unlocked?'Click to aim   ·   '+hint('KeyL')+' to leave':s.frame<s.freeze?'Ready in '+Math.ceil((s.freeze-s.frame)/60):pickup?(pad.active?pad.hint('KeyE')+'  ·  Pick up ':touch.active?'Pick up ':hint('KeyE')+'  ·  Pick up ')+pickup:me.prompt==='LEAD HOSTAGE'?(pad.active?pad.hint('KeyE')+'  ·  ':touch.active?'':hint('KeyE')+'  ·  ')+'Lead the hostage':me.prompt?(pad.active?'Hold '+pad.hint('KeyE')+'  ·  ':touch.active?'Hold  ·  ':'Hold '+hint('KeyE')+'  ·  ')+me.prompt+'  '+Math.floor(me.progress/(team?(me.kit?3:6):1.8))+'%':''))
  if(s.hud||drawMod)(drawMod??=hudLayer($('hud'),at=>{
   const p=new T.Vector3(...at).project(camera)
   return p.z<1&&Math.abs(p.x)<=1&&Math.abs(p.y)<=1?[50+50*p.x,50-50*p.y]:null
  }))(s.hud,team,id,s.names)
  if(now-lastRadar>=1000/30){radar(pos,watch===me?yaw:viewYaw);lastRadar=now}
 }
 sky.position.copy(camera.position);sky.userData.drift(now);beyond?.position.copy(camera.position).multiplyScalar(15/16);sky.userData.cube?.position.copy(camera.position)
 // A phone draws the world once, and so does the lowest quality.
 const surroundings=!handheld&&quality.value!=='low'&&(quality.value!=='auto'||tier>0)
 if(!state)scopeCode=''
 if(sunlight){
  casting.length=0
  const live=state&&surroundings&&(quality.value!=='auto'||quickFrames)
  if(live){for(const a of [...avatars,...workers])if(a.body.visible)casting.push(a.body);casting.push(...items.values())}
  sunlight.draw(scene,camera,casting,live,quickFrames,now)
 }
 cullScenery(scope.begin(scopeCode,camera,surroundings,now,...facing))
 scope.behind(scene,surroundings)
 scope.through(scene,camera,view,state?firstPerson.glass:undefined,surroundings)
 renderer.clear();renderer.render(scene,camera)
 if(state){
  // Frame arms independently of the world projection and scope.
  const handFov=2*Math.atan(Math.tan(59*Math.PI/360)/1.18)*180/Math.PI
  if(view.aspect!==camera.aspect||view.fov!==handFov){
   view.aspect=camera.aspect;view.fov=handFov;view.updateProjectionMatrix()
  }
  renderer.clearDepth();renderer.render(hands,view)
  scope.front()
 }
 if(recordFrame&&state){
  const {calls,triangles}=renderer.info.render
  recordFrame({now,calls,triangles,textures:renderer.info.memory.textures,cpu:performance.now()-started,width:surface.width,height:surface.height})
 }
 requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
