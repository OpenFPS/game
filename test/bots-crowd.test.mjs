// Bots get past each other, past people and past what stands in their way.
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {steer,skirt,meeting} from '../runtime/crowd.mjs'
const run=(map,script)=>new Promise((done,fail)=>execFile(process.execPath,['--input-type=module','-e',script],{cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,GAME_MAP:map}},(e,out,err)=>e?fail(Error(err)):done(JSON.parse(out))))
// A jam is a bot that wants to walk and has got nowhere in a second, with somebody right next to it.
const jams=`import {Match,map} from './runtime/match.mjs';import {safeWorld} from './runtime/vphysics.mjs'
let walk=0,jam=0,longest=0,rounds=0
for(const seed of [977,1954]){const m=new Match(5,60,safeWorld(map));m.spreadSeed=seed
 for(let r=0,st;m.round<=6;){if(m.round!==r){r=m.round;rounds++;st=m.players.map(()=>({at:[],run:0}))}
  m.step(m.players.map(()=>null));if(m.frame<m.freeze||m.result)continue
  for(const a of m.players){const s=st[a.id];if(!a.hp||!a.probe){s.at=[];s.run=0;continue}
   s.at.push(a.p.slice(0,2));if(s.at.length<60)continue
   const o=s.at.shift();walk++
   if(Math.hypot(a.p[0]-o[0],a.p[1]-o[1])<30&&m.players.some(b=>b!==a&&b.hp&&Math.hypot(b.p[0]-a.p[0],b.p[1]-a.p[1])<60)){jam++;longest=Math.max(longest,++s.run)}else s.run=0}}}
console.log(JSON.stringify({share:jam/walk,longest:longest/60+1,rounds}))`
for(const map of ['dust2','office'])test('bots do not hold each other up: '+map,{concurrency:true},async()=>{
 const {share,longest,rounds}=await run(map,jams)
 assert(rounds>=12)
 // Before they looked ahead this was 2.6% on Dust II and 4% in Office, for up to 12 seconds.
 assert(share<.01,'held up for '+(100*share).toFixed(2)+'% of their way');assert(longest<6,'one stood for '+longest.toFixed(1)+' s')
})
test('a bot in a doorway makes way for a person',async()=>{
 const at=await run('office',`import {Match} from './runtime/match.mjs'
 const out=[];for(const from of [250,470]){const m=new Match(5,0);m.spreadSeed=5;const [a,,b]=m.players
 for(const c of m.players)if(c!==a&&c!==b)c.hp=0
 m.players[1].hp=100;m.players[1].p.splice(0,3,-1100,-1800,-330);a.p.splice(0,6,1205,from,-160,0,0,0);b.p.splice(0,6,1205,372,-160,0,0,0)
 for(let t=0;t<90;t++){a.hp=b.hp=100;m.time=5000;m.step(m.players.map(q=>q===a?{yaw:Math.sign(372-from)*Math.PI/2,pitch:0,f:1,r:0,weapon:0}:null))}
 out.push((a.p[1]-372)*Math.sign(372-from))}console.log(JSON.stringify(out))`)
 for(const past of at)assert(past>60,'only got to '+past)
})
// Open floor, and a corridor just wider than one body.
const open=()=>1,corridor=(x,y,z,dx,dy)=>dy?Math.max(0,Math.min(1,(4-Math.sign(dy)*y)/Math.abs(dy))):1
const body=(id,x,y,way)=>({id,team:0,hp:100,p:[x,y,0,Math.cos(way)*220,Math.sin(way)*220,0,1,72]})
function meet(trace,ticks){
 const a=body(0,-120,0,0),b=body(1,120,0,Math.PI),s={frame:0,players:[a,b]},ways=[[a,0],[b,Math.PI]]
 for(;s.frame<ticks;s.frame++)for(const [q,way] of ways){
  const h=steer(q,s,way,{trace:(...v)=>v[5]?.5:trace(...v),bot:()=>true}),o=q===a?b:a
  for(const [j,v] of [[0,h==null?0:Math.cos(h)*220],[1,h==null?0:Math.sin(h)*220]]){
   const to=q.p[j]+v/60,other=1-j
   const bumps=Math.abs(to-o.p[j])<32&&Math.abs(q.p[other]-o.p[other])<32,wall=j&&trace===corridor&&Math.abs(to)>4
   if(bumps||wall)q.p[3+j]=0;else{q.p[j]=to;q.p[3+j]=v}
  }
 }
 return [a.p,b.p]
}
test('two who meet in the open pass each other',()=>{const [a,b]=meet(open,90);assert(a[0]>100&&b[0]<-100,a[0]+' '+b[0])})
test('where only one fits, one of them backs out',()=>{const [a]=meet(corridor,120);assert(a[0]>120,'got to '+a[0])})
test('somebody walking away is not in the way, somebody close is',()=>{
 assert.equal(meeting([0,0],220,0,[60,0,0,220,0]),.65);assert(meeting([0,0],220,0,[60,0,0,0,0])<.2)
 assert.equal(meeting([0,0],-220,0,[20,0,0,0,0]),.65)
})
test('caught on a door frame, a bot steps aside to the free way',()=>{
 // Only from y=8 on is the way ahead free.
 const frame=(x,y,z,dx,dy)=>dx>0&&y<8?0:1,a={id:0,side:1,p:[0,0,0,0,0,0,1,72]},s={frame:0}
 let h;for(;s.frame<9;s.frame++)h=skirt(a,s,0,frame)
 assert(Math.abs(h-Math.PI/2)<1e-6);assert(!a.hop)
})
