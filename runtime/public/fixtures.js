// Windows that break and a gate that rises: solids of the map's collision tree that change during a
// round. A match says which panes are gone (`broken`, one bit each) and since when the gate has been
// opening (`gate`, a frame). Everything that collides applies the same two to its own copy of the tree.
export const gateLift=(map,s)=>map.gate&&s.gate!=null?Math.min(map.gate.rise,Math.max(0,(s.frame-s.gate)*map.gate.speed/60)):0
export function fixtures(map,tree){
 const {glass=[],gate}=map
 const top=glass.map(([ref])=>tree[ref+5]),leaf=gate&&tree.slice(gate.ref+2,gate.ref+2+4*tree[gate.ref])
 let gone=0,lift=0
 return {update(s){
  const broken=s.broken||0,rise=gateLift(map,s)
  if(broken!==gone){
   // A solid with a side this far down holds nothing.
   glass.forEach(([ref],k)=>{tree[ref+5]=broken>>>k&1?-1e6:top[k]})
   gone=broken
  }
  // The leaf in the tree reaches as high as the gate ever gets.
  if(rise!==lift){
   for(let i=0;i<leaf.length;i+=4)tree[gate.ref+5+i]=leaf[i+3]+leaf[i+2]*rise
   lift=rise
  }
 }}
}
// The first whole pane on the way from `a` to `b`, or -1. `wide` widens it all round.
export function paneBetween(map,broken,a,b,wide=0){
 let best=Infinity,found=-1
 for(const [k,[,...box]] of (map.glass||[]).entries()){
  if(broken>>>k&1)continue
  let near=0,far=1
  for(let j=0;j<3&&near<=far;j++){
   const lo=box[j]-wide,hi=box[j+3]+wide,d=b[j]-a[j]
   if(Math.abs(d)<1e-6){if(a[j]<lo||a[j]>hi)far=-1;continue}
   const u=(lo-a[j])/d,v=(hi-a[j])/d
   near=Math.max(near,Math.min(u,v));far=Math.min(far,Math.max(u,v))
  }
  if(near<=far&&near<best){best=near;found=k}
 }
 return found
}
