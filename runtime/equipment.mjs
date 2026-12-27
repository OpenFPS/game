import {ownStyle} from './public/collection.js'
import {shop,drawTicks} from './public/catalog.js'
import {toss as lob} from './toss.mjs'

// Walk this close to a gun and you pick it up, if you have none of its kind.
const REACH=56
// A dropped item has one server-owned identity for its lifetime in this round.
function floor(w,a,forward){
 const eye=[a.p[0],a.p[1],a.p[2]+a.p[7]-12]
 const dx=Math.cos(a.yaw),dy=Math.sin(a.yaw)
 const reach=forward?Math.max(0,44*w.trace(...eye,44*dx,44*dy,0,0)-8):0
 for(const d of [reach,0]){
  const x=eye[0]+dx*d,y=eye[1]+dy*d
  const f=w.trace(x,y,eye[2],0,0,-160,0)
  if(f<=0||f>=1||w.hitNormal(2)<.65)continue
  const z=eye[2]-160*f
  if(d&&Math.abs(z-a.p[2])>24)continue
  return [x,y,z]
 }
 return a.p.slice(0,3)
}
function reachable(w,a,p,radius){
 const dx=p[0]-a.p[0],dy=p[1]-a.p[1],dz=p[2]-a.p[2]
 if(Math.hypot(dx,dy,dz)>radius||Math.abs(dz)>38)return false
 const h=a.p[7]-10
 return w.trace(a.p[0],a.p[1],a.p[2]+h,dx,dy,dz+5-h,0)===1
}
function cancel(a){
 a.attach=a.reload=a.burstLeft=a.windup=0
 a.c4=false
 a.knife=!a.loadout[a.weapon]
 a.delay=Math.max(a.delay,drawTicks(a.loadout[a.weapon]??'knife',a))
}
function gunAt(a,slot){
 const code=a.loadout[slot]
 if(!code)return
 const [ammo,reserve]=slot===a.weapon?[a.ammo,a.reserve]:a.spare
 return {code,ammo,reserve,finish:a.picked?.[slot]??ownStyle(a,code),quiet:a.suppressed[code],burst:a.modes[code]}
}
function put(m,a,p,gun,toss=false){
 if(m.drops.length>=24)m.drops.shift()
 const item={...gun,id:++m.itemId,p,yaw:a.yaw,owner:a.id,at:m.frame,toss}
 m.drops.push(item)
 m.physics?.drop(item,a)
 if(toss&&!m.physics){
  const {p,v}=lob(a);item.launch=p;item.velocity=v
 }
}
// The standalone sweep simulation also runs when native physics is unavailable.
export function advanceDrops(m,w){
 for(const item of m.drops){
  if(!item.velocity)continue
  const v=item.velocity,p=item.launch
  v[2]-=800/60
  const d=v.map(x=>x/60)
  const f=w.grenadeSweep(...p,...d)
  for(let i=0;i<3;i++)p[i]+=d[i]*f
  item.p=[p[0],p[1],p[2]-2]
  item.yaw+=.045
  if(f<1){
   const n=[0,1,2].map(i=>w.hitNormal(i))
   const dot=n.reduce((s,x,i)=>s+x*v[i],0)
   if(n[2]>.65||!n.some(Boolean)){delete item.velocity;item.landed=m.frame}
   else for(let i=0;i<3;i++)v[i]-=1.2*dot*n[i]
  }
 }
}
export function loseBomb(m,w,a,forward){
 m.carrier=null
 m.looseBomb=floor(w,a,forward)
 m.droppedBy=a.id
 a.progress=0;a.c4=false;a.prompt=''
}
export function onDeath(m,w,a){
 if(m.carrier===a.id)loseBomb(m,w,a,false)
 const gun=gunAt(a,a.loadout[0]?0:1)
 if(gun&&!m.mode?.locked)put(m,a,floor(w,a,false),gun)
 a.pickup=null;a.progress=0
}
export function drop(m,w,a,code){
 if(m.mode?.locked&&code!=='c4')return 'Loadout locked'
 if(!a?.hp||a.progress||a.throwDelay>24||a.attach||a.windup)return 'Cannot drop now'
 if(code==='c4'){
  if(m.carrier!==a.id)return 'You do not have the C4'
  loseBomb(m,w,a,true)
  return ''
 }
 const item=gunAt(a,a.weapon)
 if(!item||item.code!==code||a.knife||a.c4)return 'Select a firearm first'
 put(m,a,floor(w,a,true),item,true)
 a.loadout[a.weapon]=null
 a.weapon=1-a.weapon
 ;[a.ammo,a.reserve]=a.spare
 a.spare=[0,0]
 cancel(a)
 return ''
}
export function nearby(m,w,a){
 if(!a.hp)return null
 if(!a.team&&m.looseBomb&&reachable(w,a,m.looseBomb,60))return 'c4'
 if(a.prompt||a.progress)return null
 let nearest=null,best=64
 for(const item of m.drops){
  const d=Math.hypot(...item.p.map((v,i)=>v-a.p[i]))
  if(d<=best&&reachable(w,a,item.p,64)){best=d;nearest=item.id}
 }
 return nearest
}
export function recover(m,w,a,token,auto=false){
 if(m.mode?.locked&&token!=='c4')return 'Loadout locked'
 if(!a?.hp||token==null||a.progress||a.attach||a.throwDelay>24||a.windup||(!auto&&nearby(m,w,a)!==token))return 'Item no longer available'
 if(token==='c4'){
  m.looseBomb=null;m.carrier=a.id;m.droppedBy=null
  a.pickup=null
  return ''
 }
 const index=m.drops.findIndex(item=>item.id===token)
 if(index<0)return 'Item no longer available'
 const candidate=m.drops[index]
 if(auto&&(a.loadout[shop[candidate.code].slot]||!reachable(w,a,candidate.p,REACH)))return 'Item unavailable'
 const [item]=m.drops.splice(index,1)
 const slot=shop[item.code].slot,previous=gunAt(a,slot)
 if(previous)put(m,a,item.p,previous)
 // A rifle found on the way comes to hand, unless both are busy.
 const busy=a.reload||a.selected||a.c4||a.prime||a.throwDelay||a.trigger||a.rest<30
 const holster=auto&&slot!==a.weapon&&!!a.loadout[a.weapon]&&(slot===1||busy)
 if(!holster&&slot!==a.weapon)a.spare=[a.ammo,a.reserve]
 a.loadout[slot]=item.code
 ;(a.picked??=[])[slot]=item.finish??0
 if(holster)a.spare=[item.ammo,item.reserve]
 else{a.weapon=slot;a.ammo=item.ammo;a.reserve=item.reserve}
 if(item.quiet!=null)a.suppressed[item.code]=item.quiet
 a.modes[item.code]=!!item.burst
 a.pickup=null
 if(!holster)cancel(a)
 if(auto&&!holster)a.handed=m.frame
 if(auto)a.acquired={frame:m.frame,code:item.code,slot:a.weapon,draw:!holster}
 return ''
}
export function checkPickup(m,w,a,bot){
 a.pickup=nearby(m,w,a)
 if(a.pickup==='c4'&&(bot||m.droppedBy!==a.id&&reachable(w,a,m.looseBomb,30)))return recover(m,w,a,'c4')
 if(!a.hp||a.progress)return
 for(const item of m.drops){
  if(a.loadout[shop[item.code].slot]||m.frame-item.at<6)continue
  if(item.owner===a.id&&(m.frame-item.at<60||!item.cleared)){
   if(Math.hypot(item.p[0]-a.p[0],item.p[1]-a.p[1])>REACH+8)item.cleared=true
   continue
  }
  if(!recover(m,w,a,item.id,true))break
 }
}
