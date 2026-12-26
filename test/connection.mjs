// One player on a simulated connection, for the tests and bench/connection.mjs.
import {readFileSync} from 'node:fs'
import {Match,map} from '../runtime/match.mjs'
import {intent,consumeInput} from '../runtime/input.mjs'
import {advance} from '../runtime/public/movement.js'
export const engine=()=>{
 const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../runtime/public/motion.wasm',import.meta.url))))
 const h=readFileSync(new URL('../runtime/public/'+map.collision,import.meta.url))
 new Uint8Array(w.memory.buffer,w.buffer(),h.length).set(h);w.init(h.length/4)
 return w
}
export const still=()=>({f:0,r:0,yaw:0,pitch:0,weapon:0})
// A player and a server on two clocks, with an uneven wire between them. `loss` is the share of
// packets that vanish. A WebSocket (`ordered`) sends them again and holds back all that follow
// until they arrive. WebRTC does without.
export function play({delay,jitter,loss=0,ordered=true,seconds=12}){
 let seed=7
 // Between -1 and 1.
 const chance=()=>(seed=Math.imul(seed,48271)%2147483647)/2147483647
 const m=new Match(1,0,null),s={seq:0,rtt:2*delay},w=engine(),p=new Float32Array(w.memory.buffer,w.actor(),16)
 const wires=[[],[]],due=[0,0],moved=[];let seq=0,pending=[],state
 const post=(k,now,x)=>{
  let at=now+delay+chance()*jitter
  // Noticed after about a round trip, then sent again, which can fail too.
  while(loss&&Math.abs(chance())<loss){if(!ordered)return;at+=2*delay+jitter+20}
  due[k]=Math.max(due[k],at);wires[k].push([due[k],x])
 }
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
