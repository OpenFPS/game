import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {advance,movementRules} from '../runtime/public/movement.js'
const {world,ladder,cases}=JSON.parse(readFileSync('test/reference/movement/ladders.json'))
const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('runtime/public/motion.wasm')))
// Floor, wall and a ladder on it, each a list of planes [x,y,z,d].
const values=[0],refs=[],bounds=[]
for(const [i,planes] of world.entries()){
 refs.push(values.length);values.push(planes.length,i===ladder?131072:0,...planes.flat())
 const side=(k,s)=>planes.find(p=>p[k]===s)[3]*s;bounds.push([0,1,2].map(k=>side(k,-1)).concat([0,1,2].map(k=>side(k,1))))
}
const root=values[0]=values.length;values.push(-1e5,-1e5,-1e5,1e5,1e5,1e5,0,0)
for(const [i,b] of bounds.entries())values.push(...b,values.length+8,refs[i])
values[root+6]=values.length
new Float32Array(w.memory.buffer,w.buffer(),values.length).set(values);w.init(values.length)
const p=new Float32Array(w.memory.buffer,w.actor(),16),deg=Math.PI/180
function play({start,ticks,keys},rules){
 p.fill(0);p.set([...start,72]);let k=0;const out=[]
 for(let t=0;t<ticks;t++){
  while(k+1<keys.length&&keys[k+1][0]<=t)k++
  const [,f,r,yaw,pitch,jump,duck,walk]=keys[k]
  advance(w,{f,r,yaw:yaw*deg,pitch:-pitch*deg,jump,duck,walk},{loadout:['knife'],weapon:0},undefined,undefined,rules)
  out.push([...p])
 }
 return out
}
test('ladders are climbed the way they are in Source',()=>{
 for(const [name,c] of Object.entries(cases)){
  const ours=play(c)
  for(const [t,...at] of c.path)
   assert(Math.hypot(...[0,1,2].map(j=>ours[t][j]-at[j]))<.1,name+' at tick '+t+': '+ours[t].slice(0,3)+' for '+at.slice(0,3))
 }
})
test('bullets and sight pass a ladder',()=>{
 assert.equal(w.trace(20,0,110,100,0,0,0),1)
 assert(w.trace(20,0,60,100,0,0,72)<1)
})
test('climbing also works by the rules of CS:GO, slower',()=>{
 const c=cases.up0,at=play(c,movementRules({},'csgo'))[45]
 assert(at[2]>40&&at[2]<cases.up0.path.find(q=>q[0]===47)[3],String(at[2]))
})
