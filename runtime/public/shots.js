// Which of your own clicks fire, known at once instead of after a round trip to the server.
// Only for what you see and hear of your own gun. Hits, ammunition and recoil stay the server's.
import {gunOf,cycleTicks} from './catalog.js'
export function trigger(){
 let shots=0,heard=0,ammo=0,delay=0,due=0,error=0,held=false,ready=false,gun,me
 // Start again from what the server says, then replay the commands it has not played yet.
 function sync(player,able){
  me=player
  const [d=0,n=0,e=0,h=0]=me.wait||[]
  gun=gunOf(me,me.loadout[me.weapon])
  ;({shots,ammo}=me);delay=d;due=n;error=e;held=!!h
  // A server from before this says nothing about the gun's clock. Its shots are heard when they arrive.
  ready=able&&!!me.wait&&!!me.hp&&!!gun?.cap&&!me.knife&&!me.c4&&!me.selected&&!me.reload&&!me.attach&&!me.progress&&!me.prime&&!(me.throwDelay>24)&&!me.modes?.[gun.id]
 }
 function step(i){
  if(delay)delay--
  due--
  if(!ready)return
  // Anything but holding and firing this gun waits for the server.
  if(i.weapon!==me.weapon||i.knife||i.c4||i.grenade||i.use||i.reload&&ammo<gun.cap){ready=false;return}
  if(!i.fire)held=false
  if(!i.fire||held||delay||!ammo)return
  held=!gun.fullAuto
  ammo--;shots++
  const exact=cycleTicks({...me,scoped:i.zoom},gun)+(due===0?error:0)
  delay=due=Math.round(exact);error=exact-delay
 }
 return {sync,step,
  // A guess that did not come true must not swallow the next shot.
  settle(){heard=Math.min(heard,shots)},
  // Shots the server reported first, like bursts, have been played with its news.
  told(){heard=Math.max(heard,me.shots)},
  reset(){heard=me?.shots??0},
  // The number of a shot nobody has heard yet, once.
  next(){if(shots<=heard)return 0;heard=shots;return shots},
  get heard(){return heard}}
}
