// Use a high-water mark so interpolation corrections cannot replay a cue.
export function animationCues(events,emit){
 let previous='',through=-1
 return (code,action,fraction,sequence)=>{
  const key=code+'/'+action+'/'+sequence
  if(key!==previous){previous=key;through=-1}
  for(const [at,url] of events[code]?.[action]||[]){
   if(at>through&&at<=fraction)emit(url)
  }
  through=Math.max(through,fraction)
 }
}
