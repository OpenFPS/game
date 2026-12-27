// Hostage rescue in Office: leading, following, being hurt, getting home and how a round ends.
import test from 'node:test'
import assert from 'node:assert/strict'
process.env.GAME_MAP='office'
const {Match,map}=await import('../runtime/match.mjs')
const {snapshot}=await import('../runtime/snapshot.mjs')
const {createPhysics}=await import('../runtime/vphysics.mjs')
const still={yaw:0,pitch:0,f:0,r:0},flat=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const put=(m,id,p,yaw=0)=>{const a=m.players[id];a.p.splice(0,6,...p,0,0,0);a.yaw=yaw;return a}
// Player 1 is the Counter-Terrorist, next to the hostages of the first room and facing one.
function start(){
 const m=new Match(1,0,null),[t,ct]=m.players;m.spreadSeed=3
 put(m,0,[-300,-1900,-330]);const h=m.hostages[0]
 put(m,1,[h.p[0]-60,h.p[1],h.p[2]+2],0)
 const run=(n,i={},other={})=>{for(let k=0;k<n&&!m.result;k++)m.step([{...still,...other},{...still,yaw:ct.yaw,...i}])}
 return {m,t,ct,h,run}
}
test('four hostages wait on the floor of their rooms',()=>{
 const {m}=start();assert.equal(m.hostages.length,4)
 for(const h of m.hostages){assert(h.p[6]);assert.equal(h.hp,100)}
 assert.equal(m.time,150*60)
})
test('the use key makes a hostage follow, and stay',()=>{
 const {m,ct,h,run}=start(),cash=ct.cash
 run(1);assert.equal(ct.prompt,'LEAD HOSTAGE')
 run(5,{use:1});assert.equal(h.leader,1);assert.equal(ct.cash,cash+150)
 put(m,1,[1900,560,-158]);run(150);assert(flat(h.p,ct.p)<190,'follows to '+h.p.slice(0,3))
 ct.yaw=Math.atan2(h.p[1]-ct.p[1],h.p[0]-ct.p[0]);run(2);if(flat(h.p,ct.p)<90){run(3,{use:1});assert.equal(h.leader,null)}
 assert.equal(ct.cash,cash+150,'paid once')
})
test('Terrorists cannot lead them',()=>{
 const {m,h}=start();put(m,1,[-1200,-1800,-330]);put(m,0,[h.p[0]-60,h.p[1],h.p[2]+2],0)
 for(let k=0;k<4;k++)m.step([{...still,use:1},still])
 assert.equal(h.leader,null);assert.equal(m.players[0].prompt,'')
})
test('hostages find their way from both rooms to a rescue zone behind a walking leader',()=>{
 for(const k of [0,2]){
  const m=new Match(1,0,null);m.spreadSeed=9;const h=m.hostages[k],ct=put(m,1,[h.p[0]-50,h.p[1],h.p[2]+2]);put(m,0,[675,1000,-158])
  // The bot is the leader. Its opponent stands in a far corner of the yard.
  let left=0,lost=0
  for(let t=0;t<150*60&&!m.hostages.some(h=>h.rescued);t++){m.players[0].hp=100;ct.hp=100;ct.blind=9;m.time=9999;m.step([still,null]);if(h.leader===1)lost=Math.max(lost,flat(h.p,ct.p));left=t}
  assert(m.hostages.some(h=>h.rescued),'somebody is home after '+left+' ticks; '+m.hostages.map(h=>h.p.slice(0,3).map(Math.round)))
  assert(m.saved.by===1)
 }
})
test('hostages come down ledges and over the counters after their leader',()=>{
 const world=createPhysics(map)
 // Out of the windows, off the fire escapes, and through the low openings over both counters.
 for(const [from,to] of [[[-963,650,-172],[-1080,760,-316]],[[-760,887,-172],[-775,1040,-330]],[[-812,-300,-156],[-1050,-112,-329]],[[-350,-162,-156],[-775,150,-364]],[[-812,-300,-156],[-450,150,-156]],[[-825,-200,-156],[-937,525,-360]]]){
  world.reset();const m=new Match(1,0,world),ct=m.players[1];m.spreadSeed=1;m.broken=(1<<map.glass.length)-1
  const two=m.hostages.slice(0,2);two.forEach((h,k)=>{h.p.splice(0,6,from[0]+2*k,from[1],from[2],0,0,0);h.leader=1;h.led=true});m.hostages.slice(2).forEach(h=>h.rescued=1)
  let t=0,there=false
  for(;t<2000&&!there;t++){
   m.time=9999;m.players.forEach(a=>{a.hp=100});m.players[0].p.splice(0,6,1784,734,-158,0,0,0);ct.p.splice(0,6,...to,0,0,0);m.step([still,still])
   there=two.every(h=>flat(h.p,ct.p)<210&&Math.abs(h.p[2]-ct.p[2])<55)
  }
  assert(there,'from '+from+' to '+to+' they are at '+two.map(h=>h.p.slice(0,3).map(Math.round)).join(' and '))
 }
})
test('the round is won once all who live are saved, or lost when the time is up',()=>{
 const zone=map.rescue[0],spot=[(zone[0]+zone[3])/2,(zone[1]+zone[4])/2,zone[2]+3]
 {const {m,ct,run}=start(),cash=ct.cash
  m.hostages.slice(0,3).forEach((h,k)=>{h.leader=1;h.led=true;h.p.splice(0,3,spot[0]+40*k,spot[1],spot[2])});m.hostages[3].hp=0
  run(3);assert.equal(m.result,'CT  /  Hostages rescued');assert(ct.cash>=Math.min(16000,cash+3000))}
 {const {m,run}=start();m.hostages.forEach(h=>{h.hp=0});m.hostages[0].hp=100;m.hostages[0].p.splice(0,3,...spot);run(3);assert.equal(m.result,'','one of four is not enough')}
 {const {m,run}=start();m.time=3;run(5);assert.equal(m.result,'T  /  Hostages not rescued')}
})
test('a hostage can be shot, which costs the shooter',()=>{
 const {m,ct,h,run}=start();ct.cash=2000;put(m,1,[h.p[0]-60,h.p[1],h.p[2]+2],0)
 for(let k=0;k<12&&h.hp;k++){run(1,{fire:1});run(14)}
 assert.equal(h.hp,0);assert.equal(ct.cash,500);assert.equal(m.feed.at(-1).to,h.id)
 assert(m.impacts.every(i=>i.length<=15))
 for(const side of [0,1,undefined])assert.doesNotThrow(()=>snapshot(m,['a','b'],[true,true],[],side))
})
test('an explosion hurts them, and bodies fall',()=>{
 const world=createPhysics(map),m=new Match(1,0,world),h=m.hostages[2];put(m,0,[-300,-1900,-330]);m.players[0].cash=5000
 h.hp=20;m.thrown.push({kind:'he',owner:0,p:[h.p[0]+40,h.p[1],h.p[2]+20],v:[0,0,0],born:m.frame-200,start:m.frame,fuse:1})
 for(let k=0;k<30;k++)m.step([still,still])
 assert.equal(h.hp,0);assert(h.rag?.length>20);assert.equal(m.players[0].cash,3500)
 const s=JSON.parse(snapshot(m,['a','b'],[true,true],[],1));assert.equal(s.hostages[2].hp,0);assert(s.hostages[2].rag)
})
test('Terrorists only see a hostage that was led away when it is in view',()=>{
 const {m,h,run}=start();run(4,{use:1});h.leader=1
 const seen=()=>JSON.parse(snapshot(m,['a','b'],[true,true],[],0)).hostages[0]
 run(3);assert.equal(seen().hidden,true);assert.equal(seen().p,undefined);assert.equal(seen().leader,undefined)
 put(m,0,[h.p[0]-150,h.p[1]-30,h.p[2]+2]);run(3);assert(seen().p)
 assert(JSON.parse(snapshot(m,['a','b'],[true,true],[],1)).hostages[0].leader===1)
})
test('bots rescue hostages, and rounds end every way they can',()=>{
 const ends={};let saved=0
 const m=new Match(5),idle=m.players.map(()=>null);m.spreadSeed=11
 // Bots roll dice. The same dice every time, and time enough for a rescue.
 const chance=Math.random;let seed=1
 Math.random=()=>{seed=Math.imul(seed^seed>>>15,0x2c1b3c6d)+0x9e3779b9|0;return (seed>>>0)/2**32}
 try{for(let t=0;t<30*60*60&&!(saved&&Object.keys(ends).length>1);t++){const was=m.result;m.step(idle);if(m.result&&!was){ends[m.result.split(' · ')[0]]=(ends[m.result.split(' · ')[0]]||0)+1;saved+=m.hostages.filter(h=>h.rescued).length}}}finally{Math.random=chance}
 console.log(ends,'saved',saved);assert(Object.keys(ends).length>=2);assert(saved>0,'bots bring somebody home')
})
