// Wall and prop-to-prop collision scenarios, comparable between engines.
// A weapon thrown at a wall, a barrel driven at a wall, and a barrel that
// should move another barrel it hits.
const idle={yaw:0,pitch:0,f:0,r:0,weapon:1}

export async function collisionProbe({base,ext='mjs'}){
 const fs=await import('node:fs')
 const dir=base.startsWith('file:')?new URL(base).pathname:base
 const {map,Match}=await import(base+'match.'+ext)
 const {createPhysics}=await import(base+'vphysics.'+ext)
 const {exports:W}=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(dir+'public/motion.wasm')))
 const data=fs.readFileSync(dir+'public/'+map.collision)
 new Uint8Array(W.memory.buffer,W.buffer(),data.length).set(data);W.init(data.length/4)
 const out={}
 // 1. weapon thrown at the south wall from just in front of it
 {
  const w=createPhysics(map),m=new Match(1,0,w)
  const a=m.players[0]
  a.p[1]=-930;a.yaw=-Math.PI/2;a.pitch=0
  const item={p:a.p.slice(),code:'ak47',toss:true,owner:0,at:0,id:1,yaw:a.yaw}
  m.drops.push(item);w.drop(item,a)
  let minY=Infinity
  for(let i=0;i<60;i++){m.step([{...idle},idle]);minY=Math.min(minY,item.p[1])}
  out.weaponWall={minY:+minY.toFixed(1),through:minY<-955.6}
 }
 // 2. barrel driven south at the wall
 {
  const w=createPhysics(map),m=new Match(1,0,w)
  const [id,x,y,z]=w.heavy.find(([pid])=>map.props[pid][0].includes('barrel'))
  w.tick(m)
  w.strike(id,[x,y,z+20],[0,-1,.05],2400)
  let minY=Infinity
  for(let i=0;i<120;i++){m.step([{...idle},idle]);const o=m.debris[id];if(o)minY=Math.min(minY,o[1])}
  out.barrelWall={minY:+minY.toFixed(1),through:minY<2650}
 }
 // 3. barrel fired at a neighbouring barrel: does the target move?
 {
  const w=createPhysics(map),m=new Match(1,0,w)
  const bs=w.heavy.filter(([id])=>map.props[id][0].includes('barrel'))
  let pair=null
  for(let i=0;i<bs.length&&!pair;i++)for(let j=i+1;j<bs.length;j++){
   const d=Math.hypot(bs[i][1]-bs[j][1],bs[i][2]-bs[j][2])
   if(d>25&&d<80){pair=[bs[i],bs[j]];break}
  }
  const [A,B]=pair
  w.tick(m)
  const dx=B[1]-A[1],dy=B[2]-A[2],l=Math.hypot(dx,dy)
  w.strike(A[0],[A[1],A[2],A[3]+20],[dx/l,dy/l,0],20000)
  let movedB=0
  for(let i=0;i<60;i++){m.step([{...idle},idle]);const o=m.debris[B[0]];if(o)movedB=Math.max(movedB,Math.hypot(o[0]-B[1],o[1]-B[2]))}
  out.barrelPair={movedB:+movedB.toFixed(1),a:A[0],b:B[0]}
 }
 return out
}
