// Bullets that go through walls. A separate copy of the collision data keeps sight,
// movement, grenades and blasts stopped by every wall.
import {weaponProfile,classicDamage} from './public/catalog.js'
import {bullets} from './public/handling.js'
import {blend,share} from './public/mix.js'
import {readFileSync} from 'node:fs'
import {mapName} from './public/maps.js'
import {materialOf,weaken,weakenClassic} from './materials.mjs'
const read=name=>readFileSync(new URL(name,import.meta.url))
const wood=JSON.parse(read('wood.json'))
export function cover(collision,bind){
 // Dust2's wood is listed beside it. Other maps say in the collision data what each solid is made of.
 const refs=mapName==='dust2'?wood.refs:[]
 if(mapName==='dust2'&&wood.collision!==collision)throw Error('Rebuild wood.json with wood.py for this collision tree')
 const bytes=read('public/'+collision)
 return barrier(new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4),new Set(refs),bind)
}
// For any collision tree. Solids without a material of their own count as concrete.
export function barrier(tree,wooden=new Set(),bind){
 const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(read('public/motion.wasm')))
 const data=new Float32Array(w.memory.buffer,w.buffer(),tree.length)
 data.set(tree)
 w.init(data.length)
 for(const k of wooden)if(data[k+1]!==0)throw Error('Unexpected clip brush')
 // Marks the movable props, which stop bullets.
 bind?.(data)
 // This instance sees only what stops every bullet. The rest is handled below.
 const material=new Map()
 for(let i=data[0];i<data.length;i+=8){
  const k=data[i+7]
  if(k<=0||data[k+1]>0||data[k+1]===-1)continue
  material.set(k,wooden.has(k)?'wood':materialOf(data[k+1]))
  data[k+1]=65536
 }
 // Every solid on the way, through the same tree the engine uses.
 function solids(origin,dir,length){
  const found=[],to=origin.map((x,j)=>x+dir[j]*length)
  const lo=origin.map((x,j)=>Math.min(x,to[j])),hi=origin.map((x,j)=>Math.max(x,to[j]))
  for(let i=data[0];i<data.length;){
   if(lo[0]>data[i+3]||lo[1]>data[i+4]||lo[2]>data[i+5]||hi[0]<data[i]||hi[1]<data[i+1]||hi[2]<data[i+2]){i=data[i+6];continue}
   const k=data[i+7]
   if(material.has(k))found.push(k)
   i+=8
  }
  return found
 }
 // Where the line enters and leaves each of them, nearest first.
 function crossings(origin,dir,length){
  const spans=[]
  for(const k of solids(origin,dir,length)){
   let enter=0,exit=Infinity,front,back
   for(let i=k+2,end=i+data[k]*4;i<end;i+=4){
    const x=data[i],y=data[i+1],z=data[i+2]
    const gap=data[i+3]-x*origin[0]-y*origin[1]-z*origin[2]
    const speed=x*dir[0]+y*dir[1]+z*dir[2]
    if(Math.abs(speed)<1e-7){if(gap<=0){exit=-1;break}}
    else if(speed<0){if(gap/speed>enter){enter=gap/speed;front=i}}
    else if(gap/speed<exit){exit=gap/speed;back=i}
    if(enter>=exit)break
   }
   if(enter<exit&&enter<length&&front&&back)spans.push({enter,exit,front,back,into:material.get(k),out:material.get(k)})
  }
  return spans.sort((a,b)=>a.enter-b.enter)
 }
 // These solids never move, so a bullet that takes its time looks for them once and keeps them in `flight`.
 return function penetrate(origin,dir,length,gun,shooter,flight){
  const stop=w.trace(...origin,...dir.map(v=>v*length),0)*length
  const spans=flight?(flight.spans??=crossings(origin,dir,gun.range)).filter(o=>o.enter<stop):crossings(origin,dir,stop)
  const profile=weaponProfile(shooter,gun)
  const {penetration,falloff,damage}=profile
  const limit=gun.range??profile.range
  const holes=[]
  const classic=bullets[gun.id],bullet={scale:1,power:classic.power*(gun.custom?.penetration??1),walls:classic.walls},much=share(shooter,'walls')
  let go=1,inside=0
  const result=more=>({holes,scales:[bullet.scale,go],inside,...more})
  // Adjacent solids can describe the same obstacle. Charge the way in
  // once and measure the entire path, including oblique shots.
  for(let i=0;i<spans.length;i++){
   let {enter,exit,front,back,into,out}=spans[i]
   while(i+1<spans.length&&spans[i+1].enter<=exit+.001){
    const next=spans[++i]
    if(next.exit>exit){exit=next.exit;back=next.back;out=next.out}
   }
   if(enter>=limit)break
   const depth=exit-enter,air=enter-inside
   // Damage fades with the whole distance flown before each surface hit.
   // Source takes the loss with distance once more at every wall, so far off walls cost extra.
   const [sharp,keeps]=classicDamage(shooter,gun),far=keeps**(enter/500)
   bullet.scale*=far
   weakenClassic(bullet,enter,classic,depth,into,out)
   go=air>3000||holes.length>=8||penetration<=0?0:weaken(go*damage*falloff**(air/500),penetration,depth,into,out)/damage
   if(exit>=Math.min(limit,stop)||blend(bullet.scale*sharp,go*damage,much)<1)
    return result({stop:enter,normal:Array.from(data.subarray(front,front+3))})
   holes.push([enter,...data.subarray(front,front+3)],[exit,...data.subarray(back,back+3)])
   inside+=depth
  }
  if(limit<stop)return result({stop:limit,expired:true})
  return result({stop,normal:[w.hitNormal(0),w.hitNormal(1),w.hitNormal(2)]})
 }
}
