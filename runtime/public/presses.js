// Each command carries two samples of recent buttons. A receiver recovers
// only skipped sequence numbers. Commands already seen cannot fire again.
export const buttonsOf=i=>(i.fire?1:0)|(i.jump?2:0)|(i.secondary?4:0)
export function recordButtons(){
 let history=0,previous='',cancel=false
 function reset(){history=0;cancel=true}
 function write(i){
  const context=(i.weapon??0)+(i.knife?2:0)+(i.c4?4:0)+(i.grenade?8:0)
  if(previous!==context)history&=18 // Only jump survives an equipment change.
  if(history)i.trail=history
  if(cancel){i.cancel=true;cancel=false}
  history=((history<<3)|buttonsOf(i))&63
  previous=context
 }
 return {reset,write}
}
