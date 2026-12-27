// Hostage rescue. Counter-Terrorists lead the hostages out with the use key, and win once nobody is
// left to save and at least half of them made it. When the time is up, the Terrorists have held them.
// A hostage has the body of a player and moves by the same rules, but carries nothing.
import {credit} from './economy.mjs'
import {strideLength} from './public/gait.js'
export const rescueTime=150*60
const reward={lead:150,rescue:1000,kill:-1500}
const near=90,follow=96,apart=34
const flat=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export const waiting=h=>h.hp>0&&!h.rescued
const inside=(p,b)=>p[0]>b[0]&&p[0]<b[3]&&p[1]>b[1]&&p[1]<b[4]&&p[2]+36>b[2]&&p[2]<b[5]
const pay=(a,n)=>{credit(a,n);a.cash=Math.max(0,a.cash)}

// `move` is the match's own, so that a hostage walks, climbs steps and falls like everybody else.
export function placeHostages(map,move){
 return map.hostages.map(([x,y,z,yaw],k)=>{
  const h={id:100+k,team:1,unarmed:true,model:k%4,p:[x,y,z,0,0,0,0,72,0,0],yaw:yaw*Math.PI/180,pitch:0,hp:100,armor:0,
   loadout:[null,null],weapon:0,suppressed:{},modes:{},shots:0,reload:0,throwDelay:0,progress:0,cycle:k/4,leader:null,led:false,rescued:0}
  for(let t=0;t<80&&!h.p[6];t++)move(h.p,{yaw:h.yaw,pitch:0,f:0,r:0},h)
  return h
 })
}
// The hostage this player could talk to: close by, in front of them and not behind a wall.
export function reachable(m,a,clear,aim=.55){
 let best=near,found
 for(const h of m.hostages||[]){
  const d=flat(h.p,a.p)
  if(!waiting(h)||d>=best||Math.abs(h.p[2]-a.p[2])>60)continue
  if(d>30&&(Math.cos(a.yaw)*(h.p[0]-a.p[0])+Math.sin(a.yaw)*(h.p[1]-a.p[1]))/d<aim||!clear(a,h))continue
  best=d;found=h
 }
 return found
}
// Use a hostage: come along, or wait here.
export function lead(m,a,h){
 if(h.leader===a.id){h.leader=null;return}
 h.leader=a.id
 if(!h.led)pay(a,reward.lead)
 h.led=true;h.called=m.frame
}
export function stepHostages(m,{map,move,waypoint,open}){
 for(const h of m.hostages){
  if(!waiting(h))continue
  const boss=m.players[h.leader]
  if(h.leader!=null&&!boss?.hp)h.leader=null
  const i={yaw:h.yaw,pitch:0,f:0,r:0}
  if(h.leader!=null){
   // Those behind the same leader keep a line.
   const rank=m.hostages.filter(o=>o.id<h.id&&waiting(o)&&o.leader===h.leader).length
   const far=flat(h.p,boss.p),stop=follow+rank*apart,level=Math.abs(h.p[2]-boss.p[2])<50
   h.going=far>stop+(h.going?0:26)||!level
   if(h.going){
    if(!h.goal||flat(h.goal,boss.p)>48||Math.abs(h.goal[2]-boss.p[2])>30)h.goal=boss.p.slice(0,3)
    if(!h.way||m.frame%8===h.id%8)h.way=far<260&&level&&open(h,boss)?h.goal:waypoint(h.p,h.goal)
    let x=h.way[0]-h.p[0],y=h.way[1]-h.p[1];const len=Math.hypot(x,y)||1;x/=len;y/=len
    for(const o of m.hostages)if(o!==h&&waiting(o)){
     const d=flat(o.p,h.p);if(d<30&&d>.1){x+=(h.p[0]-o.p[0])/d*(1-d/30);y+=(h.p[1]-o.p[1])/d*(1-d/30)}
    }
    const to=Math.atan2(y,x),turn=Math.atan2(Math.sin(to-h.yaw),Math.cos(to-h.yaw))
    h.yaw+=Math.max(-.16,Math.min(.16,turn))
    i.yaw=h.yaw;i.f=Math.cos(turn)>-.2?Math.max(.2,Math.cos(turn)):0;i.r=-Math.sin(turn)*.6
    // Held up by a ledge or a corner: hop, and try the other side.
    if(!h.mark||m.frame-h.mark.frame>=40){
     if(h.mark&&flat(h.mark.p,h.p)<14){h.hop=m.frame;h.side=-(h.side||1);h.way=null}
     h.mark={frame:m.frame,p:h.p.slice(0,3)}
    }
    if(m.frame-(h.hop??-99)<24){i.r=h.side;i.jump=m.frame-h.hop<3}
   }else{h.mark=null;const to=Math.atan2(boss.p[1]-h.p[1],boss.p[0]-h.p[0]);h.yaw+=Math.max(-.08,Math.min(.08,Math.atan2(Math.sin(to-h.yaw),Math.cos(to-h.yaw))));i.yaw=h.yaw}
  }
  const [x,y]=h.p,airborne=!h.p[6]
  move(h.p,i,h)
  if(airborne&&h.p[6])h.landedAt=m.frame
  if(h.p[6])h.cycle=(h.cycle+Math.hypot(h.p[0]-x,h.p[1]-y)/strideLength(Math.hypot(h.p[3],h.p[4]),h.p[7]))%1
  if(map.rescue.some(b=>inside(h.p,b))){
   h.rescued=m.frame
   if(boss?.hp)pay(boss,reward.rescue)
   m.saved={by:h.leader,frame:m.frame}
   h.leader=null
  }
 }
}
// Everybody who can still be saved has been, and that was half of them or more.
export const allSaved=m=>!m.hostages.some(waiting)&&m.hostages.filter(h=>h.rescued).length*2>=m.hostages.length
export const punish=a=>pay(a,reward.kill)
