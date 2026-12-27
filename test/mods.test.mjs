// What community modes need from the engine: bunny hopping, surfing, portals, jump pads,
// checkpoints and deathmatch. Each is tried in a small version of the mode.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Match,map} from '../runtime/match.mjs'
import {safeWorld} from '../runtime/vphysics.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
import {intent,consumeInput} from '../runtime/input.mjs'
import {historical} from '../runtime/rewind.mjs'
import {box,ramp,buildCollision} from '../runtime/collision.mjs'
import {sandbox} from '../runtime/sandbox.mjs'
import {advance,limit,movementRules} from '../runtime/public/movement.js'
import {cleanHud,named} from '../runtime/public/hud.js'
import {location} from '../runtime/locations.mjs'

const example=name=>sandbox(readFileSync(new URL('../sdk/'+name+'.mjs',import.meta.url),'utf8'),{wasm:readFileSync(new URL('../runtime/public/quickjs.wasm',import.meta.url))})
function world(solids){
 const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../runtime/public/motion.wasm',import.meta.url))))
 const data=buildCollision({solids,props:[]})
 new Float32Array(w.memory.buffer,w.buffer(),data.length).set(data);w.init(data.length)
 const p=new Float32Array(w.memory.buffer,w.actor(),16)
 return {p,put(at,v=[0,0,0],ground=0){p.fill(0);p.set([...at,...v,ground,72])},
  step:(input,rules)=>advance(w,{f:0,r:0,yaw:0,...input},undefined,undefined,undefined,rules)}
}
const speed=p=>Math.hypot(p[3],p[4])
// Strafe the way players do: hold a side key and turn along with the direction of travel.
const strafe=(p,side)=>({r:side,yaw:Math.atan2(p[4],p[3])})

test('bunny hopping gains speed for as long as a mode allows it',()=>{
 const run=custom=>{
  const {p,put,step}=world([box([-12000,-12000,-32],[12000,12000,0])]),rules=movementRules(custom)
  put([0,0,.5],[250,0,0],1)
  for(let k=0;k<900;k++)step({jump:true,...strafe(p,Math.floor(k/20)%2?1:-1)},rules)
  return speed(p)
 }
 assert.ok(run({autoHop:true})<330,'stock rules cap hops')
 const free=run({autoHop:true,hopCap:0,stamina:0,airAcceleration:100})
 assert.ok(free>800,'uncapped hops reach '+free)
 assert.ok(run({autoHop:true,hopCap:0,stamina:0,airAcceleration:1000,topSpeed:600})<=600*Math.SQRT2,'top speed holds')
})
test('surfing: ramps carry players at any speed without slowing, sticking or falling through',()=>{
 // Two long ramps, 58 degrees steep, back to back like a surf map's.
 const steep=1.6,rules=movementRules({airAcceleration:150,topSpeed:10000})
 const track=[ramp([-15000,-300,0],[15000,0,300*steep],'y'),box([-15000,-900,-64],[15000,900,-32])]
 for(const start of [300,1500,3500,9000]){
  const {p,put,step}=world(track)
  put([-14000,-150,150*steep+40],[start,0,0])
  let least=Infinity,ticks=0,touched=0
  for(;ticks<240&&p[0]<14000;ticks++){
   // The slope falls towards -y. Holding the key towards it keeps a surfer up.
   step({r:-1,yaw:0},rules)
   const surface=(p[1]+300)*steep
   assert.ok(p[2]>surface-1||p[1]< -300,`through the ramp at ${start}: ${p.slice(0,3)}`)
   assert.equal(p[6],0,'too steep to stand on')
   if(p[1]> -300&&p[2]<surface+60)touched++
   least=Math.min(least,p[3])
  }
  assert.ok(touched>ticks*.8,`stays on the ramp at ${start}: ${touched}/${ticks}`)
  assert.ok(least>start*.995,`keeps ${start}: ${least}`)
 }
})
test('nobody tunnels through a wall at top speed',()=>{
 const rules=movementRules({topSpeed:10000,airAcceleration:1000})
 for(const v of [1000,3500,10000]){
  const {p,put,step}=world([box([-9000,-900,-32],[9000,900,0]),box([500,-900,0],[501,900,2000])])
  put([0,0,300],[v,0,0])
  for(let k=0;k<60;k++)step({f:1},rules)
  assert.ok(p[0]<=484.1,`${v} stops at ${p[0]}`)
 }
})
const idle=()=>({yaw:0,pitch:0,f:0,r:0,weapon:0})
const mode=hooks=>{let api;const m=new Match(1,0,null,ctx=>{api=ctx;return {version:1,customObjective:true,...hooks}});m.frame=m.freeze+1;return {m,api,a:m.players[0]}}
test('a portal keeps momentum, turns the view, and late commands follow it',()=>{
 const {m,api,a}=mode({}),floor=[...m.players[1].p.slice(0,3)]
 a.p[3]=200;a.p[4]=0
 m.step([{...idle(),turn:0},idle()])
 const v=a.p[3]
 assert.ok(api.place(0,{at:[floor[0],floor[1],floor[2]+90],velocity:[0,v,150],turn:Math.PI/2}))
 assert.ok(Math.abs(a.yaw-Math.PI/2)<1e-9)
 // Sent before the player saw the turn, then after.
 m.step([{...idle(),yaw:.1,turn:0},idle()]);assert.ok(Math.abs(a.yaw-Math.PI/2-.1)<1e-9)
 m.step([{...idle(),yaw:Math.PI/2+.2,turn:a.turn},idle()]);assert.ok(Math.abs(a.yaw-Math.PI/2-.2)<1e-9)
 assert.ok(Math.abs(a.p[4]-v)<8&&Math.abs(a.p[3])<8,'momentum turned: '+a.p.slice(3,6))
 const sent=JSON.parse(snapshot(m,['A','B'],[true,false],[0,0])).players[0]
 assert.ok(Math.abs(sent.turn-Math.PI/2)<1e-5);assert.ok(sent.placedAt>0)
 // Over the wire.
 const seat={seq:0,last:0,input:null,presses:0};intent({seq:1,round:1,yaw:1,turn:2},seat,1,1000)
 assert.equal(consumeInput(seat,a,1,1001).turn,2)
 assert.equal(historical(m,a,a.placedAt-1),a,'nobody is shot where they stood before a portal')
 assert.throws(()=>api.place(0,{at:[0,NaN,0]}));assert.throws(()=>api.place(0,{turn:Infinity}))
 a.hp=0;assert.equal(api.place(0,{turn:1}),false)
})
test('a jump pad throws a standing player up',()=>{
 const {m,api,a}=mode({}),z=a.p[2]
 api.place(0,{velocity:[0,0,400]})
 let top=z;for(let k=0;k<50;k++){m.step([idle(),idle()]);top=Math.max(top,a.p[2])}
 assert.ok(Math.abs(top-z-100)<4,'400²/1600 is 100 units: '+(top-z))
})
test('a finish line notices players faster than it is thick',()=>{
 const {m,api,a}=mode({}),[x,y,z]=a.p,line=api.zone([x+20,y-50,z-50],[x+21,y+50,z+150])
 a.from=[x,y,z];a.p[0]=x+60
 assert.ok(!line(0)&&line.crossed(0));a.from=[x+30,y,z];assert.ok(!line.crossed(0))
 api.place(0,{at:[x,y,z]});assert.ok(!line.crossed(0),'a teleport crosses nothing')
})
test('fast players can still be hit where they were seen',()=>{
 const {m,a}=mode({})
 const b=m.players[1]
 for(let k=0;k<12;k++){b.p[3]=1500;b.p[0]+=25;m.step([idle(),null]);b.p[3]=1500}
 assert.notEqual(historical(m,b,m.frame-8),b)
})
test('free-for-all deathmatch: teammates are targets, and respawns keep the rules',async()=>{
 const deaths=[]
 let api
 const m=new Match(5,0,safeWorld(map),ctx=>{api=ctx;return {version:1,customObjective:true,freeForAll:true,game:'csgo',
  spawn(a){ctx.give(a.id,'ak47')},
  death({from,to}){deaths.push([from,to]);ctx.after(60,()=>ctx.respawn(to))}}})
 for(let k=0;k<60*50;k++)m.step([])
 const own=deaths.filter(([a,b])=>a!==b&&a%2===b%2).length
 assert.ok(own>0,'teammates fight: '+own+' of '+deaths.length)
 assert.ok(deaths.length>8&&!m.result)
 assert.ok(m.players.every(a=>a.game==='csgo'),'a respawned player keeps the mode’s game')
 assert.equal(JSON.parse(snapshot(m,[],[],[])).freeForAll,true)
})
test('a mode can grab, throw, freeze and tie props, like a physics gun and a rope',()=>{
 let api;const m=new Match(1,0,safeWorld(map),a=>{api=a;return {version:1}}),idle={f:0,r:0,yaw:0,pitch:0,weapon:1}
 const run=n=>{for(let k=0;k<n;k++)m.step([idle,idle])},at=id=>api.props.list().find(p=>p.id===id)
 run(5)
 const list=api.props.list(),barrel=list.find(p=>p.name.includes('barrel')),other=list.filter(p=>p.name.includes('barrel'))[1]
 const far=(a,b)=>Math.hypot(...a.map((x,j)=>x-b[j])),top=v=>[v[0],v[1],v[2]+150],home=barrel.at
 // hold it in the air, move it about, let go
 api.props.hold(barrel.id,top(home));run(90)
 assert.ok(far(at(barrel.id).at,top(home))<6,'held at '+at(barrel.id).at)
 api.props.hold(barrel.id,null);run(120)
 assert.ok(at(barrel.id).at[2]<home[2]+60,'falls when let go')
 // frozen things stay in the air until thawed
 api.props.move(barrel.id,{at:top(home),velocity:[0,0,0]});api.props.freeze(barrel.id);run(60)
 assert.ok(far(at(barrel.id).at,top(home))<.01);assert.equal(at(barrel.id).frozen,true)
 // hang it on a rope: it swings, never gets away, and the rope can be cut
 api.props.freeze(barrel.id,false);const hook=[home[0],home[1],home[2]+230],cut=api.props.tie(barrel.id,hook,{length:80})
 api.props.move(barrel.id,{at:[hook[0],hook[1],hook[2]-80],velocity:[120,0,0]});let most=0,swing=0
 for(let k=0;k<240;k++){run(1);const p=at(barrel.id).at;most=Math.max(most,far(p,hook));swing=Math.max(swing,Math.abs(p[0]-hook[0]))}
 assert.ok(most<86,'rope of 80 stretched to '+most);assert.ok(swing>10,'swings '+swing)
 cut();run(120);assert.ok(at(barrel.id).at[2]<hook[2]-120,'falls once cut')
 // a rod between two props keeps them apart and together
 api.props.move(barrel.id,{at:top(home)});api.props.move(other.id,{at:[home[0]+60,home[1],home[2]+150]});api.props.tie(barrel.id,{prop:other.id},{rigid:true});run(200)
 assert.ok(Math.abs(far(at(barrel.id).at,at(other.id).at)-60)<4,'rod of 60 is '+far(at(barrel.id).at,at(other.id).at))
 assert.equal(m.physics.failed,false)
 assert.throws(()=>api.props.move(barrel.id,{at:[1,2]}),/three numbers/);assert.throws(()=>api.props.tie(barrel.id,{prop:barrel.id}),/Tie/);assert.equal(api.props.freeze(99999),false)
})
test('a mode can ask what a player points at',()=>{
 let api;const m=new Match(1,0,safeWorld(map),a=>{api=a;return {version:1}}),[a,b]=m.players,idle={f:0,r:0,yaw:0,pitch:0,weapon:1}
 for(let k=0;k<5;k++)m.step([idle,idle])
 b.p=a.p.slice();b.p[0]+=100;a.yaw=0;a.pitch=-.2
 const hit=api.look(0);assert.equal(hit.player,1);assert.ok(hit.distance<110)
 a.pitch=-1.5;const floor=api.look(0);assert.ok(floor.normal[2]>.9&&Math.abs(floor.at[2]-a.p[2])<2)
 const barrel=api.props.list().find(p=>p.name.includes('barrel'));api.place(0,{at:[barrel.at[0]-60,barrel.at[1],barrel.at[2]-22]})
 a.pitch=Math.atan2(barrel.at[2]-a.p[2]-64,60);a.yaw=0;assert.equal(api.look(0).prop,barrel.id)
 b.hp=0;assert.equal(api.look(1),null)
})
test('the gravity gun example carries and throws a barrel',async()=>{
 const mod=await example('gravity-gun')
 let api;const m=new Match(1,0,safeWorld(map),a=>{api=a;return mod.createMode(a)}),[a]=m.players,idle={f:0,r:0,yaw:0,pitch:0,weapon:1}
 const run=(n,more)=>{for(let k=0;k<n;k++)m.step([{...idle,...more},idle])}
 run(5)
 const barrel=api.props.list().find(p=>p.name.includes('barrel')),at=()=>api.props.list().find(p=>p.id===barrel.id),shots=a.shots
 api.place(0,{at:[barrel.at[0]-60,barrel.at[1],barrel.at[2]-22]})
 const aim=Math.atan2(barrel.at[2]-a.p[2]-64,60)
 run(5,{pitch:aim,use:true});run(60,{pitch:.3,use:true})
 const eye=[a.p[0],a.p[1],a.p[2]+64],want=[eye[0]+90*Math.cos(.3),eye[1],eye[2]+90*Math.sin(.3)]
 assert.ok(Math.hypot(...at().at.map((x,j)=>x-want[j]))<8,'carried at '+at().at+', wanted '+want)
 run(1,{pitch:.3,use:true,fire:true})
 assert.ok(Math.hypot(...at().velocity)>600,'thrown at '+at().velocity);assert.equal(a.shots,shots,'the gun stays quiet')
})
test('a bot behind a teammate steps out the other way when a wall is beside it',()=>{
 const m=new Match(5,0,safeWorld(map),()=>({version:1,customObjective:true,damageScale:()=>0}))
 m.step([]);for(const a of m.players)if(![3,7,2].includes(a.id))a.hp=0
 const put=(id,at)=>{const a=m.players[id];at.forEach((x,j)=>a.p[j]=x);a.yaw=id===2?Math.PI/2:-Math.PI/2}
 const still={f:0,r:0,yaw:-Math.PI/2,pitch:0,weapon:1},input=Array(10);input[7]=still;input[2]={...still,yaw:Math.PI/2}
 for(let k=0;k<150;k++){put(7,[1248,2355,96]);put(2,[1249,1653,4]);if(k<5)put(3,[1248,2430,96]);m.step(input)}
 const p=m.players[3].p;assert.ok(Math.hypot(p[0]-1248,p[1]-2430)>25,'still stands at '+[...p.slice(0,2)])
})
test('things break, explosions chain, hidden props come back, and chat commands reach the mode',async()=>{
 const mod=await example('breakables')
 let api
 const m=new Match(1,0,safeWorld(map),a=>{api=a;return mod.createMode(a)})
 m.step([null,null])
 const barrels=api.props.list().filter(p=>p.name.includes('barrel')),[a,b]=barrels,me=m.players[0]
 me.p.set?.([0,0,0]);api.place(0,{at:[a.at[0]-300,a.at[1],a.at[2]+300]})
 api.props.move(b.id,{at:[a.at[0]+60,a.at[1],a.at[2]+4]})
 const idle=()=>m.step([{yaw:0,pitch:0,f:0,r:0,weapon:me.weapon},null])
 m.mode.hit({prop:a.id,from:0,weapon:'ak47',amount:40});idle()
 assert.equal(api.props.list().find(p=>p.id===a.id).hidden,false,'40 damage is not enough')
 m.mode.hit({prop:a.id,from:0,weapon:'ak47',amount:70});idle()
 assert.equal(m.mode.state().broken,1);assert.ok(m.debris[a.id][2]< -8000)
 for(let t=0;t<4;t++)idle()
 // One blast next to another barrel takes most of its health. A second hit sets it off.
 m.mode.hit({prop:b.id,from:0,weapon:'ak47',amount:40});idle()
 assert.ok(m.mode.state().broken>=2,'the neighbour follows')
 assert.equal(m.say(0,'hello'),false);assert.equal(m.say(0,'!barrel'),true);idle()
 const left=m.mode.state().broken;assert.ok(left>=1)
 m.reset();assert.equal(m.mode.state().broken,0,'a new round brings everything back')
 // Frozen things stay put and do not save up hits.
 m.step([null,null]);const c=barrels[2].id,at=api.props.list().find(p=>p.id===c).at.map((x,i)=>x+(i===2?80:0))
 api.props.freeze(c);api.props.move(c,{at,velocity:[300,0,0]})
 for(let t=0;t<60;t++){m.physics.strike(c,at,[1,0,0],2000);m.step([null,null])}
 const now=api.props.list().find(p=>p.id===c)
 assert.deepEqual(now.at,at);assert.deepEqual(now.velocity,[0,0,0]);assert.ok(Math.abs(m.debris[c][2]-at[2])<60)
 assert.equal(api.props.move('99999',{}),false)
})
test('a mode that changes part of a command keeps the rest, and one that breaks it is told',()=>{
 const m=new Match(1,0,null,()=>({version:1,command:()=>({fire:true})}))
 m.step([{yaw:1,pitch:.2,f:0,r:0,weapon:1},null]);assert.equal(m.players[0].yaw,1)
 const bad=new Match(1,0,null,()=>({version:1,command:()=>({yaw:NaN})}))
 assert.throws(()=>bad.step([{yaw:1,pitch:0,f:0,r:0,weapon:1},null]),/yaw or pitch/)
})
test('a gun a mode gives stays in hand',()=>{
 let api;const m=new Match(1,0,null,a=>{api=a;return {version:1}})
 m.step([null,null]);api.give(0,'awp')
 const {acquired}=m.players[0];assert.equal(acquired.slot,0);assert.equal(acquired.draw,true);assert.equal(acquired.code,'awp')
})
test('a mode can leave a player with one gun, or with only a knife',()=>{
 let api;const m=new Match(1,0,null,a=>{api=a;return {version:1,customObjective:true,lockedLoadout:true}})
 const press={yaw:0,pitch:0,f:0,r:0,weapon:0},[a]=m.players
 m.step([press,null]);assert.equal(api.give(0,'ak47'),true);assert.deepEqual(a.loadout,['ak47','glock18'],'as before')
 assert.equal(api.give(0,'awp',{only:true}),true);assert.deepEqual(a.loadout,['awp',null]);assert.deepEqual(a.spare,[0,0])
 m.step([{...press,weapon:1},null]);assert.equal(a.weapon,0,'there is no other gun to change to')
 api.give(0,'p228',{only:true});assert.deepEqual([a.loadout,a.weapon,a.ammo],[[null,'p228'],1,13])
 assert.equal(api.give(0,'knife'),true)
 // Whatever they press, the knife is in hand, and it cuts.
 for(let t=0;t<60;t++)m.step([{...press,weapon:t%2},null])
 assert.deepEqual([a.loadout,a.knife],[[null,null],true]);const {shots}=a
 m.step([{...press,fire:true},null]);assert.equal(a.firedCode,'knife');assert.equal(a.shots,shots+1)
 assert.equal(limit(a,{weapon:1}),250)
 api.give(0,'mp5');m.step([press,null]);assert.deepEqual([a.knife,a.loadout[0]],[false,'mp5'])
 assert.equal(api.give(0,'spoon'),false)
})
test('in a free-for-all bots look for a fight all over the map, and run at people with a knife',()=>{
 const spots=[[-1525,-575,131],[1413,2913,132],[1425,213,-190],[-437,1400,-123],[-2112,1150,33],[400,2213,97],[575,638,3],[-1225,2150,3]]
 let api;const m=new Match(5,0,null,a=>{api=a;return {version:1,customObjective:true,lockedLoadout:true,freeForAll:true,
  spawn(p){api.place(p.id,{at:spots[(p.id*3+api.match.frame)%spots.length]});api.give(p.id,'ak47')},death:({to})=>api.after(120,()=>api.respawn(to))}})
 m.spreadSeed=1;const been=new Set()
 for(let t=0;t<60*60;t++){m.step(m.players.map(()=>null));if(t>1200)for(const a of m.players)if(a.hp)been.add(location(a.p))}
 assert.ok(been.size>=14,[...been].join())
 assert.ok(m.players.reduce((n,a)=>n+a.kills,0)>12)
 // One bot with a knife, one player standing 500 units ahead of it at mid.
 const duel=new Match(1,0,null,a=>{api=a;return {version:1,customObjective:true,lockedLoadout:true,freeForAll:true}})
 duel.step([null,null]);api.give(1,'knife');api.place(0,{at:[-437,1400,-120]});api.place(1,{at:[-437,900,-20],turn:Math.PI/2-duel.players[1].yaw})
 for(let t=0;t<900&&duel.players[0].hp;t++)duel.step([{yaw:0,pitch:0,f:0,r:0,weapon:1},null])
 assert.equal(duel.players[0].hp,0);assert.equal(duel.feed.at(-1).weapon,'knife')
})
test('text on the screen can be for one player, and names players it never learns',()=>{
 const own=Array.from({length:20},(_,player)=>({text:'Level '+player,player}))
 assert.deepEqual(cleanHud(own).map(o=>o.player),own.map(o=>o.player));assert.equal(cleanHud(Array(99).fill({text:'x'})).length,64)
 for(const player of [-1,64,1.5,'0',null])assert.equal(cleanHud([{text:'x',player}])[0].player,undefined)
 assert.equal(named('{1} beat {0}, not {7}',['Ann','<b>Bo</b>']),'<b>Bo</b> beat Ann, not {7}');assert.equal(named('{0}'),'{0}')
})
