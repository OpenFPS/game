// Server timestamps are 60 Hz ticks. Motion snapshots normally span two ticks.
// Keep local prediction, HUD, death and command acknowledgements off this clock.
const tick=1000/60
export function timeline(){
 const history=[]
 let origin=0,reserve=0,clock=0,lastTime=null
 const result={from:null,to:null,mix:1}
 function push(snapshot,arrival){
  const prev=history.at(-1)
  const gap=prev?snapshot.frame-prev.frame:0
  if(prev&&snapshot.round===prev.round&&gap<=0)return
  const offset=arrival-snapshot.frame*tick
  if(!prev||snapshot.round!==prev.round||gap>12||offset-origin>220){
   history.length=0;origin=offset;reserve=0;lastTime=null;clock=snapshot.frame*tick
  }else{
   // Track the earliest delivery, allowing slow drift between the clocks.
   origin=Math.min(offset,origin+.08)
   reserve=Math.max(reserve*.94,Math.min(90,offset-origin+Math.max(0,gap-2)*tick))
  }
  history.push(snapshot)
  if(history.length>8)history.shift()
 }
 function read(now){
  const newest=history.at(-1)
  const desired=now-origin-2*tick-reserve
  if(lastTime!==null){
   const dt=Math.max(0,now-lastTime)
   const correction=desired-clock-dt
   clock+=dt+Math.max(-dt*.12,Math.min(dt*.12,correction))
  }
  lastTime=now
  clock=Math.min(newest.frame*tick,Math.max(clock,history[0].frame*tick))
  while(history.length>2&&history[1].frame*tick<=clock)history.shift()
  const from=history[0],to=history[1]||from
  result.from=from;result.to=to
  result.mix=from===to?1:(clock/tick-from.frame)/(to.frame-from.frame)
  return result
 }
 return {push,read}
}
