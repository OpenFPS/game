import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Match,map} from '../runtime/match.mjs'
import {intent,consumeInput} from '../runtime/input.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
import {known} from '../runtime/sight.mjs'
import {advance} from '../runtime/public/movement.js'
import {trigger} from '../runtime/public/shots.js'
import {shop} from '../runtime/public/catalog.js'
import {mixture} from '../runtime/public/mix.js'

const engine=()=>{
 const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../runtime/public/motion.wasm',import.meta.url))))
 const h=readFileSync(new URL('../runtime/public/'+map.collision,import.meta.url))
 new Uint8Array(w.memory.buffer,w.buffer(),h.length).set(h);w.init(h.length/4)
 return w
}
const still=()=>({f:0,r:0,yaw:0,pitch:0,weapon:0})
// A player and a server on two clocks, with an uneven wire between them.
function play({delay,jitter,seconds=12}){
 let seed=7;const chance=()=>(seed=Math.imul(seed,48271)%2147483647)/2147483647
 const m=new Match(1,0,null),s={seq:0,rtt:2*delay},w=engine(),p=new Float32Array(w.memory.buffer,w.actor(),16)
 const wires=[[],[]],due=[0,0],moved=[];let seq=0,pending=[],state
 const post=(k,now,x)=>{due[k]=Math.max(due[k],now+delay+chance()*jitter);wires[k].push([due[k],x])}
 for(let tick=0;tick<seconds*60;tick++){
  const now=tick*1000/60
  while(wires[1][0]?.[0]<=now+5){
   const before=[...p.slice(0,3)];state=wires[1].shift()[1]
   p.set(state.p);pending=pending.filter(i=>i.seq>state.ack)
   for(const i of pending)advance(w,i,state.me,state.all,undefined)
   if(tick>180)moved.push(Math.hypot(...before.map((v,j)=>v-p[j])))
  }
  if(state){
   const k=tick%200,i={...still(),yaw:tick*.03,f:k<150?1:-1,r:tick%50<25?1:-1,jump:k===80,knife:true,seq:++seq,round:m.round}
   pending.push(i);advance(w,i,state.me,state.all,undefined);post(0,now+5,i)
  }
  while(wires[0][0]?.[0]<=now)intent(wires[0].shift()[1],s,m.round,now)
  for(const a of m.players)a.hp=100
  m.time=9999
  m.step([consumeInput(s,m.players[0],m.round,now),still()])
  const [a]=m.players
  if(m.frame%2===0)post(1,now,{p:[...a.p],ack:s.done||0,me:{...a,p:[...a.p]},all:m.players.map(b=>({id:b.id,hp:b.hp,team:b.team,p:[...b.p]}))})
 }
 return moved.filter(x=>x>.05).length/moved.length
}
test('an uneven connection hardly ever moves you from where you put yourself',()=>{
 assert.ok(play({delay:5,jitter:2})<.03);assert.ok(play({delay:22,jitter:16})<.03);assert.ok(play({delay:35,jitter:30})<.12)
})
test('commands are played once each and in order, and a backlog is caught up',()=>{
 const s={seq:0},me={yaw:0,weapon:0},send=(seq,now,more={})=>intent({seq,round:1,yaw:seq/100,...more},s,1,now)
 send(1,0);send(2,1);send(2,1);send(1,1)
 assert.deepEqual([0,1].map(()=>{consumeInput(s,me,1,2);return s.done}),[1,2])
 for(let k=0;k<4;k++)consumeInput(s,me,1,20+k)
 for(let k=3;k<=20;k++)send(k,90,{fire:k===5})
 const next=consumeInput(s,me,1,91)
 assert.ok(s.done>=17,'the wait is over at once: '+s.done);assert.equal(next.fire,true,'a click in the backlog still counts')
 assert.ok(s.queue.length<=3)
 // One spare command that is never needed is given up again.
 for(let k=21;k<1500;k++){send(k,100+k*16);consumeInput(s,me,1,100+k*16)}
 assert.equal(s.queue.length,0)
 consumeInput(s,me,1,1e6);assert.equal(consumeInput(s,me,1,1e6).f,0,'a player who went quiet stands still')
 send(1500,1e6);assert.equal(consumeInput(s,me,2,1e6).f,0,'nothing carries over into the next round')
})
test('your own shots are known at once, and exactly as many as the server fires',()=>{
 for(const [mix,burst,old] of [[0],[.5],[1],[.5,true],[.5,false,true]])for(const gun of Object.values(shop).filter(g=>g.cap&&g.slot<2&&(!burst||['famas','glock18'].includes(g.id)))){
  const m=new Match(1,0,null,null,()=>({version:1,mix})),[a,b]=m.players,seen=trigger(),pending=[]
  a.loadout[gun.slot]=gun.id;a.weapon=gun.slot;a.ammo=gun.cap;a.reserve=0;a.delay=20;if(burst)a.modes[gun.id]=true
  let heard=0,before=0,last=0
  for(let k=0;k<420;k++){
   a.hp=b.hp=100;m.time=9999
   // Sprays, taps faster than the gun, and pauses.
   const fire=k<150||k>200&&k<320&&k%5<2||k>330&&k%23<9
   const i={...still(),weapon:gun.slot,fire,zoom:k>60&&k<260,seq:k,round:m.round}
   pending.push(i);seen.step(i);if(seen.next())heard++
   if(k<8)continue
   // The server is eight ticks behind.
   m.step([pending[k-8],still()])
   if(m.frame%2)continue
   const sent=JSON.parse(snapshot(m,[],[],[],0)).players[0]
   // As in game.js: news from the server plays what was not known yet.
   if(sent.shots>last&&sent.shots>seen.heard)heard+=sent.shots-Math.max(last,seen.heard)
   last=sent.shots;seen.sync({...sent,wait:old?undefined:sent.wait,mix:mixture(mix)},true);seen.told()
   for(const j of pending.slice(k-7,k+1))seen.step(j)
   seen.settle();if(seen.next())heard++
  }
  before=a.shots
  for(let k=420;k<428;k++)m.step([pending[k-8],still()])
  // An old server only tells of shots once it has fired them.
  if(old)assert.equal(heard,last,gun.id+' with an old server')
  else assert.ok(Math.abs(heard-a.shots)<=1&&before>0,`${gun.id} at ${mix}${burst?' burst':''}: heard ${heard}, fired ${a.shots}`)
 }
})
test('a side is told of every enemy it could see, in good time, and of no others',()=>{
 const m=new Match(5,30,null),w=engine(),names=m.players.map(()=>''),views=[{},{}]
 let hidden=0,total=0,soon=0,came=0
 m.spreadSeed=5
 for(let k=0;k<60*75;k++){
  m.step(m.players.map(()=>null))
  if(m.frame%2||m.result||!m.frame)continue
  for(const team of [0,1]){
   const seen=known(m,team),sent=JSON.parse(snapshot(m,names,names,names,team))
   for(const e of m.players){
    const got=sent.players[e.id]
    if(e.team===team){assert.ok(!got.hidden);continue}
    assert.ok(!got.cash&&!got.wait,'money stays private')
    if(!e.hp)continue
    total++
    const since=seen.since[team][e.id],plain=m.players.some(a=>a.team===team&&a.hp&&[4,24,44,e.p[7]-2].some(z=>{
     const o=[a.p[0],a.p[1],a.p[2]+a.p[7]-8],q=[e.p[0],e.p[1],e.p[2]+z]
     return w.trace(...o,q[0]-o[0],q[1]-o[1],q[2]-o[2],0)===1}))
    if(since==null){
     hidden++;assert.ok(!plain,'hidden in plain sight at frame '+m.frame)
     assert.ok(got.hidden&&got.p[2]===-5000&&!got.fired);assert.notEqual(sent.carrier,team?e.id:-1)
    }
    if(plain&&!views[team][e.id]){came++;if(m.frame-since>=6)soon++}
    views[team][e.id]=plain
   }
  }
 }
 assert.ok(hidden>total*.4,'hidden '+hidden+' of '+total)
 assert.ok(came>10&&soon>=came*.9,`${soon} of ${came} were known a tenth of a second before`)
})
test('spectators of a finished round, solo play and custom modes see everyone',()=>{
 const m=new Match(1,0,null),all=JSON.parse(snapshot(m,[],[],[]))
 assert.ok(all.players.every(a=>!a.hidden));assert.ok(all.players[1].cash!=null)
 m.result='T';assert.ok(JSON.parse(snapshot(m,[],[],[],0)).players.every(a=>!a.hidden))
 const own=new Match(1,0,null,null,()=>({version:1}));own.step([still(),still()])
 assert.ok(JSON.parse(snapshot(own,[],[],[],0)).players.every(a=>!a.hidden))
})
