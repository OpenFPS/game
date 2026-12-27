// The match's clock, in milliseconds. It runs with the computer's, or slower or faster when a mod
// changes the speed of time. Menus, aiming and messages stay on the computer's own clock.
let real=0,world=0,scale=1
export const worldNow=(now=performance.now())=>world+(now-real)*scale
export const timeScale=()=>scale
export function setTimeScale(next=1,now=performance.now()){
 if(!(next>=.1&&next<=2)||next===scale)return
 world=worldNow(now);real=now;scale=next
}
// How sounds change with it. A tenth of the speed would only be a rumble.
export const soundRate=()=>scale===1?1:Math.max(.4,Math.sqrt(scale))
