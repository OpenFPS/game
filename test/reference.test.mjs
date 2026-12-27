import test from 'node:test'
import assert from 'node:assert'
import {readFileSync} from 'node:fs'
import {feel,pattern,calm,kick,settle,flinch,jerk,twice} from '../runtime/public/recoil.js'
import {profiles} from '../runtime/public/weapon-data.js'
import {kicks,bullets} from '../runtime/public/handling.js'
import {mixture} from '../runtime/public/mix.js'
import {hitDamage} from '../runtime/ballistics.mjs'
import {shop,airError,armorRatio,runError,inaccuracy,tracerEvery,cycleTicks,tuned} from '../runtime/public/catalog.js'
import {Match,fallDamage} from '../runtime/match.mjs'
import {advance,movementRules,tag,recoverTag} from '../runtime/public/movement.js'
import {launch,step,bounce,flight} from '../runtime/grenade.mjs'
import {heDamage,flashTime} from '../runtime/blast.mjs'
import {damage} from '../runtime/economy.mjs'
import {weaken,weakenClassic} from '../runtime/materials.mjs'
import {toss} from '../runtime/toss.mjs'

// Recorded from another build of the game. See test/reference/README.md.
const read=f=>readFileSync(new URL('reference/'+f,import.meta.url),'utf8')
const rows=f=>{const [head,...body]=read(f).trim().split('\n').map(l=>l.split(','));return body.map(r=>Object.fromEntries(head.map((k,i)=>[k,isNaN(r[i])?r[i]:+r[i]])))}
const deg=180/Math.PI,go={mix:mixture(1)},css={mix:mixture(0)}
const near=(a,b,by,what)=>assert.ok(Math.abs(a-b)<=by,what+': '+a+' instead of '+b)

test('recoil constants are the console defaults',()=>{
 const {defaults:d}=JSON.parse(read('console/csgo.json'))
 for(const [ours,name] of Object.entries({scale:'weapon_recoil_scale',tracking:'view_recoil_tracking',pullExp:'weapon_recoil_decay2_exp',
  pullLinear:'weapon_recoil_decay2_lin',pushFade:'weapon_recoil_vel_decay',smooth:'weapon_recoil_variance',softShots:'weapon_recoil_suppression_shots',
  soft:'weapon_recoil_suppression_factor',flick:'weapon_recoil_view_punch_extra'}))assert.equal(feel[ours],+d[name],name)
})
test('every bullet of every spray lands within 0.05 degrees of the recording',()=>{
 const sprays=Map.groupBy(rows('recoil/sprays.csv'),r=>r.gun+' '+r.mode)
 assert.equal(sprays.size,35)
 for(const [name,shots] of sprays){
  const [id,mode]=name.split(' '),p=profiles[id],pushes=pattern(p,p[mode]),a=calm()
  let due=0,n=0
  for(let k=0;n<shots.length;k++){
   if(k)settle(a,1,99,id)
   if(k<due-1e-9)continue
   const want=shots[n],off=Math.hypot(a.go[0]*deg-want.bullet_up_deg,a.go[1]*deg-want.bullet_left_deg)
   assert.ok(off<.05,`${name} shot ${n+1} is off by ${off.toFixed(3)}`)
   kick(a,pushes[n++],[0,0]);due+=p.cycle*60
  }
 }
})
// Full sprays of all 24 guns, still, running, in the air and crouched, and how they fade.
test('the Source half of recoil follows sprays recorded from Counter-Strike: Source',()=>{
 const poses={stand:[0,1,72],run:[200,1,72],air:[0,0,72],duck:[0,1,54]},flips=[4,9,11,17,24,26,33,41,48]
 for(const [key,list] of Map.groupBy(rows('recoil/css.csv'),r=>r.gun+' '+r.stance)){
  const [id,stance]=key.split(' '),[speed,ground,height]=poses[stance],gun=kicks[id]
  const a={...calm(),p:[0,0,0,speed,0,0,ground,height]}
  // Which way a gun first pulls is chance, left over from the spray before.
  const seen=list.find(r=>+r.punch_yaw)??{shot:0,punch_yaw:1}
  a.pull=Math.sign(seen.punch_yaw)*(-1)**flips.filter(n=>n<seen.shot-1).length
  const [least,most]=gun.up?stance==='air'&&gun.air||gun.up:[0,0],whole=shop[id].group==='Shotguns'
  let t=0
  for(const {shot,tick,punch_pitch,punch_yaw} of list){
   for(;t<tick;t++)settle(a,1)
   const off=Math.hypot(a.source[0]/twice-punch_pitch,a.source[1]/twice-punch_yaw)
   assert.ok(off<.03,`${key} tick ${tick} is off by ${off.toFixed(3)}`)
   if(!shot)continue
   const flip=flips.includes(+shot)
   const rolls=gun.up?[whole?(Math.floor((least+most)/2)-least)/(most-least):.5,flip?0:1]:[flip?0:.999]
   a.source=jerk(a,id,+shot,()=>rolls.shift())
  }
 }
})
test('running error rises like the recorded curve, walking error evenly',()=>{
 for(const {share_of_top_speed:s,running,walking} of rows('accuracy/speed.csv')){
  const at=quiet=>runError({p:[0,0,0,s*220,0,0,1,72],walking:quiet})
  assert.ok(Math.abs(at(true)-walking)<.002,`walking at ${s}`)
  assert.ok(Math.abs(at(false)-running)<.002,`running at ${s}`)
 }
})
test('a jump is least accurate at takeoff and landing, and the error outlives the landing',()=>{
 for(const [id,ticks] of Map.groupBy(rows('accuracy/jump.csv'),r=>r.gun)){
  const m=new Match(1,0,null),a=m.players[0],gun=shop[id],still={f:0,r:0,yaw:0,pitch:0,weapon:gun.slot},idle={...still,weapon:1}
  Object.assign(a,{loadout:gun.slot?[null,id]:[id,'glock18'],weapon:gun.slot,ammo:5,delay:0,reload:0,bloom:0})
  for(let k=0;k<60;k++)m.step([still,idle])
  // Standing error is halfway between both games. Only what the jump adds is compared.
  const got=[],landed=[],rest=1000*inaccuracy(a,gun)-ticks[0].spread_mrad
  for(let k=0;k<90;k++){landed.push(a.p[6]);got.push(1000*inaccuracy(a,gun)-rest);m.step([{...still,jump:k===0},idle])}
  // The recorded jump took off 7 units per second faster, so ours is half a tick ahead of it.
  const air=ticks.filter(t=>t.phase==='air')
  for(const [n,{tick,spread_mrad}] of air.entries()){
   const want=(+spread_mrad+ +(air[n+1]??air[n]).spread_mrad)/2
   if(!landed[tick])assert.ok(Math.abs(got[tick]-want)<Math.max(3,want*.05),`${id} tick ${tick}: ${got[tick].toFixed(1)}, recorded ${want}`)
  }
  // Recovery is halfway to Source's, so only the first ticks are comparable.
  const land=ticks.find(t=>t.phase==='landed'),first=landed.indexOf(1,2)
  assert.ok(Math.abs(got[first]/land.spread_mrad-1)<.2,`${id} lands with ${got[first].toFixed(1)}, recorded ${land.spread_mrad}`)
 }
 assert.equal(airError(0),0);assert.equal(airError(1e5),2)
})
test('tracers and rate of fire follow the recorded weapon settings',()=>{
 const {weapons}=JSON.parse(read('weapons/csgo.json'))
 for(const gun of Object.values(shop))if(gun.cap){
  const want=weapons[profiles[gun.id].item]
  assert.equal(tracerEvery(gun.id),want.tracerEvery,gun.id+' tracers')
  if(gun.id!=='m4a1')assert.ok(Math.abs(cycleTicks(go,gun)/60-want.cycle)<1e-3,gun.id+' cycle')
 }
})

// A small world made from the recorded brushes, using the shipped movement module.
function world(brushes){
 const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../runtime/public/motion.wasm',import.meta.url))))
 const nodes=[],solid=[],first=1+brushes.length*8
 for(const b of brushes){nodes.push(-1e6,-1e6,-1e6,1e6,1e6,1e6,9+nodes.length,first+solid.length);solid.push(b.length,0,...b.flat())}
 const all=[1,...nodes,...solid]
 new Float32Array(w.memory.buffer,w.buffer(),all.length).set(all);w.init(first)
 return w
}
const moves=JSON.parse(read('movement/csgo.json')),source=JSON.parse(read('movement/css.json')),csgo=movementRules(undefined,'csgo')
function furthest({map,speed,ticks,start,keys,path,settings},rules=csgo){
 const w=world(moves.maps[map]),p=new Float32Array(w.memory.buffer,w.actor(),16)
 p.fill(0);p.set([...start,72])
 let key=0,row=0,off=0
 for(let k=0;k<ticks;k++){
  if(keys[key+1]?.[0]===k)key++
  const [,f,r,yaw,jump,duck,walk]=keys[key]
  advance(w,{f,r,yaw:yaw/deg,jump,duck,walk},{loadout:['knife'],weapon:0,speedScale:speed/250},null,undefined,settings?movementRules(settings):rules)
  // After a landing the recorded player may hover up to 2 units until it moves.
  if(path[row]?.[0]===k){const [,x,y,z,vx,vy,,on]=path[row++],rests=on&&p[6]&&!vx&&!vy&&Math.abs(p[2]-z)<=2;off=Math.max(off,Math.hypot(p[0]-x,p[1]-y,rests?0:p[2]-z))}
 }
 return off
}
test('CS:GO movement stays within half a unit of every recorded run, stop, jump, step, slope and slide',()=>{
 for(const [name,run] of Object.entries(moves.named))assert.ok(furthest(run)<.5,`${name} is off by ${furthest(run).toFixed(2)}`)
})
test('default movement stays on the paths recorded from Counter-Strike: Source',()=>{
 for(const [name,run] of Object.entries(source.named)){const off=furthest(run,movementRules({}));assert.ok(off<.15,`${name} is off by ${off.toFixed(2)}`)}
 // Walking while crouched stands almost still in the real game. Ours crawls.
 const off=source.random.map(run=>furthest(run,movementRules({})))
 assert.ok(off.every(x=>x<1)&&off.filter(x=>x<.15).length>=20,off.map(x=>x.toFixed(2)).join(' '))
})
test('CS:GO movement follows random play on an obstacle course',()=>{
 // A crouch key that lands on the very tick its delay ends can go either way.
 const off=moves.random.map(run=>furthest(run))
 assert.ok(off.filter(x=>x<1).length>=off.length*.85,off.map(x=>x.toFixed(1)).join(' '))
})
test('CS:GO grenades leave the hand and bounce like the recording',()=>{
 const {map,random}=JSON.parse(read('grenades/csgo.json')),w=world(map)
 for(const [n,g] of random.entries()){
  const t=launch({yaw:g.yaw/deg,pitch:-g.pitch_down/deg,short:g.short,velocity:g.thrower},1)
  const eye=[0,0,64-t.drop],start=eye.map((x,j)=>x+t.direction[j]*(t.reach-t.back))
  assert.ok(Math.hypot(...start.map((x,j)=>x-g.from[j]))<.05&&Math.hypot(...t.velocity.map((x,j)=>x-g.velocity[j]))<.1,'throw '+n)
  const o={p:start,v:t.velocity};let row=0
  for(let k=0;k<180;k++){
   step(o,w,flight,1)
   if(g.path[row]?.[0]===k){const at=g.path[row++].slice(1),off=Math.hypot(...at.map((x,j)=>x-o.p[j]));assert.ok(off<1,`throw ${n} is off by ${off.toFixed(2)} at tick ${k}`)}
  }
 }
})
test('falls hurt like the recording',()=>{
 // damage = 0.2381 x speed - 138.095
 for(const v of [500,580,600,700,900,1000])assert.equal(fallDamage(v,go),Math.max(0,Math.floor(.23809524*v-138.0952+1e-3)),'speed '+v)
})

test('CS:GO hits slow, hurt and throw the aim like the recording',()=>{
 const {hits,wounds}=JSON.parse(read('hits/csgo.json'))
 for(const {gun,held,steps} of hits){
  const a={game:'csgo',...go,loadout:[held,'glock18'],weapon:0,knife:held==='knife',p:Array(16).fill(0)}
  a.p[6]=1
  steps.forEach(([slowed,shaken,tired],n)=>{
   tag(a,shop[gun].group,20)
   near(a.tag,slowed,.001,gun+' hit '+(n+1));near(a.shaken,shaken,.001,gun);near(a.p[9],tired,.01,gun)
   for(let k=0;k<6;k++){recoverTag(a);a.p[9]=Math.max(0,a.p[9]-1)}
  })
 }
 for(const {region,damage:amount,ratio,armor,helmet,lost,armorLeft,kick} of wounds){
  const a={hp:100,armor,helmet,...go,...calm()},covered=armor>0&&(region!=='head'||helmet)
  flinch(a,region,covered,amount*({head:4,waist:1.25,leg:.75}[region]??1))
  near(a.go[0]/feel.scale*180/Math.PI,kick,.01,region+' kick')
  damage(a,amount*({head:4,waist:1.25,leg:.75}[region]??1),region,ratio)
  near(100-a.hp,lost,0,region+' damage')
  if(a.hp)near(a.armor,armorLeft,0,region+' armor')
 }
})

// The share of the way from a to b that no box blocks.
const past=boxes=>(a,b)=>Math.min(1,...boxes.map(([low,high])=>{
 let enter=0,leave=1
 for(let k=0;k<3;k++){
  const d=b[k]-a[k],t=[(low[k]-a[k])/d,(high[k]-a[k])/d].sort((x,y)=>x-y)
  enter=Math.max(enter,t[0]);leave=Math.min(leave,t[1])
 }
 return enter<leave?enter:1
}))
for(const [name,rules] of [['csgo',go],['css',css]])test('HE grenades hurt and flashbangs blind like the recording, with cover in the way: '+name,()=>{
 for(const {at,yaw,pitch,ducked,boxes,he,blind} of JSON.parse(read('blast/'+name+'.json')).cases){
  const body={p:[0,0,0],eyes:ducked?46:64,yaw:yaw*Math.PI/180,pitch:-pitch*Math.PI/180}
  const hurt=heDamage(at,body,past(boxes),rules),dark=flashTime(at,body,past(boxes),rules),where=' at '+at
  // At the edge of its range the game cuts off a little differently, for about one point.
  assert.ok(Math.abs(hurt-he)<=(Math.max(hurt,he)>1.2?.05:1.2),'HE '+hurt+' instead of '+he+where)
  assert.ok(Math.abs(dark-blind)<=.02,'blind '+dark+' instead of '+blind+where)
 }
})

test('walls of every material weaken bullets like the recording',()=>{
 const walls=rows('penetration/csgo.csv')
 assert.equal(walls.length,540)
 for(const {power,damage:before,material,thickness,left} of walls){
  // The recorded bullet touched 1/32 of a unit off the wall on both sides.
  const ours=weaken(before,power,thickness+1/16,material)
  assert.ok(Math.abs(ours-left)<.02||ours<1.02&&left<1.02,`${thickness} of ${material} left ${ours}, not ${left}`)
 }
})

test('weapons leave the hands like the recording',()=>{
 for(const {eyes,pitch_up_deg,thrown,forward,up} of rows('drops/csgo.csv')){
  // running sideways at 200: half of it is kept, and every weapon gets 110 of lift
  const a={p:[0,0,0,0,200,0,1,eyes+8],yaw:0,pitch:pitch_up_deg/deg},{p,v}=toss(a,!!thrown,(from,to)=>to[2]<0) // the floor is in the way
  assert.deepEqual(p,[10,0,eyes])
  for(const [ours,want] of [[v[0],forward],[v[1],100],[v[2],up+110]])assert.ok(Math.abs(ours-want)<.5,`aim ${pitch_up_deg}: ${ours} instead of ${want}`)
  assert.equal(toss(a,!!thrown,()=>true).v[2],110) // nothing but the lift against a wall
 }
})

// Everything below was recorded from Counter-Strike: Source and is what `mix: 0` plays like.
test('Source guns do the recorded damage at every distance',()=>{
 for(const {gun,damage,falloff,armorRatio:ratio,cycle,pellets} of rows('weapons/css.csv')){
  const a={...css,suppressed:{},modes:{}}
  for(const r of [0,500,1700])near(hitDamage(shop[gun],'chest',r,a),(tuned[gun]??damage)*falloff**(r/500),1e-9,gun+' at '+r)
  near(armorRatio(a,shop[gun]),ratio,1e-9,gun+' armor ratio');near(cycleTicks(a,shop[gun])/60,cycle,1e-9,gun+' cycle');assert.equal(shop[gun].pellets,pellets)
 }
 // Silencers and burst fire change the bullet.
 near(hitDamage(shop.usp,'chest',0,{...css,suppressed:{usp:true}}),30,1e-9,'silenced USP')
 near(hitDamage(shop.m4a1,'chest',500,{...css,suppressed:{m4a1:true}}),33*.95,1e-9,'silenced M4A1')
 near(hitDamage(shop.glock18,'chest',500,{...css,modes:{glock18:true}}),18*.9,1e-9,'Glock burst')
})
test('Source hits hurt, wear armor, throw the aim and slow like the recording',()=>{
 const {guns,recovery}=JSON.parse(read('hits/css.json')),times={head:4,waist:1.25,leg:.75}
 let count=0
 for(const {gun,rows} of guns)for(const [part,raw,armor,helmet,speed,ducked,lost,armorLeft,helmetLeft,up,low,high,slowed] of rows){
  const amount=raw*(times[part]??1),covered=armor>0&&(part!=='head'||!!helmet),what=[gun,part,raw,armor,helmet,speed,ducked].join(' ')
  const at=(roll,b={hp:500,armor,helmet:!!helmet,...css,...calm(),p:[0,0,0,speed,0,0,1,ducked?54:72],loadout:['knife'],weapon:0})=>{
   flinch(b,part,covered,amount,roll);tag(b,shop[gun].group,20,part);damage(b,amount,part,armorRatio(b,shop[gun]));return b
  }
  const b=at(1)
  near(500-b.hp,Math.max(1,lost),0,what+' damage');near(b.armor,armorLeft,0,what+' armor');near(+b.helmet,armorLeft||!armor?helmet:0,0,what+' helmet')
  near(b.recoil/twice,up,.001,what+' kick');near(b.drift/twice,high,.001,what+' most roll');near(at(0).drift/twice,low,.001,what+' least roll')
  near(b.tag,slowed,1e-9,what+' slowdown');count++
 }
 assert.equal(count,960)
 for(const {start,air,steps} of recovery){
  const a={...css,slow:[start,1],tag:start,p:[0,0,0,0,0,0,+!air,72]}
  let t=0;for(const [tick,share] of steps){for(;t<tick;t++)recoverTag(a);near(a.tag,share,.0002,'recovery at '+tick)}
 }
})
test('Source falls hurt like the recording',()=>{
 for(const {speed,damage} of rows('falls/css.csv'))near(fallDamage(speed,css),Math.max(0,Math.floor(damage)),0,'speed '+speed)
})
test('Source walls weaken bullets like the recording, alone and in a row',()=>{
 const grid=rows('penetration/css.csv');assert.equal(grid.length,1020)
 // Power and reach per kind of bullet are in the game data; the walls it can pass are per gun.
 for(const {gun,damage,material,thickness,left} of grid){
  const b={scale:1,power:bullets[gun].power,walls:bullets[gun].walls};weakenClassic(b,100,bullets[gun],thickness,material)
  near(b.scale*damage,left,.001,`${gun} through ${thickness} of ${material}`)
 }
 for(const {gun,walls,target,damage} of JSON.parse(read('penetration/css-walls.json')).shots){
  const g=bullets[gun],b={scale:1,power:g.power,walls:g.walls},[most,keeps]=g.damage
  for(const [from,depth,material] of walls){b.scale*=keeps**(from/500);weakenClassic(b,from,g,depth,material)}
  near(b.scale*most*keeps**(target/500),damage,.3,gun+' through '+JSON.stringify(walls))
 }
})
test('Source grenades leave the hand and bounce like the recording',()=>{
 const {throws,bounces}=JSON.parse(read('grenades/css.json'))
 for(const g of throws){
  const t=launch({yaw:g.yaw/deg,pitch:-g.pitch_down/deg,velocity:g.thrower},0),from=[0,0,64].map((x,j)=>x+t.direction[j]*(t.reach-t.back))
  near(Math.hypot(...from.map((x,j)=>x-g.from[j])),0,.02,'start');near(Math.hypot(...t.velocity.map((x,j)=>x-g.velocity[j])),0,.05,'throw at '+g.pitch_down)
 }
 for(const {v,normal,body,out} of bounces)near(Math.hypot(...(bounce(v,normal,body,flight,0)??[0,0,0]).map((x,j)=>x-out[j])),0,.15,'bounce of '+v)
})
test('the mix lies between both games, can be set per part, and refuses nonsense',()=>{
 const at=mix=>hitDamage(shop.deagle,'chest',400,{mix:mixture(mix),suppressed:{},modes:{}})
 near(at(.5),(at(0)+at(1))/2,1e-9,'halfway');near(at(.25),at(0)*.75+at(1)*.25,1e-9,'a quarter')
 assert.equal(mixture({recoil:1}).recoil,1);assert.equal(mixture({recoil:1}).damage,mixture().damage)
 // CS:GO movement brings its falls, slowdown and grenades along, unless told otherwise.
 assert.equal(mixture(undefined,'csgo').falls,1);assert.equal(mixture({falls:0},'csgo').falls,0)
 for(const bad of [-1,2,NaN,'1',null,[1],{recoil:2},{recol:1}])assert.throws(()=>mixture(bad),/mix/)
 const room=mix=>new Match(1,0,null,()=>({version:1,mix})),fall=m=>fallDamage(1000,m)
 assert.equal(room(0).players[0].mix.damage,0);assert.equal(fall(room(0)),100);assert.equal(new Match(1,0,null).players[0].mix.damage,mixture().damage)
})

// Weapon timing, played out tick by tick at both ends of the mix.
const timing=read('timing/both.csv').trim().split('\n').slice(1).map(l=>l.split(','))
const armed=(mix,code,extra={})=>{
 const m=new Match(1,0,null,()=>({version:1,mix})),a=m.players[0],idle={f:0,r:0,yaw:0,pitch:.2,weapon:1}
 const gun=shop[code],slot=gun?.slot??0
 Object.assign(a,{loadout:slot?[null,code]:[gun?.cap?code:'ak47','glock18'],weapon:slot,ammo:gun?.cap??30,reserve:200,delay:0,reload:0,rest:200,trigger:null,suppressed:{},modes:{},...extra})
 const step=(more={},n=1)=>{for(let k=0;k<n;k++){for(const p of m.players)p.hp=100;m.step([{...idle,weapon:a.weapon,...more},idle])}}
 // ticks until `done` holds while doing `more`
 const until=(done,more={},most=600)=>{for(let k=1;k<=most;k++){step(typeof more==='function'?more(k):more);if(done(a))return k}return Infinity}
 return {m,a,step,until}
}
test('drawing, reloading and silencers take the recorded time in both games',()=>{
 for(const [code,action,css,csgo,,full] of timing)for(const [mix,want] of [[0,+css],[1,+csgo]]){
  const near=(ticks,seconds,what)=>assert.ok(Math.abs(ticks-seconds*60)<=1.5,`${code} ${what} at ${mix}: ${ticks/60} s, recorded ${seconds}`)
  if(action==='draw'&&shop[code]?.cap){
   const {a,until}=armed(mix,code),slot=shop[code].slot
   until(()=>true,{knife:true});until(()=>!a.delay,{knife:true})
   near(until(()=>!a.knife&&!a.delay,{weapon:slot}),want,'draw')
  }else if(action==='reload'){
   const {a,until}=armed(mix,code,{ammo:1}),filled=armed(mix,code,{ammo:1})
   until(()=>a.reload,{reload:true});near(until(()=>!a.reload),want,'reload')
   filled.until(()=>filled.a.reload,{reload:true});near(filled.until(()=>filled.a.ammo===shop[code].cap),mix?+full:want,'magazine')
  }else if(action==='silencer'){
   const {m,a,until}=armed(mix,code);m.secondary(0);near(until(()=>a.suppressed[code]),want,'silencer')
  }
 }
})
test('shotguns take the recorded time for one, four and all shells, and can fire in between',()=>{
 const of=(code,action,mix)=>+timing.find(r=>r[0]===code&&r[1]===action)[2+mix]
 for(const code of ['m3super90','xm1014'])for(const mix of [0,1])for(const shells of [1,4,shop[code].cap]){
  const {a,until}=armed(mix,code,{ammo:shop[code].cap-shells}),[start,shell,end]=['start','shell','end'].map(k=>of(code,k,mix))
  until(()=>a.reload,{reload:true});const from=a.ammo
  let k=0;for(let n=1;n<=shells;n++){k+=until(()=>a.ammo===from+n);assert.ok(Math.abs(k-(start+n*shell)*60)<=2+n,`${code} shell ${n} of ${shells} after ${k/60}`)}
  k+=until(()=>!a.reload);assert.ok(Math.abs(k-(start+shells*shell+end)*60)<=2+shells)
 }
 const {a,until}=armed(0,'m3super90',{ammo:0});until(()=>a.ammo===2);const shots=a.shots
 assert.ok(until(()=>a.shots>shots,{fire:true})<4,'fires during a reload')
})
test('knives and grenades follow the recorded timing and damage',()=>{
 const {m,a,step,until}=armed(0,'ak47'),b=m.players[1]
 until(()=>!a.delay&&a.knife,{knife:true});step({knife:true},60)
 let last=null;const gaps=[];for(let k=0;k<120;k++){const n=a.shots;step({knife:true,fire:true});if(a.shots>n){if(last!=null)gaps.push(k-last);last=k}}
 assert.ok(gaps.every(g=>g===24),'a missed slash every .4 s: '+gaps)
 const cut=mix=>{const {m,a,step,until}=armed(mix,'ak47'),b=m.players[1];until(()=>!a.delay&&a.knife,{knife:true});step({knife:true},60)
  const lost=[];for(let k=0;k<130;k++){b.p=a.p.slice();b.p[0]+=40;b.yaw=Math.PI;b.armor=0;b.hp=100;m.step([{f:0,r:0,yaw:0,pitch:0,weapon:0,knife:true,fire:k<70,secondary:k>=100},{f:0,r:0,yaw:Math.PI,pitch:0,weapon:1}]);if(b.hp<100)lost.push(100-b.hp)}return lost}
 assert.deepEqual(cut(0).slice(0,2),[20,15]);assert.equal(cut(0).at(-1),65);assert.deepEqual(cut(1).slice(0,2),[40,25])
 const g=armed(0,'ak47');g.step({},5);g.a.grenades.he=1;g.m.toss(0,'he')
 const out=g.until(()=>g.m.thrown.length);assert.ok(Math.abs(out-(.95+.1)*60)<=1.5,'leaves the hand after '+out/60)
 const shots=g.a.shots;assert.ok(g.until(()=>g.a.shots>shots,k=>({fire:k%2===0}))>=60,'the gun is drawn first')
})
test('scoped rifles fire at the recorded pace through the scope',()=>{
 for(const code of ['aug','sg552'])for(const scoped of [false,true]){
  assert.ok(Math.abs(cycleTicks({scoped,mix:mixture(0)},shop[code])/60-(scoped?.135:.09))<1e-9)
  assert.ok(Math.abs(cycleTicks({scoped,mix:mixture(1)},shop[code])/60-.09)<1e-3)
 }
})
