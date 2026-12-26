import test from 'node:test'
import assert from 'node:assert'
import {readFileSync} from 'node:fs'
import {box,ramp,made,buildCollision} from '../runtime/collision.mjs'
import {barrier} from '../runtime/cover.mjs'
import {createPhysics} from '../runtime/vphysics.mjs'
import {advance} from '../runtime/public/movement.js'

// A walled yard with a walkable ramp up to a platform, a pillar, and props.
const barrel='models/props/de_dust/dust_rusty_barrel.mdl'
const props=[[barrel,200,0,0,0,0,0,6],[barrel,232,0,0,0,30,0,6],[barrel,-200,-200,0,0,0,0,6]]
const solids=[box([-600,-600,-32],[600,600,0]),box([-632,-600,0],[-600,600,256]),box([600,-600,0],[632,600,256]),
 box([-600,-632,0],[600,-600,256]),box([-600,600,0],[600,632,256]),
 ramp([-100,200,0],[100,264,64],'x'),box([100,200,0],[300,264,64]),box([-20,-300,0],[20,-260,128])]
function yard(){
 const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../runtime/public/motion.wasm',import.meta.url))))
 const data=buildCollision({solids,props})
 new Float32Array(w.memory.buffer,w.buffer(),data.length).set(data);w.init(data.length)
 return {w,p:new Float32Array(w.memory.buffer,w.actor(),10)}
}
test('players stand, climb, and are stopped on a map made from shapes',()=>{
 const {w,p}=yard(),walk=(x,y,yaw,ticks,pose=72)=>{
  p.set([x,y,1,0,0,0,1,pose,0,0]);for(let k=0;k<ticks;k++)advance(w,{f:1,r:0,yaw});return [...p]
 }
 const wall=walk(400,300,0,120);assert.ok(Math.abs(wall[0]-584)<.5,'wall stops the hull at '+wall[0])
 const up=walk(-300,232,0,110);assert.ok(up[0]>60&&up[2]>40,'ramp climbed: '+up.slice(0,3))
 const post=walk(-200,-280,0,120);assert.ok(Math.abs(post[0]+36)<.5,'pillar stops at '+post[0])
 const prop=walk(0,0,0,60);assert.ok(prop[0]>165&&prop[0]<172,'barrel stops at '+prop[0])
})
test('bullets hit shapes and props where they are',()=>{
 const {w}=yard(),at=(...ray)=>w.trace(...ray,0)
 assert.ok(Math.abs(at(0,-280,300,0,0,-400)*400-172)<.1,'top of the pillar')
 assert.ok(Math.abs(at(0,100,50,1000,0,0)*1000-600)<.1,'far wall')
 assert.equal(at(0,100,50,0,50,0),1)
})
test('barrels, weapons and grenades collide with a map made from shapes',()=>{
 const {w}=yard(),world=createPhysics({props,loose:[]},{motion:w})
 const m={debris:{},drops:[],thrown:[],players:[],frame:0,round:1,impacts:[]}
 world.tick(m)
 world.strike(0,[186,0,30],[1,0,0],4000)
 for(let k=0;k<420;k++){m.frame++;world.tick(m)}
 const moved=id=>{const o=m.debris[id];return o?Math.hypot(o[0]-props[id][1],o[1]-props[id][2]):0}
 assert.ok(moved(0)>5,'the struck barrel moves');assert.ok(moved(1)>5,'and shoves its neighbour')
 assert.equal(moved(2),0,'others stay put')
 for(const id of [0,1]){const [x,y,z]=m.debris[id];assert.ok(Math.abs(x)<600&&Math.abs(y)<600&&z>-2&&z<60,'inside the yard: '+[x,y,z])}
})
test('open or empty solids are refused',()=>{
 assert.throws(()=>buildCollision({solids:[[[0,0,1,0]]]}),/closed/)
 assert.throws(()=>buildCollision({solids:[]}),/at least one/)
})

test('bullets go through thin walls of a custom map, depending on what they are made of',()=>{
 const through=wall=>{
  const shoot=barrier(buildCollision({solids:[box([-999,-999,-16],[999,999,0]),wall]}))
  const path=shoot([0,0,50],[1,0,0],500,{id:'ak47',range:8192},{suppressed:{},modes:{}})
  return path.holes.length?(path.scales[0]+path.scales[1])/2:0
 }
 const thin=(x=8)=>box([100,-200,0],[100+x,200,200])
 const [wood,concrete,metal]=['wood','concrete','metal'].map(m=>through(made(m,thin())))
 assert.ok(wood>concrete&&concrete>metal&&metal>0,[wood,concrete,metal].join())
 assert.equal(through(thin()),concrete,'concrete is the default')
 assert.equal(through(thin(64)),0,'thick walls stop bullets')
 assert.equal(through(made('solid',thin())),0)
 assert.throws(()=>made('cheese',thin()),/Unknown material/)
})
