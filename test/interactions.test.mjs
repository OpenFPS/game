import {stock} from '../runtime/public/mix.js'
import test from 'node:test'
import assert from 'node:assert'
import {readFileSync} from 'node:fs'
import {box,ramp,buildCollision} from '../runtime/collision.mjs'
import {advance} from '../runtime/public/movement.js'
import {Match,map,penetrate} from '../runtime/match.mjs'
import {createPhysics} from '../runtime/vphysics.mjs'
import {shop} from '../runtime/public/catalog.js'
import {hitDamage} from '../runtime/ballistics.mjs'

const floor=box([-900,-900,-32],[900,900,0])
function world(...solids){
 const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../runtime/public/motion.wasm',import.meta.url))))
 const data=buildCollision({solids:[floor,...solids]})
 new Float32Array(w.memory.buffer,w.buffer(),data.length).set(data);w.init(data.length)
 const p=new Float32Array(w.memory.buffer,w.actor(),16)
 return {w,p,run(from,ticks,input,players){
  p.fill(0);p.set([...from,0,0,0,1,72]);const heights=[]
  for(let k=0;k<ticks;k++){advance(w,{f:1,r:0,yaw:0,...input(k,p)},undefined,players);heights.push(p[2])}
  return {at:[...p],top:Math.max(...heights)}
 }}
}
// The same boxes and slopes were tried in Counter-Strike: Source's own movement.
test('jumping onto boxes: 54 units needs no crouch, 62 needs one, 66 is out of reach',()=>{
 const onto=(height,crouch)=>world(box([60,-100,0],[400,100,height])).run([0,0,.1],100,(k,p)=>({jump:k===20,duck:crouch&&k>21&&k<70,f:p[0]>200?0:1})).at
 assert.ok(onto(54,false)[2]>53);assert.ok(onto(56,false)[2]<1);assert.ok(onto(62,true)[2]>61);assert.ok(onto(66,true)[2]<1)
})
test('steps up to 18 units are walked up, and slopes work up to 45 degrees',()=>{
 assert.ok(world(box([100,-100,0],[400,100,18])).run([0,0,.1],60,()=>({})).at[2]>17)
 assert.ok(world(box([100,-100,0],[400,100,19])).run([0,0,.1],60,()=>({})).at[2]<1)
 const climb=(degrees,jump)=>world(ramp([100,-200,0],[300,200,200*Math.tan(degrees*Math.PI/180)],'x')).run([0,0,.1],100,k=>({jump:jump&&k%40===30})).top
 assert.ok(climb(30)>100);assert.ok(climb(44)>100);assert.ok(climb(47)<30);assert.ok(climb(30,true)>110,'jumping up a slope');assert.ok(climb(60)<30,'too steep to walk')
})
test('players can stand on each other and jump off again',()=>{
 const {run}=world(),other={hp:100,p:[0,0,0,0,0,0,1,72]}
 const {at}=run([0,0,90],60,()=>({f:0}),[other])
 assert.ok(at[6]===1&&Math.abs(at[2]-62)<1,'standing at '+at[2])
 assert.ok(run([0,0,62.05],30,k=>({f:0,jump:k===2}),[other]).top>115)
})
// Source passes all of the thrower's speed on, CS:GO a quarter more.
test('grenades carry the speed of a running or jumping thrower',()=>{
 const thrown=velocity=>{const m=new Match(1,0,null),a=m.players[0];m.frame=1;Object.assign(a,{yaw:0,pitch:0,thrownKind:'he'});a.p.splice(3,3,...velocity);m.release(a);return m.thrown[0].v}
 const still=thrown([0,0,0]),run=thrown([250,0,0]),jump=thrown([0,0,300])
 const share=1+.25*stock.grenades
 assert.ok(Math.abs(run[0]-still[0]-250*share)<1);assert.ok(Math.abs(jump[2]-still[2]-300*share)<1)
})
test('a thrown gun lands on the floor and stops',()=>{
 const m=new Match(1,0,createPhysics(map)),[a]=m.players,idle={f:0,r:0,yaw:0,pitch:0,weapon:1}
 for(let k=0;k<30;k++)m.step([idle,idle])
 Object.assign(a,{loadout:['ak47','glock18'],weapon:0,delay:0})
 assert.equal(m.drop(0,'ak47'),'')
 for(let k=0;k<240;k++)m.step([idle,idle])
 const [item]=m.drops;assert.equal(item.code,'ak47')
 const before=item.p.slice();for(let k=0;k<30;k++)m.step([idle,idle])
 assert.ok(Math.hypot(...before.map((v,j)=>v-item.p[j]))<.5)
 assert.ok(Math.abs(item.p[2]-a.p[2])<40)
})
test('bullets pass through wood with less power, mark both sides, and stop at stone',()=>{
 let through=0,stopped=0
 for(const [name,x,y,z] of map.props.filter(p=>p[0].includes('du_crate_64x64')))for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
  const path=penetrate([x-90*dx,y-90*dy,z],[dx,dy,0],400,shop.awp,{suppressed:{},modes:{}})
  if(path.holes.length>1){through++;assert.ok(path.scales.every(x=>x<1&&x>=0));assert.equal(path.holes.length%2,0)}else stopped++
 }
 assert.ok(through>20,through+' passed, '+stopped+' stopped')
 const wall=penetrate([-832,-760,240],[0,0,-1],400,shop.awp,{suppressed:{},modes:{}})
 assert.equal(wall.holes.length,0,'the ground stops an AWP')
 const pistol=hitDamage(shop.glock18,'chest',500,{suppressed:{},modes:{}});assert.ok(pistol<shop.glock18.damage)
})
