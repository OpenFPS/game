import test from 'node:test'
import assert from 'node:assert'
import {readFileSync} from 'node:fs'
import {Match} from '../runtime/match.mjs'
import {shop,shotSpread,silencerTime} from '../runtime/public/catalog.js'
import {advance,movementRules} from '../runtime/public/movement.js'
import {snapshot} from '../runtime/snapshot.mjs'

test('swapping weapons does not skip the AWP bolt',()=>{
 const m=new Match(1,0,null),a=m.players[0]
 Object.assign(a,{loadout:['awp','glock18'],weapon:0,ammo:10,reserve:30,spare:[20,60],delay:0})
 const shots=[]
 let weapon=0
 for(let k=0;k<300&&shots.length<2;k++){
  for(const p of m.players)p.hp=100
  const before=a.shots
  m.step([{f:0,r:0,yaw:0,pitch:.3,weapon,fire:!weapon&&k%2===0},{f:0,r:0,yaw:0,pitch:0,weapon:1}])
  if(a.shots>before)shots.push(k)
  weapon=a.shots>before?1:0
 }
 assert.ok(shots[1]-shots[0]>=60,'fired again after '+(shots[1]-shots[0])+' ticks')
})
test('a rifle hit slows the victim, who then recovers',()=>{
 const m=new Match(1,0,null),[a,b]=m.players,idle={f:0,r:0,yaw:0,pitch:0,weapon:1}
 for(let k=0;k<30;k++)m.step([idle,idle])
 Object.assign(a,{loadout:['ak47','glock18'],weapon:0,ammo:30,delay:0,yaw:0,pitch:0})
 b.p=a.p.slice();b.p[0]+=120;b.armor=0
 m.step([{...idle,weapon:0,fire:true},idle])
 assert.ok(b.hp<100,'hit')
 assert.ok(b.tag<.65,'slowed to '+b.tag)
 assert.ok(b.recoil>0,'aim jolted')
 assert.equal(JSON.parse(snapshot(m,['A','B'],[true,true],[0,0])).players[1].tag,Math.round(b.tag*1e4)/1e4)
 for(let k=0;k<100;k++)m.step([idle,idle])
 assert.equal(b.tag,1);assert.equal(b.recoil,0)
})

// A world made of convex brushes, each a list of planes [nx,ny,nz,distance].
function world(...brushes){
 const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../runtime/public/motion.wasm',import.meta.url))))
 const data=new Float32Array(w.memory.buffer,w.buffer(),4096),refs=[]
 let end=1
 for(const brush of brushes){
  refs.push(end);data.set([brush.length,0,...brush.flat()],end);end+=2+4*brush.length
 }
 data[0]=end
 for(const ref of refs){data.set([-1e6,-1e6,-1e6,1e6,1e6,1e6,end+8,ref],end);end+=8}
 w.init(end)
 return {w,p:new Float32Array(w.memory.buffer,w.actor(),16)}
}
const floor=[[0,0,1,0],[0,0,-1,64],[1,0,0,1e5],[-1,0,0,1e5],[0,1,0,1e5],[0,-1,0,1e5]]
function hop(rules,jump){
 const {w,p}=world(floor);p.fill(0)
 p.set([0,0,.1,250,0,0,1,72,0,0])
 let side=1,grounded=1,hops=0
 for(let k=0;k<480;k++){
  if(grounded&&!p[6]){hops++;side=-side}
  grounded=p[6]
  advance(w,{f:p[6]?1:0,r:p[6]?0:side,yaw:Math.atan2(p[4],p[3]),jump:jump(p[6])},undefined,undefined,undefined,rules)
 }
 return {hops,speed:Math.hypot(p[3],p[4])}
}
test('strafe jumping gains speed up to a cap a mode can lift, and holding jump hops only once',()=>{
 const capped=hop(undefined,grounded=>!!grounded),timed=hop(movementRules({hopCap:0}),grounded=>!!grounded)
 assert.ok(capped.hops>10&&capped.speed>250&&capped.speed<300,JSON.stringify(capped))
 assert.ok(timed.hops>10&&timed.speed>550,JSON.stringify(timed))
 assert.equal(hop(undefined,()=>true).hops,1)
 assert.ok(hop(movementRules({autoHop:true}),()=>true).hops>10)
})
test('players surf steep banks without sticking or losing speed',()=>{
 const slope=55*Math.PI/180,{w,p}=world([[0,-Math.sin(slope),Math.cos(slope),0],[0,1,0,2000],[0,0,-1,3000],[1,0,0,1e5],[-1,0,0,1e5]])
 p.set([0,-300,-300*Math.tan(slope)+60,400,0,0,0,72,0,0])
 for(let k=0;k<180;k++){advance(w,{f:0,r:-1,yaw:0});assert.equal(p[6],0)}
 assert.ok(Math.hypot(p[3],p[4],p[5])>395&&p[2]>-450)
})
test('a mode can change movement for everyone, and bad settings fail at setup',()=>{
 const mode=movement=>new Match(1,0,null,null,()=>({version:1,movement}))
 const height=m=>{
  const idle={f:0,r:0,yaw:0,pitch:0,weapon:1}
  for(let k=0;k<30;k++)m.step([idle,idle])
  const z=m.players[0].p[2];let top=z
  for(let k=0;k<120;k++){m.step([{...idle,jump:k===0},idle]);top=Math.max(top,m.players[0].p[2])}
  return top-z
 }
 const m=mode({gravity:400,stamina:0})
 assert.equal(JSON.parse(snapshot(m,['A','B'],[true,true],[0,0])).movement.gravity,400)
 const stock=height(new Match(1,0,null))
 assert.ok(height(mode({jumpHeight:114}))>stock*1.8)
 assert.ok(Math.abs(height(new Match(1,0,null))-stock)<.01,'rules leak between matches')
 assert.throws(()=>mode({gravity:-1}),/gravity/)
 assert.throws(()=>mode({gravty:1}),/Unknown/)
})
test('a quick scope is inaccurate until it settles',()=>{
 const m=new Match(1,0,null),a=m.players[0],hold=zoom=>[{f:0,r:0,yaw:0,pitch:0,weapon:0,zoom},{f:0,r:0,yaw:0,pitch:0,weapon:1}]
 Object.assign(a,{loadout:['awp','glock18'],weapon:0,ammo:10,delay:0,rest:90})
 for(let k=0;k<20;k++)m.step(hold(false))
 a.rest=200;m.step(hold(true))
 const quick=shotSpread(a,shop.awp,true)
 for(let k=0;k<60;k++)m.step(hold(true))
 const settled=shotSpread(a,shop.awp,true)
 assert.ok(quick>.06&&settled<.004,`${quick} then ${settled}`)
})
test('every alternate mode changes how the gun behaves',()=>{
 const m=new Match(1,0,null),a=m.players[0],still={f:0,r:0,yaw:0,pitch:.2}
 const use=(code,ticks,fire)=>{
  const start=a.shots,times=[]
  for(let k=0;k<ticks;k++){for(const p of m.players)p.hp=100
   const n=a.shots;m.step([{...still,weapon:shop[code].slot,fire:fire(k)},{...still,weapon:1}]);if(a.shots>n)times.push(k)}
  return {count:a.shots-start,times}
 }
 const arm=code=>{Object.assign(a,{loadout:[shop[code].slot?null:code,shop[code].slot?code:'glock18'],weapon:shop[code].slot,ammo:shop[code].cap,delay:0,reload:0,rest:90,trigger:null,suppressed:{},modes:{}})}
 for(const code of ['glock18','famas']){
  arm(code);m.secondary(0);assert.equal(a.modes[code],true)
  const burst=use(code,40,k=>k>14)
  assert.equal(burst.count,3,code+' fires three');assert.ok(burst.times[2]-burst.times[0]<=10)
 }
 for(const code of ['usp','m4a1']){
  arm(code);const loud=shotSpread(a,shop[code]);m.secondary(0)
  use(code,silencerTime(code,a)-2,()=>true);assert.ok(!a.suppressed[code],'still attaching')
  use(code,4,()=>false);assert.equal(a.suppressed[code],true)
  assert.ok(shotSpread(a,shop[code])<loud+.001)
 }
 for(const code of ['aug','sg552']){arm(code);a.bloom=0;assert.ok(shotSpread(a,shop[code],true)<shotSpread(a,shop[code],false))}
})
