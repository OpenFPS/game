// What moves, breaks and opens in Office. Its rules were measured in Counter-Strike: Source.
import test from 'node:test'
import assert from 'node:assert/strict'
process.env.GAME_MAP='office'
const {Match,map,path}=await import('../runtime/match.mjs')
const {createPhysics}=await import('../runtime/vphysics.mjs')
const {snapshot}=await import('../runtime/snapshot.mjs')
const {plans,found}=await import('../runtime/tactics.mjs')
const {clear}=await import('../runtime/sight.mjs')
const {belowCeiling}=await import('../runtime/public/local-motion.js'),{readFileSync}=await import('node:fs')
const solids=readFileSync(new URL('../runtime/public/'+map.collision,import.meta.url)),look=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../runtime/public/motion.wasm',import.meta.url)))).exports
new Uint8Array(look.memory.buffer,look.buffer(),solids.length).set(solids);look.init(solids.length/4)
const world=createPhysics(map),still={f:0,r:0}
// One player on each side, and only the first one does anything.
function start(at,yaw=0,pitch=0){
 world.reset()
 const m=new Match(1,0,world),[a,b]=m.players
 m.spreadSeed=5;a.p.splice(0,6,...at,0,0,0);b.p.splice(0,6,1784,734,-158,0,0,0)
 const run=(ticks,i={})=>{for(let t=0;t<ticks;t++){m.time=9999;m.players[1].hp=100;m.step([{yaw,pitch,...still,...i},{yaw:0,pitch:0,...still}])}return a.p}
 run(3)
 return {m,a,run}
}
const prop=name=>map.props.flatMap(([n],id)=>n.includes(name)?[id]:[])
const at=(m,id)=>(m.debris[id]??map.props[id].slice(1)).slice(0,3)
const south=-Math.PI/2

test('a window keeps players in until it is shot out, and bullets and eyes pass through',()=>{
 const {m,run}=start([1100,-960,-158],south)
 run(60,{f:1});assert(m.players[0].p[1]>-985,'the pane stops a player')
 assert(clear([1100,-900,-90],[1100,-1100,-90]),'it does not stop a look')
 run(2,{fire:1});assert.equal(m.broken,1<<13,'one shot takes out one pane')
 assert.equal(JSON.parse(snapshot(m,[],[true,true],[],0)).broken,1<<13)
 run(12);run(5,{f:1,jump:1});run(60,{f:1});assert(m.players[0].p[1]<-1010,'and the way is free: '+m.players[0].p)
 m.reset();assert.equal(m.broken,0)
})
test('a grenade goes through a window and slows down',()=>{
 const {m,run}=start([1100,-900,-158],south)
 m.thrown.push({kind:'he',owner:0,p:[1100,-960,-90],v:[0,-600,0],start:m.frame,fuse:90,id:1,spin:0})
 run(1);const before=m.thrown[0]?.v[1];run(9)
 assert.equal(m.broken,1<<13);assert(m.thrown[0].p[1]<-1004&&m.thrown[0].v[1]>before*.5,JSON.stringify(m.thrown[0]))
})
test('an explosion takes the windows out of a room',()=>{
 const {m}=start([1000,-700,-158]);m.players[0].grenades.he=1
 m.thrown.push({kind:'he',owner:0,p:[1008,-900,-120],v:[0,0,0],start:m.frame-200,fuse:1,life:1,id:1})
 m.mode=null;for(let k=0;k<200&&!m.broken;k++)m.step([still,still].map(i=>({yaw:0,pitch:0,...i})))
 assert.equal(m.broken,3<<12)
})
test('the garage gate rises for the first player who comes near and stays up',()=>{
 const {m,run}=start([300,-1872,-330])
 assert.equal(m.gate,undefined);assert(!clear([500,-1872,-260],[700,-1872,-260]),'shut, nobody sees through')
 run(60,{f:1});assert(m.gate>0,'it opens');const from=m.gate
 run(60);m.players[1].hp=100
 run(80,{f:1});run(60,{f:1});assert(m.players[0].p[0]>640,'the player walks through: '+m.players[0].p[0])
 assert.equal(m.gate,from);m.reset();assert.equal(m.gate,undefined)
})
test('both ladders can be climbed to the top',()=>{
 for(const [x,y,yaw,top] of [[-1010,240,0,-176],[-760,930,-Math.PI/2,-176]]){
  const {m,run}=start([x,y,-300],yaw,.6);run(260,{f:1})
  assert(m.players[0].p[2]>top-12,'climbed to '+m.players[0].p.slice(0,3))
 }
})
test('furniture blocks a player and gives way to a push',()=>{
 // In the open part of a room, where nothing else is in the way.
 const floor=[960,-600,-159]
 for(const name of ['file_cabinet3','chair_office','trash_can','cardboard_box01']){
  const {m,run}=start([floor[0],floor[1]+90,-158],south),id=prop(name)[0]
  world.handle(m,'move',id,{at:[floor[0],floor[1],floor[2]+map.movers.find(q=>q[0]===id)[3][2]+3],velocity:[0,0,-10]});run(60)
  const from=at(m,id);let slow=1e9
  run(20,{f:1});for(let k=0;k<50;k++){run(1,{f:1});slow=Math.min(slow,Math.hypot(m.players[0].p[3],m.players[0].p[4]))}
  const far=from[1]-at(m,id)[1]
  assert(slow<200,name+' slows the player to '+slow);assert(far>10&&far<260,name+' moved '+far)
  assert(at(m,id)[2]>-168&&at(m,id)[2]<-140,name+' stays on the floor')
 }
})
test('whatever looks like a box can be stood on',()=>{
 // How high its top is, as the pictures show it, so that nobody floats above one or sinks into it.
 const floor=[960,-600,-159.5]
 for(const [name,top] of [['trash_can',22],['cardboard_box01',19],['file_box',13],['computer_monitor',25],['file_cabinet1',63],['barrel',45],['table_coffee',24],['microwave',16.5],['paperbox_pile_01',62.7]]){
  const id=prop(name)[0],row=map.movers.find(q=>q[0]===id),{m,run}=start([1000,-300,-158]),p=m.players[0].p
  assert(id!==undefined,name)
  if(row){world.handle(m,'move',id,{at:[floor[0],floor[1],floor[2]+row[3][2]+1],velocity:[0,0,0]});run(40)}
  const [x,y,z]=at(m,id),low=row?floor[2]:z
  p.splice(0,6,x,y,low+top+8,0,0,0);run(70)
  assert(p[6]&&Math.abs(p[2]-low-top)<4,name+' carries a player at '+(p[2]-low))
 }
})
test('the big dumpsters are shut, and the small ones carry a player too',()=>{
 for(const id of prop('trashdumpster')){
  // Some stand under a roof, and some have snow on them.
  const [name,x,y,z]=map.props[id],big=name.includes('02'),rests=(big?[84,66]:[36]).map(up=>{const {m,run}=start([1000,-600,-158]),p=m.players[0].p;p.splice(0,6,x,y,z+up,0,0,0);run(120);return p[6]?p[2]-z:NaN})
  assert(rests.some(h=>big?h>58&&h<83:Math.abs(h-24)<4),name+' '+rests)
 }
})
test('a thing of several boxes moves as one',()=>{
 const id=prop('chair_office')[0],rows=map.movers.filter(q=>q[0]===id);assert(rows.length>1)
 const {m,run}=start([1000,-600,-158]);world.handle(m,'move',id,{at:[960,-600,-150],velocity:[0,0,0]});run(60)
 const [x,y]=at(m,id);assert(Math.hypot(x-960,y+600)<30);assert.equal(Object.keys(m.debris).filter(k=>k==id).length,1)
})
test('pictures hang until they are shot, whoever brushes past',()=>{
 for(const id of prop('offpainting').slice(0,6)){
  const {m,run}=start([1000,-300,-158]),[x,y,z]=at(m,id)
  m.players[0].p.splice(0,3,x,y,z-40);for(let k=0;k<4;k++){m.players[0].p[3]=200;run(1)}
  assert.equal(m.debris[id],undefined,'nobody touched picture '+id)
 }
})
test('boxes, screens and plants break, cabinets do not',()=>{
 const kinds=new Map(map.fragile.map(([id,hp,kind])=>[id,kind]));let broke=0
 for(const id of [...prop('cardboard_box01'),...prop('computer_monitor'),...prop('plant01'),...prop('file_cabinet1').slice(0,6)]){
  const row=map.movers.find(q=>q[0]===id),[x,y,z]=at({debris:{}},id)
  for(const a of [0,1.57,3.14,4.71]){
   const mid=[x,y,z+row[3][2]],from=[mid[0]-70*Math.cos(a),mid[1]-70*Math.sin(a),mid[2]]
   if(!clear(from,mid))continue
   const {m,run}=start([from[0],from[1],from[2]-64],a);m.players[0].p.splice(0,3,from[0],from[1],from[2]-64)
   m.players[0].loadout[0]='ak47';m.players[0].weapon=0;m.players[0].ammo=30
   for(let k=0;k<3;k++){m.players[0].p.splice(0,6,from[0],from[1],from[2]-64,0,0,0);run(8,{fire:1,weapon:0})}
   const gone=at(m,id)[2]<-8000
   if(kinds.has(id))broke+=gone;else assert(!gone,'a cabinet is still there')
   break
  }
 }
 assert(broke>=6,broke+' broke')
})
test('the soda machines sell five cans each, one at a time',()=>{
 const [x,y,z]=map.soda[0],{m,run}=start([x+50,y,-158],Math.PI)
 const cans=()=>map.soda[0][6].filter(id=>m.debris[id]).length
 run(2,{use:1});assert.equal(cans(),1);run(30,{use:1});assert.equal(cans(),1,'holding the key buys no more')
 run(2);run(2,{use:1});assert.equal(cans(),1,'the machine takes a moment')
 for(let k=0;k<8;k++){run(215);run(2,{use:1})}
 assert.equal(cans(),5);for(const id of map.soda[0][6])assert(at(m,id)[2]>-200,'the can lies on the floor at '+at(m,id))
})
test('wherever bots are sent is on the ground, and a path leads there',()=>{
 const {attack,cutoff}=plans.office,posts=Object.values(found()).flat().map(p=>p.at)
 assert(posts.length>100)
 for(const to of [...attack.flat(),...posts,...cutoff])for(const side of map.spawns){
  const {found:way,ground}=path(side[0],to)
  assert(way,'nobody gets to '+to);assert(Math.abs(ground-to[2])<8,to+' is not on the ground at '+ground)
 }
})
test('nobody sees through the ceiling, wherever they jump from',()=>{
 // The eyes are above the body, as in Source. From a desk they would come out over the tiles.
 const sim={trace:(x,y,z,dx,dy,dz,h)=>look.trace(x,y,z,dx,dy,dz,h),hitNormal:j=>look.hitNormal(j)}
 for(let z=-140;z<-20;z+=2.5){const eye=belowCeiling(sim,1000,-620,z);assert(eye<=-38+1e-6,'eyes at '+eye);if(z<-40)assert.equal(eye,z)}
})
test('the ladders hang in front of the wall',()=>{
 const bundle=readFileSync(new URL('../runtime/public/'+map.propBundle,import.meta.url))
 for(const id of prop('ladder1')){
  const [name,x,y,z,,yaw]=map.props[id],[,file]=map.scenery[name][0],[from,size]=map.propOffsets[file],v=new Float32Array(bundle.buffer.slice(bundle.byteOffset+from,bundle.byteOffset+from+size))
  // Its own back is towards +y. Look at every rung from two steps away.
  const a=yaw*Math.PI/180,out=[Math.sin(a),-Math.cos(a)]
  let seen=0;for(let r=-50;r<60;r+=20){const eye=[x+out[0]*30,y+out[1]*30,z+r];let front=1e9
   for(let i=0;i<v.length;i+=8)front=Math.min(front,30-(-v[i+1]))
   const wall=30*look.trace(...eye,-out[0]*30,-out[1]*30,0,0);if(front<wall+.5)seen++}
  assert(seen>=4,'snow may cover the foot, but only '+seen+' of 6 places show the ladder')
 }
})
