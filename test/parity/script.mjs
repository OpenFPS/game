// One recorded match for two players, by tick. Player 0 attacks and player 1 defends. Nothing here
// looks at the game, so every connection gets exactly the same commands.
// `stage` is what no player could do: the same start, money and places on every path.
const turn=Math.PI/2
export const seed=0x5eed
// Two ends of open ground, two sides of a wooden crate, and both sides of a pair of barrels.
const duel=[[800,2620,97],[1100,2620,97]],crate=[[-1702,2544,9],[-1562,2544,9]],barrels=[[800,2620,97],[900,2580,97]]
const long=[640,2100,-78],bomb=[1150,2480,98],near=[800,2520,97]
const spawns=[[-736,-760,180],[160,2200,-100]]
// Each part: how long, who stands where, what they send once, and what they hold.
const still=()=>({f:0,r:0,yaw:0,pitch:0,weapon:0})
const wave=(k,n)=>k%n<n/2?1:-1
const gun=(code,{ticks=170,hold=()=>true,slot=0,at=duel,yaw=[0,Math.PI],pitch=-.07,...more}={})=>({ticks,at,yaw,buy:[code,code],
 input:(k,id)=>({...still(),weapon:slot,yaw:yaw[id]+.02*Math.sin(k/9),pitch:pitch+.02*Math.sin(k/7),fire:k>70&&hold(k),reload:k>ticks-30,...more})})
const throwing=(kind,more={})=>({ticks:more.ticks??190,at:barrels,yaw:[.8,1.8],buy:[kind,kind],
 send:{40:{prime:kind},75:{toss:kind,short:!!more.short}},
 input:(k,id)=>({...still(),yaw:[.8,1.8][id]+k*.002,pitch:more.pitch??.3,f:1,jump:k>95&&k<115,...more.hold})})
export const parts=[
 {name:'buying',ticks:181,buy:['ak47','m4a1'],
  send:{20:{buy:'helmet'},24:{buy:'kit'},28:{buy:'he'},32:{buy:'flash'},36:{buy:'smoke'},90:{alt:true}},
  input:(k,id)=>({...still(),yaw:id+k*.01,knife:k>150})},
 {name:'moving',ticks:420,input:(k,id)=>({...still(),yaw:(id?-2:1)+k*.013,f:k%140<110?1:-1,r:wave(k,46),jump:k%60===30,duck:k%90>70,walk:k%200>160,weapon:k%240>200?1:0})},
 {name:'hopping',ticks:240,at:[long,spawns[0]],yaw:[turn,0],input:(k,id)=>({...still(),yaw:(id?0:turn)+.35*Math.sin(k/19),r:wave(k,38),f:k<20?1:0,jump:k%2===0,knife:true})},
 // The first fall hurts. The second is just short of it.
 {name:'falling',ticks:110,at:[[640,2100,221],[720,2100,127]],input:(k,id)=>({...still(),yaw:id,f:k>70?1:0,duck:k%90>80})},
 {name:'spray',...gun('ak47',{ticks:260})},
 {name:'taps',...gun('m4a1',{hold:k=>k%19<3,f:1,r:-1})},
 {name:'burst',...gun('famas',{hold:k=>k%40<4}),send:{60:{alt:true,code:'famas'}}},
 {name:'through a crate',...gun('awp',{ticks:260,at:crate,pitch:0,hold:k=>k%95<5,zoom:true})},
 {name:'shells',...gun('xm1014',{ticks:300,hold:k=>k<200&&k%30<4})},
 {name:'barrels',...gun('ak47',{ticks:200,at:barrels,yaw:[.8,1.8],pitch:-.33,hold:k=>k%30<14})},
 {name:'pistol',...gun('deagle',{slot:1,hold:k=>k%30<3,duck:true})},
 {name:'knife',ticks:120,at:[duel[0],[800,2570,97]],yaw:[-turn,turn],input:(k,id)=>({...still(),yaw:id?turn:-turn,knife:true,fire:k%50<20,secondary:k%50===45})},
 {name:'he',...throwing('he',{ticks:260,pitch:-.1})},
 {name:'flash',...throwing('flash',{pitch:.1})},
 {name:'smoke',...throwing('smoke',{short:true,pitch:-.1})},
 {name:'dropping',ticks:240,at:duel,buy:['ak47','m4a1'],send:{70:{drop:['ak47','m4a1']},80:{radio:3},190:{chat:'ready'}},
  input:(k,id)=>({...still(),yaw:id+k*.005,pitch:.2,f:k>110?1:0,use:k===170,weapon:k>75?1:0})},
 {name:'planting',ticks:230,at:[bomb,near],yaw:[0,0],input:(k,id)=>({...still(),c4:!id&&k>20,use:!id&&k>30,weapon:1,f:id?1:0,yaw:id*2})},
 {name:'defusing',ticks:340,at:[long,bomb],yaw:[0,0],input:(k,id)=>({...still(),use:!!id&&k>10,weapon:1,r:id?0:wave(k,60)})},
 {name:'after the round',ticks:240,input:(k,id)=>({...still(),f:1,yaw:id+k*.03,jump:k%50===0})},
 {name:'second round',ticks:200,buy:['galil','aug'],input:(k,id)=>({...still(),yaw:id+k*.02,weapon:0})},
 {name:'dying',ticks:180,at:[duel[0],near],yaw:[-turn,turn],weak:1,input:(k,id)=>({...still(),yaw:id?turn:-turn,fire:!id&&k>40})}
]
let at=0
for(const p of parts){p.from=at;at+=p.ticks}
export const length=at
const partAt=tick=>parts.findLast(p=>p.from<=tick)
// Before the tick is played.
export function stage(match,tick,staged){
 const p=partAt(tick),k=tick-p.from
 if(!tick){match.spreadSeed=seed;for(const a of match.players)a.paint=a.id}
 if(!staged)return
 for(const a of match.players.slice(0,2)){
  if(!k){
   a.cash=16000
   if(p.weak===a.id)a.hp=1
   if(p.at&&a.hp){a.p.splice(0,6,...p.at[a.id],0,0,0);a.placedAt=match.frame}
   // The shop is closed out here, so hand over what was bought.
   if(p.buy&&a.hp&&match.frame>300)handOver(match,a,p.buy[a.id])
  }else if(p.weak==null&&a.hp&&!match.result){a.hp=400;a.armor=100;a.helmet=true}
 }
}
function handOver(match,a,item){
 const home=a.p.slice(0,3),bomb=match.bomb,{frame}=match
 const zone=[[-736,-824,177],[200,2272,-100]][a.id]
 a.p.splice(0,3,...zone);match.frame=match.freeze+1
 match.buy(a.id,item)
 match.frame=frame;a.p.splice(0,3,...home)
}
// What a player's browser sends for this tick: messages first, then the command.
export function sent(tick,id,{round,frame}){
 const p=partAt(tick),k=tick-p.from,out=[]
 if(p.name==='buying'&&k===5||p.name==='second round'&&k===5)out.push({buy:p.buy[id],tx:tick})
 const once=p.send?.[k]
 if(once){
  const m={...once}
  if(Array.isArray(m.drop))m.drop=m.drop[id]
  if(m.buy)m.tx=tick
  if(m.drop)m.action=tick
  out.push(m)
 }
 return [...out.map(m=>({...m,round})),{...p.input(k,id),seq:tick,round,seenFrame:Math.max(0,frame-6),aspect:1.6}]
}
