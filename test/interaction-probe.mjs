const idle={yaw:0,pitch:0,f:0,r:0,weapon:1}
export async function interactionProbe({base,ext='mjs'}){
 const fs=await import('node:fs')
 const baseDir=base.startsWith('file:')?new URL(base).pathname:base
 const {Match,map}=await import(base+'match.'+ext)
 const {createPhysics}=await import(base+'vphysics.'+ext)
 const {drop}=await import(base+'equipment.'+ext)
 const {exports:W}=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(baseDir+'public/motion.wasm')))
 const data=fs.readFileSync(baseDir+'public/'+map.collision)
 new Uint8Array(W.memory.buffer,W.buffer(),data.length).set(data)
 W.init(data.length/4)
 const out={}
 const mk=()=>{const w=createPhysics(map);return {w,m:new Match(1,0,w)}}
 // 1. barrel driven into the wall with repeated hits
 {
  const {w,m}=mk()
  const [id,x,y,z]=w.heavy.find(([pid])=>map.props[pid][0].includes('barrel'))
  w.tick(m)
  for(let k=0;k<6;k++){w.strike(id,[x+k*3,y,z+20],[1,0,0],2400);for(let i=0;i<10;i++)m.step([{...idle},idle])}
  let finite=true,pos=null
  for(let i=0;i<120;i++){m.step([{...idle},idle]);const o=m.debris[id];if(o)pos=o.slice(0,3).map(v=>+v.toFixed(1));if(o&&!o.slice(0,3).every(Number.isFinite))finite=false}
  out.barrelWall={pos,finite}
 }
 // 2. blast an HE next to a barrel
 {
  const {w,m}=mk()
  const [id,x,y,z]=w.heavy.find(([pid])=>map.props[pid][0].includes('barrel'))
  w.tick(m)
  w.blast([x+30,y,z+20],W)
  for(let i=0;i<60;i++)m.step([{...idle},idle])
  out.blast=(m.debris[id]||[]).slice(0,3).map(v=>+v.toFixed(1))
 }
 // 3. several barrels pushed into each other
 {
  const {w,m}=mk()
  const ids=w.heavy.filter(([id])=>map.props[id][0].includes('barrel')).slice(0,4)
  w.tick(m)
  for(const [id,x,y,z] of ids)w.strike(id,[x,y,z+20],[0,1,0],2400)
  let finite=true
  for(let i=0;i<120;i++){m.step([{...idle},idle]);for(const [id] of ids){const o=m.debris[id];if(o&&!o.slice(0,3).every(Number.isFinite))finite=false}}
  out.multiBarrel={finite,count:ids.length}
 }
 // 4. walking into a barrel
 {
  const {w,m}=mk()
  const [id,x,y,z]=w.heavy.find(([pid])=>map.props[pid][0].includes('barrel'))
  const a=m.players[0]
  a.p[0]=x-30;a.p[1]=y;a.p[2]=z+10;a.yaw=0
  w.tick(m)
  let moved=false
  for(let i=0;i<60;i++){m.step([{...idle,f:1},idle]);const o=m.debris[id];if(o&&Math.abs(o[0]-x)>1)moved=true}
  out.pushBarrel=moved
 }
 // 5. dropped weapon pickup
 {
  const {w,m}=mk()
  const a=m.players[0]
  w.tick(m)
  drop(m,w,a,'ak47')
  for(let i=0;i<30;i++)m.step([{...idle},idle])
  const before=m.drops.length
  const item=m.drops[0]
  if(item){a.yaw=Math.atan2(item.p[1]-a.p[1],item.p[0]-a.p[0])}
  for(let i=0;i<60;i++)m.step([{...idle,f:1},idle])
  out.pickup={dropped:before,remaining:m.drops.length}
 }
 // 6. grenade lands and settles
 {
  const {w,m}=mk()
  const a=m.players[0],s=a.p.slice(0,3)
  const g={p:[s[0],s[1],s[2]+62],v:[120,0,0],fuse:400,owner:0,kind:'he'}
  m.thrown.push(g)
  for(let i=0;i<300;i++)m.step([{...idle},idle])
  out.grenadeLand={p:g.p.map(v=>+v.toFixed(1)),v:g.v.map(v=>+v.toFixed(1))}
 }
 return out
}
