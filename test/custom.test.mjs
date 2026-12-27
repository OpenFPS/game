// What a mod can change about guns, bullets and time, and that nothing changes without one.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Match} from '../runtime/match.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
import {sandbox} from '../runtime/sandbox.mjs'
import {tickTime,due} from '../runtime/pace.mjs'
import {tune,told} from '../runtime/public/arms.js'
import {shop,gunOf,cycleTicks,reloadTicks,drawTicks,weaponProfile} from '../runtime/public/catalog.js'
import {timeline} from '../runtime/public/timeline.js'
import {worldNow,setTimeScale,timeScale,soundRate} from '../runtime/public/world-clock.js'
const wasm=readFileSync('runtime/public/quickjs.wasm')
const at=[850,2620,97]
const inputs=(m,first={})=>m.players.map((a,k)=>({yaw:a.yaw,pitch:k?0:a.aim??0,f:0,r:0,weapon:0,...k?{}:first}))
// Two players face each other `gap` apart in the open, the first with an AK-47.
function duel(weapons,gap=300,more={},gun='ak47'){
 let api
 const m=new Match(1,0,null,null,x=>{api=x;return {version:1,customObjective:true,lockedLoadout:true,weapons,spawn(a){x.give(a.id,gun)},...more}})
 const [a,b]=m.players
 m.step(inputs(m))
 for(const [p,x] of [[a,at[0]],[b,at[0]+gap]]){p.p.splice(0,6,x,at[1],at[2],0,0,0);p.placedAt=m.frame;p.yaw=0;p.armor=0;p.delay=0;p.accuracy=0}
 a.aim=-Math.atan(18/gap)
 for(let k=0;k<90;k++)m.step(inputs(m))
 return {m,a,b,api}
}
const fire=(m,ticks=1)=>{for(let k=0;k<ticks;k++)m.step(inputs(m,{fire:true}))}
const wait=(m,ticks)=>{for(let k=0;k<ticks;k++)m.step(inputs(m))}
const show=m=>JSON.parse(snapshot(m,['A','B'],[true,true],[0,0]))

test('stats are checked, and wrong ones say what is wrong',()=>{
 assert.equal(tune(undefined),undefined)
 for(const [bad,why] of [
  [5,/must hold/],[[],/must hold/],[{ak48:{}},/Unknown weapon ak48/],[{knife:{damage:5}},/Unknown weapon/],[{ak47:7},/set of stats/],
  [{all:{dmg:1}},/Unknown stat weapons.all.dmg/],[{ak47:{damage:NaN}},/from 0 to 1000/],[{ak47:{damage:'9'}},/from 0/],[{ak47:{magazine:1.5}},/whole number/],
  [{ak47:{rate:0}},/from 10/],[{ak47:{bulletSpeed:20}},/hit at once/],[{ak47:{name:'a\u202eb'}},/plain/],[{ak47:{name:'x'.repeat(25)}},/24/],[{ak47:{auto:1}},/true or false/],
  [{ak47:{constructor:1}},/Unknown stat/],[{constructor:{}},/Unknown weapon/],[JSON.parse('{"__proto__":{"damage":1}}'),/Unknown weapon/]
 ])assert.throws(()=>tune(bad),why,JSON.stringify(bad))
 const guns=tune({all:{damage:10},ak47:{damage:20,name:'Blaster'}})
 assert.equal(guns.ak47.damage,20);assert.equal(guns.m4a1.damage,10);assert.equal(guns.ak47.name,'Blaster')
 assert.equal(shop.ak47.name,'AK-47');assert(Object.isFrozen(guns.ak47))
 // A browser keeps playing whatever its host says.
 assert.equal(told({ak47:{damage:'x'}}),undefined);assert.equal(told({ak47:{damage:5}}),told({ak47:{damage:5}}));assert.equal(told(undefined),undefined)
})
test('without a mod every gun is the one from the catalog',()=>{
 const m=new Match(1,0,null),a=m.players[0]
 assert.equal(m.guns,undefined)
 for(const k of Object.keys(shop))assert.equal(gunOf(a,k),shop[k])
 m.step(inputs(m));const s=show(m)
 for(const k of ['weapons','timeScale','bullets'])assert(!(k in s),k)
 assert.equal(tickTime(m),1000/60);assert.deepEqual([1,2,3,4].map(frame=>due({frame})),[false,true,false,true])
})
test('damage, rate, magazine, reload, draw and price follow the stats',()=>{
 const normal=duel(),half=duel({ak47:{damage:shop.ak47.damage*2}})
 for(const d of [normal,half]){fire(d.m);assert(d.b.hp<100)}
 assert(half.b.hp<normal.b.hp||!half.b.hp)
 const none=duel({all:{damage:0}});fire(none.m,20);assert.equal(none.b.hp,100);assert(none.a.shots>1)
 const quick=duel({ak47:{rate:1200,magazine:5,damage:1,reloadSpeed:2,drawSpeed:2,spread:0}})
 assert.equal(quick.a.ammo,5);const g=gunOf(quick.a,'ak47')
 assert.equal(cycleTicks(quick.a,g),3);assert.equal(weaponProfile(quick.a,g).damage??1,1)
 const stock=normal.a
 assert(Math.abs(reloadTicks('ak47',quick.a)*2-reloadTicks('ak47',stock))<=2);assert(Math.abs(drawTicks('ak47',quick.a)*2-drawTicks('ak47',stock))<=2)
 fire(quick.m,30);assert.equal(quick.a.shots,5);assert.equal(quick.a.ammo,0)
 const semi=duel({ak47:{auto:false,damage:0}});fire(semi.m,60);assert.equal(semi.a.shots,1)
})
test('a slow bullet arrives after its flight, once, and can be dodged',()=>{
 const gap=600,{m,a,b}=duel({ak47:{bulletSpeed:1200,spread:0,recoil:0}},gap)
 fire(m);assert.equal(b.hp,100);assert.equal(m.bullets.length,1)
 const record=show(m).bullets[0];assert.equal(record[1],a.id);assert.equal(record[9],1200)
 let ticks=0;while(b.hp===100&&ticks++<60)wait(m,1)
 assert(Math.abs(ticks-(gap-16)/20)<=2,'took '+ticks);assert.equal(m.bullets,undefined);assert.equal(a.hits,1)
 const hp=b.hp;wait(m,30);assert.equal(b.hp,hp)
 const dodge=duel({ak47:{bulletSpeed:1200,spread:0}},gap);fire(dodge.m);wait(dodge.m,5)
 dodge.b.p[1]+=150;dodge.b.placedAt=dodge.m.frame;wait(dodge.m,60);assert.equal(dodge.b.hp,100)
})
test('slow and instant bullets do the same harm, through the same walls',()=>{
 for(const gun of ['ak47','deagle','m3','awp'])for(const gap of [200,500]){
  const [x,y]=[{damage:15},{damage:15,bulletSpeed:3000}].map(s=>{const d=duel({all:{...s,spread:0}},gap,{},gun);fire(d.m);wait(d.m,30);return d})
  assert(x.b.hp<100,gun);assert.equal(y.b.hp,x.b.hp,gun+' at '+gap)
  assert.equal(y.a.hits,x.a.hits,gun)
 }
 // The same holes in the same places, whatever the speed.
 for(const yaw of [0,.7,1.6,2.4,3.1,4,5.2]){
  const holes=[0,900,20000].map(bulletSpeed=>{
   const {m}=duel({all:{bulletSpeed,spread:0,recoil:0,penetration:3}},4000);m.players[0].yaw=yaw
   m.step(m.players.map((p,k)=>({...inputs(m)[k],yaw:k?0:yaw,fire:!k})));const all=[]
   for(let k=0;k<1100;k++){for(const i of m.impacts)if(!all.some(o=>o[0]===i[0]))all.push(i);if(!m.bullets&&k>2)break;wait(m,1)}
   return all.map(i=>i.slice(4,7).map(v=>Math.round(v)))
  })
  assert.deepEqual(holes[1],holes[0],'yaw '+yaw);assert.deepEqual(holes[2],holes[0],'yaw '+yaw)
 }
})
test('bullets end with the round, stay under their cap, and a mod can stop them',()=>{
 const {m,api}=duel({ak47:{bulletSpeed:100,rate:1800,magazine:500,damage:0,spread:3}},300)
 fire(m,600);assert(m.bullets.length>100&&m.bullets.length<=256)
 const list=api.bullets.list(),{id,from,weapon,at:p,dir,speed}=list[0]
 assert.equal(from,0);assert.equal(weapon,'ak47');assert.equal(speed,100);assert(p.concat(dir).every(Number.isFinite))
 assert.equal(api.bullets.remove(id),true);assert.equal(api.bullets.remove(id),false);assert.equal(api.bullets.list().length,list.length-1)
 assert(show(m).bullets.length<=256)
 api.timeScale(.5);api.finish(0,'Done');assert.equal(m.bullets,undefined)
 m.reset();assert.equal(m.timeScale,undefined)
})
test('time runs slower or faster between ticks, and never changes a result',()=>{
 const run=scale=>{const d=duel({ak47:{bulletSpeed:900}});if(scale)d.api.timeScale(scale);fire(d.m,40);wait(d.m,40);return d}
 const [x,y]=[run(),run(.1)]
 assert.deepEqual(y.m.players.map(p=>[p.p,p.hp,p.ammo]),x.m.players.map(p=>[p.p,p.hp,p.ammo]))
 assert.equal(show(y.m).timeScale,.1);assert.equal(tickTime(y.m),10000/60);assert(due({frame:1,timeScale:.1}));assert(!due({frame:1,timeScale:2}))
 for(const bad of [0,-1,NaN,Infinity,3,'1x',null,undefined])assert.throws(()=>x.api.timeScale(bad),/0\.1 to 2/)
 y.api.timeScale(1);assert.equal(y.m.timeScale,undefined);assert(!('timeScale' in show(y.m)))
})
test('a mod in the sandbox gets all of it, and only what it lists',async()=>{
 const load=(uses,body)=>sandbox(`export const info={name:'T',version:'1.0.0',uses:${JSON.stringify(uses)}}\nexport const createMode=api=>({${body}})`,{wasm,seed:()=>1})
 const play=(mod,ticks=1)=>{const m=new Match(1,0,null,null,mod.createMode);for(let k=0;k<ticks;k++)m.step(inputs(m,{fire:true}));return m}
 const all=await load(['time','rules','damage','weapons'],`weapons:{all:{bulletSpeed:500}},spawn(p){api.give(p.id,'ak47')},
  tick(){if(api.match.frame===70)api.timeScale(.25);const l=api.bullets.list();if(l.length>2)api.bullets.remove(l[0].id)},state:()=>({scale:api.match.timeScale,n:api.bullets.list().length})`)
 const m=play(all,120);assert.equal(m.timeScale,.25);assert.equal(show(m).mod.scale,.25);assert(m.bullets.length>=1&&m.bullets.length<=3)
 for(const [need,body] of [['time','tick(){api.timeScale(.5)}'],['damage','tick(){api.bullets.remove(1)}'],['rules','weapons:{all:{damage:1}}']])
  {const mod=await load([],body);assert.throws(()=>play(mod),RegExp("'"+need+"'"))}
 const wrong=await load(['rules'],'weapons:{all:{damage:-1}}');assert.throws(()=>play(wrong),/weapons.all.damage must be from/)
})
test('the clock on the screen never jumps when time changes its speed',()=>{
 try{
  let last=worldNow(1000)
  for(const [now,scale] of [[1100,.1],[1200,2],[1300,1],[1400,.5]]){
   const before=worldNow(now);setTimeScale(scale,now);assert(Math.abs(worldNow(now)-before)<1e-9);assert(before>=last);last=before
   assert(Math.abs(worldNow(now+50)-before-50*scale)<1e-9)
  }
  for(const bad of [0,NaN,9,'x'])setTimeScale(bad,1500);assert.equal(timeScale(),.5);assert(soundRate()<1&&soundRate()>=.4)
 }finally{setTimeScale(1);assert.equal(soundRate(),1)}
})
test('movement stays smooth on the screen through slow and fast time',()=>{
 for(const scale of [.1,.5,2]){
  const t=timeline();let sent=0,frame=0,world=0,last=-1,now=0,s=1,back=0,most=0
  for(;now<6000;now+=1000/120){
   const next=now>4000?1:now>2000?scale:1
   if(next!==s)s=next
   world+=1000/120*s
   while(sent+1000/60/s<=now){sent+=1000/60/s;frame++;if(s<.75||frame%2===0)t.push({round:1,frame,...s===1?{}:{timeScale:s}},world)}
   if(frame<4)continue
   const r=t.read(world,s),f=r.from.frame+(r.to.frame-r.from.frame)*r.mix
   if(last>=0){if(f<last-1e-6)back++;most=Math.max(most,(f-last)/s)}
   last=f
  }
  assert.equal(back,0,'went back at '+scale);assert(most<3,'jumped '+most+' at '+scale);assert(frame-last<6,'behind '+(frame-last))
 }
})
