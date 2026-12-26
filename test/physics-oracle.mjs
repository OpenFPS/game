// Deterministic physics trace recorder. Runs one scenario list against a
// physics implementation (the pinned wasm solver or a replacement) and returns
// plain JSON so recorded traces can be compared field by field.
//
// Only the public createPhysics(map) API and the motion helper are used, so the
// recorder never depends on solver internals.
import {readFileSync} from 'node:fs'
const idle={yaw:0,pitch:0,f:0,r:0}
const round=(v,n=6)=>{if(!Number.isFinite(v))return v;const s=10**n;return Math.round(v*s)/s}

function diff(a,b,path,out,limit){
 if(out.length>=limit)return
 if(typeof a==='number'&&typeof b==='number'){
  if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>1e-2)
   out.push({path,then:a,now:b,delta:round(a-b,4)})
  return
 }
 if(a===b)return
 if(a==null||b==null||typeof a!=='object'||typeof b!=='object'){
  out.push({path,then:a,now:b});return
 }
 const keys=new Set([...Object.keys(a),...Object.keys(b)])
 for(const k of keys){
  if(k==='statics'||k==='triangles')continue
  diff(a[k],b[k],path+'.'+k,out,limit)
  if(out.length>=limit)return
 }
}

export function compareTraces(expected,actual,limit=25){
 const d=[]
 diff(expected,actual,'scenario',d,limit)
 return d
}

// Build the same motion simulation the match module uses. The map collision
// tree is copied into the wasm memory exactly as match.mjs does.
export function motionSim(mapFile){
 const file=path=>readFileSync(new URL(path,import.meta.url))
 const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(file('../runtime/public/motion.wasm')))
 const map=JSON.parse(readFileSync(mapFile))
 const tree=file('../runtime/public/'+map.collision)
 new Uint8Array(w.memory.buffer,w.buffer(),tree.length).set(tree)
 w.init(tree.length/4)
 return w
}

export async function recordPhysics({base='../runtime/',ext='mjs',mapFile='../runtime/public/map.json',physics}={}){
 const matchMod=await import(base+'match.'+ext)
 const {Match,map}=matchMod
 const createPhysics=physics??(await import(base+'vphysics.'+ext)).createPhysics
 const {joints}=await import(base+'hitpose.'+ext)
 const world=createPhysics(map)
 const w=motionSim(mapFile)
 const fresh=()=>new Match(1,0,world)
 const out={}

 // 1. Prop bodies: impulse an archive barrel along X, record position each tick.
 {
  const m=fresh()
  const [id,x,y,z]=world.heavy.find(([pid])=>map.props[pid][0].includes('barrel'))
  world.tick(m)
  world.strike(id,[x,y,z+20],[1,0,.3],2000)
  const frames=[]
  for(let j=0;j<40;j++){m.step([{...idle},idle]);const d=m.debris[id];frames.push(d?[round(d[0],3),round(d[1],3),round(d[2],3)]:null)}
  out.barrel={id,frames}
 }
 // 2. Grenade: throw horizontally, step and record position and velocity.
 {
  const m=fresh()
  const a=m.players[0],start=a.p.slice(0,3)
  const g={p:[start[0],start[1],start[2]+62],v:[120,0,0],fuse:40,owner:0,kind:'he',born:0}
  m.thrown.push(g)
  const frames=[]
  for(let j=0;j<40;j++){m.step([{...idle},idle]);frames.push([round(g.p[0],2),round(g.p[1],2),round(g.p[2],2),round(g.v[0],2),round(g.v[1],2),round(g.v[2],2)])}
  out.grenade={start,frames}
 }
 // 3. Thrown weapon: drop an AK with toss and record the resting pose.
 {
  const m=fresh()
  const a=m.players[0]
  const item={p:a.p.slice(),code:'ak47',toss:true,owner:0,at:0,id:1,yaw:a.yaw}
  m.drops.push(item)
  world.drop(item,a)
  const frames=[]
  for(let j=0;j<60;j++){m.step([{...idle},idle]);frames.push([round(item.p[0],2),round(item.p[1],2),round(item.p[2],2),round(item.angles?.[0]??0,3),round(item.angles?.[1]??0,3),round(item.angles?.[2]??0,3)])}
  out.weapon={frames}
 }
 // 4. Ragdoll: drop a player and record joint positions for 150 ticks.
 {
  const m=fresh()
  const a=m.players[0]
  const pose=joints(a,m.frame,w)
  world.fall(a,pose,[1,0],w,{dir:[1,0,0],force:24000,region:'chest'})
  const frames=[]
  for(let j=0;j<150;j++){m.step([{...idle},idle]);frames.push(a.rag?.map(v=>round(v,2))??null)}
  out.ragdoll={frames}
 }
 // 5. Round reset: impulse then reset and ensure the debris and bodies clear.
 {
  const m=fresh()
  const [id,x,y,z]=world.heavy.find(([pid])=>map.props[pid][0].includes('barrel'))
  world.tick(m)
  world.strike(id,[x,y,z+20],[1,0,.3],2000)
  for(let j=0;j<5;j++)m.step([{...idle},idle])
  const had=!!m.debris[id]
  m.reset();world.tick(m)
  out.reset={had,cleared:!m.debris[id],drops:m.drops.length,thrown:m.thrown.length}
 }
 out.stats=[world.statics,world.triangles]
 return out
}
