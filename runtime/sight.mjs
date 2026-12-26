// Which enemies a side can see or hear. The rest are left out of what its browsers receive, so
// that a changed browser cannot show them through walls.
import {readFileSync} from 'node:fs'
import {map} from './match.mjs'
const read=name=>readFileSync(new URL(name,import.meta.url))
// Only large solids hide a player. Crates, cars, plants and railings leave gaps, so they never do.
const large=120
const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(read('public/motion.wasm')))
{
 const bytes=read('public/'+map.collision),tree=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4)
 const data=new Float32Array(w.memory.buffer,w.buffer(),tree.length)
 data.set(tree);w.init(data.length)
 for(let i=data[0];i<data.length;i+=8){
  const k=data[i+7]
  if(k<=0||data[k+1]>0)continue
  const [,wide]=[0,1,2].map(j=>data[i+3+j]-data[i+j]).sort((a,b)=>a-b)
  if(wide<large)data[k+1]=65536
 }
}
// Look this far ahead (seconds) and this far around the corner, so that nobody appears late.
const ahead=.25,aside=40
// How long someone stays known after going out of view, and how far steps carry. In ticks and units.
const linger=30,earshot=1100
const clear=(a,b)=>w.trace(...a,b[0]-a[0],b[1]-a[1],b[2]-a[2],0)===1
// Where a player could look from or be seen at. A step into a wall stays on this side of it.
function reach(p,x,y,z){
 const from=[p[0],p[1],p[2]+z],f=w.trace(...from,x,y,0,0)
 const t=f===1?1:Math.max(0,f-2/Math.max(2,Math.hypot(x,y)))
 return [from[0]+x*t,from[1]+y*t,from[2]]
}
function views(p,q){
 const dx=q[0]-p[0],dy=q[1]-p[1],far=Math.hypot(dx,dy)||1,x=-dy/far*aside,y=dx/far*aside
 const u=p[3]*ahead,v=p[4]*ahead,eye=p[7]-8,rise=Math.max(0,p[5]*ahead)
 return [reach(p,0,0,eye),reach(p,u,v,eye+rise),reach(p,x+u,y+v,eye),reach(p,-x+u,-y+v,eye)]
}
function marks(p,q){
 const dx=q[0]-p[0],dy=q[1]-p[1],far=Math.hypot(dx,dy)||1,x=-dy/far*20,y=dx/far*20
 const u=p[3]*ahead,v=p[4]*ahead,top=p[7]+2
 return [[0,0,top],[u,v,top],[x,y,40],[-x,-y,40],[x+u,y+v,40],[-x+u,-y+v,40],[0,0,8],[u,v,8]].map(([a,b,c])=>reach(p,a,b,c))
}
const inSight=(a,b)=>{const from=views(a,b),to=marks(b,a);return from.some(e=>to.some(t=>clear(e,t)))}
function audible(match,e,ears){
 const {frame}=match
 if(frame-e.fired<40||frame-e.hurtFrame<40)return true
 const busy=!e.p[6]||Math.hypot(e.p[3],e.p[4])>90||e.reload||e.attach||e.throwDelay||e.prime||e.progress||e.delay
 return busy&&ears.some(a=>Math.hypot(...[0,1,2].map(j=>a.p[j]-e.p[j]))<earshot)
}
const memory=new WeakMap()
// The enemies `team` may know about: since when each has been in view, and the dropped bomb.
export function known(match,team){
 // Modes of their own may want everyone on show.
 if(match.range||match.mode||match.result)return null
 let sides=memory.get(match)
 if(sides?.round!==match.round)memory.set(match,sides={round:match.round,last:[{},{}],since:[{},{}],at:[-1,-1],bomb:[true,true]})
 if(sides.at[team]===match.frame)return sides
 sides.at[team]=match.frame
 const ears=match.players.filter(a=>a.hp&&a.team===team),last=sides.last[team],since=sides.since[team],{frame}=match
 for(const e of match.players){
  if(e.team===team)continue
  // Look again now and then while someone stays in view, and every time while they do not.
  const kept=frame-last[e.id]<linger
  if(kept&&(frame/2+e.id)%4>=1)continue
  if(!e.hp||audible(match,e,ears)||ears.some(a=>inSight(a.p,e.p)))last[e.id]=frame
  if(!(frame-last[e.id]<linger))delete since[e.id]
  else since[e.id]??=frame
 }
 // A dropped bomb is only a surprise to the side that has not come across it.
 const b=match.looseBomb
 sides.bomb[team]=!b||ears.some(a=>views(a.p,b).some(e=>clear(e,[b[0],b[1],b[2]+6])))
 return sides
}
