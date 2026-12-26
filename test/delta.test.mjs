import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Match,map} from '../runtime/match.mjs'
import {safeWorld} from '../runtime/vphysics.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
import {diff,patch,copy,same,sender,receiver} from '../runtime/public/delta.js'
const wire=v=>JSON.parse(JSON.stringify(v))
let seed=11
const chance=()=>(seed=Math.imul(seed,48271)%2147483647,Math.abs(seed)/2147483647)
test('any two values: the earlier and the change make the later',()=>{
 const pick=(...v)=>v[Math.floor(chance()*v.length)]
 const value=depth=>depth&&chance()<.6?chance()<.5?Array.from({length:Math.floor(chance()*6)},()=>value(depth-1)):
  Object.fromEntries(Array.from({length:Math.floor(chance()*5)},()=>[pick('a','b','p','0','7','length','constructor'),value(depth-1)])):
  pick(0,1,-1.5,Math.fround(chance()*4000-2000),Math.fround(chance()*1e-6),chance(),[Math.fround(chance()*3e5),7],null,true,false,'','x',{},[])
 for(let k=0;k<20000;k++){
  const a={v:value(4)},b=chance()<.3?copy(a):{v:value(4)}
  if(chance()<.3&&Array.isArray(a.v))b.v=[...a.v.slice(Math.floor(chance()*3)),value(2)]
  const before=JSON.stringify(a),d=diff(a,b)
  assert.deepStrictEqual(patch(a,wire(d)),b)
  assert.equal(JSON.stringify(a),before)
  assert.equal(same(a,b),JSON.stringify(d)==='[]')
 }
})
test('a whole match arrives as it was sent, with updates lost, late and out of order',()=>{
 const m=new Match(5,180,safeWorld(map)),updates=sender(),sides=[0,1]
 // One player each on a good, a poor and a dreadful connection, and one who falls silent for a while.
 const players=sides.flatMap(side=>[[0,2],[.1,6],[.5,20],[0,2]].map(([loss,delay],k)=>({side,loss,delay,silent:k===3,r:receiver(),got:0,down:[],up:[],read:0})))
 let whole=0,small=0,rounds=0
 for(let n=1;n<=3500;n++){
  m.step(m.players.map(()=>null));m.step(m.players.map(()=>null));rounds=m.round
  updates.next();assert.equal(updates.latest,n)
  const text=sides.map(side=>snapshot(m,m.players.map(p=>'P'+p.id),m.players.map(()=>true),m.players.map(()=>n),side))
  for(const c of players){
   if(!(c.silent&&n%400>300)){
    const sent=updates.wire(c.side,text[c.side],c.got)
    whole+=text[c.side].length;small+=sent.length
    if(chance()>=c.loss)c.down.push([n+Math.ceil(chance()*c.delay),sent,text[c.side]])
   }
   for(const [,data,truth] of c.down.filter(x=>x[0]<=n)){
    const s=c.r.read(JSON.parse(data))
    if(!s)continue
    assert.deepStrictEqual(s,JSON.parse(truth))
    // The game may do as it likes with it.
    s.players.length=0;s.score[0]=99
    c.read++
    if(chance()>=c.loss)c.up.push([n+Math.ceil(chance()*c.delay),c.r.newest])
   }
   c.down=c.down.filter(x=>x[0]>n)
   for(const [at,got] of c.up)if(at<=n)c.got=Math.max(c.got,got)
   c.up=c.up.filter(x=>x[0]>n)
  }
 }
 assert(rounds>1)
 for(const c of players)assert(c.read>(c.loss===.5?300:c.loss?1200:2000),'read '+c.read)
 assert(small<whole/3,small+' of '+whole)
})
test('a player who confirms nothing, or nonsense, gets everything',()=>{
 const updates=sender(),r=receiver()
 for(let n=1;n<200;n++){
  updates.next()
  const text=JSON.stringify({frame:n,a:[n]})
  for(const got of [undefined,0,-1,n,n+5,1.5,'1',n>70?1:0])assert.deepStrictEqual(JSON.parse(updates.wire(0,text,got)),{n,f:JSON.parse(text)})
  assert.deepStrictEqual(r.read(JSON.parse(updates.wire(0,text,r.newest))),JSON.parse(text))
 }
 assert.equal(r.read({n:300,b:5,d:[]}),undefined);assert.equal(r.read({n:3,f:{}}),undefined);assert.equal(r.newest,199)
 r.clear();assert.equal(r.newest,0)
})
