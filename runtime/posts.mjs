// Finds places for bots to hold. A map only names an area, and the walking mesh has the rest: every spot there where
// somebody can stand, with something at their back, and the ways worth watching from it.
const around=Array.from({length:16},(_,k)=>[Math.cos(k*Math.PI/8),Math.sin(k*Math.PI/8)])
// `area` is [x,y,z,radius]. `threat` says for a spot which point an enemy on the way to it first comes into view at.
// `trace` is the engine's, with a height of 0 for a line and 72 for a standing player.
export function findPosts({nodes,trace,area:[x,y,z,r],reachable=()=>true,threat=()=>null,most=12}){
 const found=[]
 for(const n of nodes){
  const [a,b,c]=n.mid,off=Math.hypot(a-x,b-y)
  if(off>r||Math.abs(c-z)>90||Math.min(n.c[3]-n.c[0],n.c[4]-n.c[1])<20)continue
  if(!(trace(a,b,c+2,0,0,0,72)>0)||!reachable(n.mid))continue
  const free=around.map(([i,j])=>trace(a,b,c+60,i*1800,j*1800,0,0)*1800)
  // Up to three ways to look: where trouble comes from, then the longest, and not all to one side.
  const watch=[],from=threat(n.mid)
  if(from)watch.push(Math.atan2(from[1]-b,from[0]-a)*8/Math.PI)
  for(const [length,k] of free.map((v,k)=>[v,k]).sort((p,q)=>q[0]-p[0])){
   if(length<220||watch.length===3)break
   if(watch.every(o=>Math.abs(((o-k)%16+24)%16-8)>=3))watch.push(k)
  }
  if(!watch.length)continue
  // A wall or a crate within reach on some sides, but not a hole to be shot in.
  const cover=free.filter(v=>v<70).length,depth=Math.max(...free)
  found.push({at:[a,b,c],watch:watch.map(k=>k*Math.PI/8),worth:(cover>1&&cover<11?1:0)+Math.min(1,depth/900)-.3*off/r})
 }
 // Spread them out: the better one of two neighbours stays.
 const kept=[]
 for(const p of found.sort((p,q)=>q.worth-p.worth)){
  if(kept.length===most)break
  if(kept.every(q=>Math.hypot(p.at[0]-q.at[0],p.at[1]-q.at[1])>74))kept.push(p)
 }
 return kept
}
