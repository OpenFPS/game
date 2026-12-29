// How bots get past each other. Their route says where to go; this file says how to do that with others in
// the way. It looks a moment ahead, goes round whoever is there, and where there is no room to go round, one
// of the two makes way, and so does whoever stands behind that one.
// Only teammates and hostages count, so nobody gives away that they know of an enemy behind a wall.
const near=130,ahead=.65,body=33,speed=220
// Straight on first, then ever further aside. Of two equal ways the right one wins, so that two who meet part.
const turns=[0,-.35,.35,-.7,.7,-1.1,1.1,-1.57,1.57,-2.2,2.2,Math.PI]
const flat=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
// Seconds until two bodies touch, if one walks at (vx,vy) and the other goes on as it does.
export function meeting(p,vx,vy,q){
 const x=p[0]-q[0],y=p[1]-q[1],dx=vx-q[3],dy=vy-q[4]
 let from=0,to=ahead
 for(const [at,d] of [[x,dx],[y,dy]]){
  if(Math.abs(d)<1e-3){if(Math.abs(at)>=body)return ahead;continue}
  const a=(-body-at)/d,b=(body-at)/d
  from=Math.max(from,Math.min(a,b));to=Math.min(to,Math.max(a,b))
 }
 if(from>=to)return ahead
 // Already touching: what counts is whether this leads apart.
 return from>0?from:x*dx+y*dy>0?ahead:0
}
// Who goes first. A person always does, then whoever carries the bomb or leads hostages.
const rank=(a,s,bot)=>(bot(a)?0:1000)+(s.carrier===a.id||s.hostages?.some(h=>h.leader===a.id)?100:0)+20-a.id
const first=(a,s,bot)=>a.giving&&s.frame<a.giving.until?Math.max(a.giving.rank,rank(a,s,bot)):rank(a,s,bot)
// The heading to walk in, or null to stand still. `way` is the heading the route asks for, or null for
// somebody who has nowhere to go. `bot(b)` tells whether the engine steers b.
export function steer(a,s,way,{trace,bot,busy}){
 const p=a.p
 a.way=way
 const around=[]
 for(const b of s.players)if(b!==a&&b.hp&&b.team===a.team&&Math.abs(b.p[2]-p[2])<75&&flat(b.p,p)<near)around.push(b)
 for(const b of s.hostages||[])if(b.hp>0&&!b.rescued&&Math.abs(b.p[2]-p[2])<75&&flat(b.p,p)<near)around.push(b)
 if(!around.length||!p[6]){a.giving=null;return way}
 // Make way for somebody who comes at us and cannot get round.
 let to=null
 for(const b of around){
  if(b.way==null||b.unarmed)continue
  const x=p[0]-b.p[0],y=p[1]-b.p[1],d=Math.hypot(x,y),toward=(Math.cos(b.way)*x+Math.sin(b.way)*y)/(d||1)
  if(toward<.5||d>(a.giving?.to===b.id?110:62))continue
  // Going the same way, there is nothing to decide.
  if(way!=null&&Math.cos(way-b.way)>.3)continue
  const theirs=first(b,s,bot)
  if((way==null?!busy:theirs>rank(a,s,bot))&&(!to||theirs>to.rank))to={b,rank:theirs}
 }
 if(to&&(a.giving?.to===to.b.id||(b=>Math.hypot(b.p[3],b.p[4])<90)(to.b)))a.giving={to:to.b.id,rank:to.rank,until:s.frame+20}
 else if(a.giving&&s.frame>=a.giving.until)a.giving=null
 const giving=a.giving&&s.players[a.giving.to]
 if(way==null&&!giving)return null
 let best=-Infinity,chosen=null
 const base=giving?giving.way??way:way
 for(const turn of turns){
  const h=base+turn,x=Math.cos(h),y=Math.sin(h)
  let score
  if(giving){
   // Out of their way: aside if there is room, else back ahead of them.
   const side=Math.abs(-Math.sin(base)*(p[0]-giving.p[0]+x*40)+Math.cos(base)*(p[1]-giving.p[1]+y*40))
   score=Math.min(side,40)/40+(Math.cos(turn)<-.3?-2:0)+.25*Math.cos(turn)
  }else score=Math.cos(turn)
  let least=ahead
  for(const b of around){
   if(b===giving)continue
   // Somebody making way for us will be gone.
   if(b.giving?.to===a.id&&s.frame<b.giving.until)continue
   least=Math.min(least,meeting(p,x*speed,y*speed,b.p))
  }
  score-=1.7*(1-least/ahead)
  if(turn||giving){
   const room=trace(p[0],p[1],p[2]+20,x*34,y*34,0,54)
   score-=2.5*(1-room)
   if(room===1&&trace(p[0]+x*34,p[1]+y*34,p[2]+20,0,0,-75,54)===1)score-=1.5
  }
  // Do not dither between two ways round.
  if(a.around!=null&&s.frame-a.aroundAt<30)score+=.25*Math.cos(h-a.around)
  if(score>best+1e-6){best=score;chosen=h}
 }
 a.around=chosen;a.aroundAt=s.frame
 // Nothing but somebody's back in front: wait for them.
 return best<-.55&&!giving?null:chosen
}
// Something that stands in the way and is not on the map of paths, such as a crate: hop over it if it is low,
// or else walk round it. Returns the heading to take, and sets a.hop when it is time to jump.
export function skirt(a,s,way,trace){
 const p=a.p
 a.hop=false
 if(way==null||!p[6]){if(way==null)a.stalled=0;return a.skirt&&s.frame<a.skirt.until&&way!=null?a.skirt.way:way}
 a.stalled=Math.hypot(p[3],p[4])<45?(a.stalled||0)+1:0
 if(a.skirt&&s.frame<a.skirt.until&&a.stalled<12)return a.skirt.way
 a.skirt=null
 if(a.stalled<8)return way
 const clear=(h,far,up)=>trace(p[0],p[1],p[2]+up,Math.cos(h)*far,Math.sin(h)*far,0,54)
 // Caught on a door frame or the corner of something: a small step aside, to the nearest place with a free way on.
 const side=a.side||1,x=Math.cos(way),y=Math.sin(way),slip=d=>{
  for(const k of [side,-side]){
   const dx=-y*d*k,dy=x*d*k
   if(trace(p[0],p[1],p[2]+1,dx,dy,0,72)<1||trace(p[0]+dx,p[1]+dy,p[2]+1,x*30,y*30,0,72)<1)continue
   a.stalled=0;a.side=k
   a.skirt={way:way+Math.PI/2*k,until:s.frame+5+Math.ceil(d/3)}
   return a.skirt.way
  }
 }
 const little=slip(5)??slip(10)??slip(16)
 if(little!=null)return little
 if(clear(way,14,20)<1&&clear(way,24,50)===1){a.hop=true;return way}
 const far=slip(26)??slip(40)
 if(far!=null)return far
 if(clear(way,14,20)===1)return way
 // The way round that takes least turning. Try the other side when this one led nowhere.
 for(const turn of [.5,.9,1.3,1.6,2])for(const k of [side,-side]){
  const h=way+turn*k
  if(clear(h,44,20)<1||trace(p[0]+Math.cos(h)*44,p[1]+Math.sin(h)*44,p[2]+20,0,0,-75,54)===1)continue
  a.stalled=0;a.side=k
  a.skirt={way:h,until:s.frame+18}
  return h
 }
 return way
}
