// What happens around the end of a round, picking up guns, and what a shooter is told.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Match} from '../runtime/match.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
import {bombDamage} from '../runtime/blast.mjs'
import {mixture,stock,told} from '../runtime/public/mix.js'
import {pinTicks} from '../runtime/public/timing.js'
import {FUSE} from '../runtime/grenade.mjs'

const idle={f:0,r:0,yaw:0,pitch:0,weapon:1}
const room=(size=1)=>{const m=new Match(size,0,null);m.step(m.players.map(()=>idle));return m}
const place=(a,p,yaw=0)=>{a.p.splice(0,6,...p,0,0,0);a.yaw=yaw}
const open=[800,2620,97],site=[1150,2480,98]

test('the bomb hurts as much as in Source, through walls too',()=>{
 for(const {at,ducked,damage} of JSON.parse(readFileSync('test/reference/blast/css-c4.json')).cases){
  if(at[0]>=1750)continue
  assert.ok(Math.abs(bombDamage(at,{p:[0,0,0],eyes:ducked?46:64})-damage)<.01,`${at}: ${bombDamage(at,{p:[0,0,0],eyes:64})}, recorded ${damage}`)
 }
})
test('nobody near the bomb survives it, and somebody far away does',()=>{
 const m=room(2),[t,ct,far,behind]=m.players
 m.bomb=site.slice();m.time=1
 place(t,[site[0]+60,site[1],site[2]]);place(ct,[site[0]-40,site[1]+40,site[2]])
 behind.helmet=true;behind.armor=100;place(behind,[640,2100,-78])
 Object.assign(ct,{armor:100,helmet:true,loadout:['m4a1','usp'],weapon:0})
 m.step(m.players.map(()=>idle))
 assert.match(m.result,/Detonation/);assert.equal(ct.hp,0);assert.equal(t.hp,0);assert.equal(behind.hp,0,'behind a wall');assert.equal(far.hp,100)
 assert.equal(ct.deaths,1);assert.equal(t.kills+ct.kills,0)
 assert.ok(m.feed.some(f=>f.to===ct.id&&f.weapon==='c4'));assert.ok(m.drops.some(d=>d.code==='m4a1'))
 assert.ok(m.effects.some(e=>e.size>1))
 while(m.result)m.step(m.players.map(()=>idle))
 assert.equal(m.players[1].loadout[0],null,'the dead start over');assert.equal(m.score[0],1)
})
test('guns can be dropped, taken and kept after the round is decided',()=>{
 const m=room(),[a,b]=m.players
 place(a,open);Object.assign(a,{loadout:['ak47','glock18'],weapon:0,ammo:30,reserve:90,spare:[20,120],delay:0})
 m.win(0,'T  /  Elimination')
 assert.equal(m.drop(0,'ak47'),'');assert.equal(a.loadout[0],null)
 m.drops.push({id:77,code:'awp',ammo:10,reserve:30,p:[open[0]+200,open[1],open[2]],yaw:0,owner:1,at:0})
 const walk={...idle,f:1}
 for(let k=0;k<90&&!a.loadout[0];k++)m.step([walk,idle])
 assert.equal(a.loadout[0],'awp');assert.ok(m.result)
 // Your browser learns of it a moment later. Until then its commands still ask for the pistol.
 for(let k=0;k<6;k++)m.step([idle,idle]);assert.equal(a.weapon,0)
 for(let k=0;k<5;k++)m.step([{...idle,weapon:0},idle]);m.step([idle,idle]);assert.equal(a.weapon,1,'and can be put away')
 const shots=a.shots;for(let k=0;k<60;k++)m.step([{...idle,fire:true},idle]);assert.equal(a.shots,shots,'but not fired');assert.equal(b.hp,100)
 while(m.result)m.step([idle,idle])
 assert.equal(m.players[0].loadout[0],'awp')
})
test('a rifle on the ground comes to hand unless you have one or are busy',()=>{
 const scene=change=>{
  const m=room(),a=m.players[0];place(a,open);Object.assign(a,{loadout:[null,'glock18'],weapon:1,ammo:5,reserve:120,rest:90,delay:0});change?.(a)
  m.drops.push({id:77,code:'ak47',ammo:30,reserve:90,p:[open[0]+50,open[1],open[2]],yaw:0,owner:1,at:-60})
  m.step([idle,idle]);return a
 }
 const free=scene();assert.equal(free.loadout[0],'ak47');assert.equal(free.weapon,0);assert.equal(free.ammo,30);assert.deepEqual(free.spare,[5,120])
 const reloading=scene(a=>a.reload=60);assert.equal(reloading.loadout[0],'ak47');assert.equal(reloading.weapon,1);assert.ok(reloading.reload);assert.deepEqual(reloading.spare,[30,90])
 const fighting=scene(a=>a.rest=5);assert.equal(fighting.weapon,1)
 assert.equal(scene(a=>{a.loadout[0]='m4a1';a.spare=[30,90]}).loadout[0],'m4a1')
})
test('only a hit you can see is reported to the shooter',()=>{
 const shot=(from,to,code,change)=>{
  const m=room(),[a,b]=m.players,yaw=Math.atan2(to[1]-from[1],to[0]-from[0])
  place(a,from,yaw);place(b,to,yaw+Math.PI);b.hp=400
  Object.assign(a,{loadout:[code,'glock18'],weapon:0,ammo:5,reserve:30,delay:0,rest:90});change?.(m,a,b)
  const aim={...idle,weapon:0,yaw,pitch:-.15}
  for(let k=0;k<400&&b.hp===400;k++){a.bloom=0;a.ammo=5;m.step([{...aim,zoom:k%100>80,fire:k%100===99},{...idle,yaw:yaw+Math.PI}])}
  assert.ok(b.hp<400,code+' hit')
  const see=team=>JSON.parse(snapshot(m,['a','b'],[true,true],[0,0],team)).impacts.filter(i=>i[10]===1).length
  return {hits:a.hits,label:a.shellHit,shooter:see(0),victim:see(1)}
 }
 const duel=[open,[1000,2620,97]],crate=[[-1702,2544,9],[-1562,2544,9]]
 for(const code of ['scout','awp','ak47']){const r=shot(...duel,code);assert.equal(r.hits,1,code);assert.equal(r.shooter,1)}
 assert.ok(shot(...duel,'xm1014').label.damage>0)
 const wall=shot(...crate,'awp');assert.deepEqual([wall.hits,wall.shooter,wall.victim],[0,0,1])
 const smoke=shot(...duel,'scout',m=>m.effects.push({kind:'smoke',p:[900,2620,97],start:0,life:1050}));assert.deepEqual([smoke.hits,smoke.shooter],[0,0])
 assert.equal(shot(...duel,'xm1014',m=>m.effects.push({kind:'smoke',p:[900,2620,97],start:0,life:1050})).label,undefined)
})
test('Classic is three quarters Source, with a little less recoil, and says so to every browser',()=>{
 for(const k of ['damage','recoil','accuracy','walls','slowdown','falls','timing','grenades'])assert.equal(stock[k],.25)
 assert.ok(stock.kick<1&&stock.pin<1)
 for(const end of [0,1])assert.deepEqual([mixture(end).kick,mixture(end).pin,pinTicks({mix:mixture(end)})],[1,1,57])
 const m=room();assert.deepEqual(told(JSON.parse(snapshot(m,[],[],[])).mix),{...stock})
 assert.equal(told(undefined).recoil,.5,'an older host');assert.equal(told({recoil:1}).kick,1)
})
test('a grenade goes off 1.6 seconds after it leaves the hand, wherever it is',()=>{
 const m=room(),a=m.players[0];place(a,open);a.grenades.he=1;a.hp=400;m.players[1].hp=400
 const up={...idle,pitch:1.4};m.prime(0,'he');for(let k=0;k<200;k++)m.step([up,idle])
 assert.ok(!m.thrown.length,'holding it never lights the fuse')
 m.toss(0,'he');let left,gone
 for(let k=1;k<200&&!gone;k++){m.step([up,idle]);if(m.thrown.length)left??=k;else if(left)gone=k}
 assert.equal(left,6);assert.equal(gone-left,FUSE);assert.ok(m.effects[0].p[2]>open[2]+60,'in the air')
})
