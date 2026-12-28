// What bots do on each map. This file is the place to change how they play.
//
// `areas` are the parts of a map worth holding: [x, y, z, radius]. Nobody has to list the spots in them, posts.mjs
// finds those. `splits` say who starts where: the first name is for the first bot of the defending team, and so on.
// The first two are anchors: they stay in their area. The others move on now and then, some of them to an area that
// is `next` to theirs. `help` is how often one of those joins a teammate who has met somebody, from 0 to 1, and
// `anchors` how much of that goes for the anchors. `attack` lists ways in for the attackers of a map without a bomb.
import {mapName,map} from './arena.mjs'
import {waiting} from './hostages.mjs'
import {findPosts} from './posts.mjs'
export const plans={dust2:{
 help:1,anchors:.7,
 areas:{a:[1130,2520,96,380],b:[-1580,2600,0,400],long:[1450,1500,0,460],pit:[1510,260,-110,260],short:[370,1740,96,430],
  mid:[-430,1800,-120,330],spawn:[200,2250,-115,380],doors:[-1180,2200,0,240],tunnels:[-1950,900,32,420]},
 next:{a:['long','short','spawn'],b:['doors','tunnels'],long:['a','pit'],pit:['long'],short:['a','mid'],mid:['spawn','short','doors'],spawn:['a','mid','doors'],doors:['b','mid'],tunnels:['b']},
 splits:[['a','b','mid','a','b'],['b','a','short','b','a'],['a','b','doors','a','spawn'],['b','a','long','b','spawn'],['a','b','spawn','b','a'],['b','a','spawn','doors','a'],['a','b','long','a','b'],['b','a','tunnels','a','spawn']]
},office:{
 help:.8,anchors:.3,
 areas:{lounge:[1720,640,-156,330],meeting:[2010,-200,-156,300],reception:[1830,-300,-156,330],lunch:[1440,620,-156,260],
  cubicles:[1180,120,-156,340],storage:[1440,-520,-156,260],front:[960,-680,-156,330],back:[900,960,-156,420],
  long:[350,-500,-156,480],crossing:[90,-60,-156,330],hall:[600,150,-156,380],lobby:[-560,60,-156,380]},
 next:{lounge:['lunch','cubicles'],meeting:['reception'],reception:['cubicles','front'],lunch:['back','lounge'],cubicles:['front','lunch','hall'],storage:['front','cubicles'],
  front:['storage','long'],back:['hall','lunch'],long:['crossing','front'],crossing:['hall','lobby','long'],hall:['back','crossing','cubicles'],lobby:['crossing']},
 splits:[['lounge','meeting','front','back','cubicles'],['meeting','lounge','long','hall','storage'],['lounge','reception','crossing','cubicles','lunch'],['reception','lounge','back','front','lobby'],
  ['lunch','meeting','cubicles','hall','long'],['lounge','meeting','lobby','crossing','front'],['cubicles','reception','lounge','storage','back']],
 // Each way in is a few stops long. The last stop is in one of the two rooms.
 attack:[
  [[-1100,650,-322],[-250,100,-156],[650,100,-156],[1000,960,-156],[1720,740,-156]],
  [[-1150,-600,-327],[-250,-500,-156],[650,-500,-156],[960,-200,-156],[1720,740,-156]],
  [[300,-1900,-330],[430,-1200,-264],[960,-700,-156],[1450,-500,-156],[2010,-300,-156]],
  [[300,-1900,-330],[1000,-1500,-320],[960,-700,-156],[1450,-500,-156],[2010,-300,-156]],
  [[-1100,650,-322],[-250,100,-156],[90,-100,-156],[650,-500,-156],[1450,-500,-156],[2010,-300,-156]],
  [[-1150,-600,-327],[-250,-500,-156],[350,100,-156],[1230,180,-156],[1720,740,-156]]],
 // Where defenders go to stop hostages from leaving.
 cutoff:[[-1100,650,-322],[-1150,-600,-327],[-250,-500,-156],[300,-1900,-330]]
}}
// A map without a plan is still playable: some defenders stay home, the rest wait where the others come in.
export function outline(spawns){
 const area=side=>{const at=[0,1,2].map(j=>side.reduce((a,p)=>a+p[j],0)/side.length);return [...at,900]}
 const [theirs,ours]=[1,0].map(team=>area(spawns[team])),stop=at=>at.slice(0,3)
 return {help:.8,anchors:.3,areas:{home:ours,front:theirs},next:{home:['front'],front:['home']},
  splits:[['home','front','home','front','home'],['front','home','front','home','home']],attack:[[stop(ours)]],cutoff:[stop(theirs)]}
}
export const plan=plans[mapName]??outline(map.spawns)
let posts={}
export const found=()=>posts
// The engine hands over its walking mesh and its tracer once.
export function survey({nodes,trace,reachable,threat}){
 posts=Object.fromEntries(Object.entries(plan.areas).map(([name,area])=>[name,findPosts({nodes,trace,threat,area,reachable:p=>reachable(p,area)})]))
 for(const [name,found] of Object.entries(posts))if(!found.length)throw Error('Nowhere to stand in '+name)
 return posts
}
// A number from 0 to 1 that is the same for the same things, and different every match and round.
const chance=({spreadSeed,round},...of)=>{
 let x=spreadSeed|0
 for(const v of [round,...of]){x=Math.imul(x^v,0x9e3779b1);x^=x>>>15;x=Math.imul(x,0x846ca68b);x^=x>>>13}
 return (x>>>0)/2**32
}
// Who starts where this round. Never the same twice in a row.
function split(s){
 const {splits}=plan,at=round=>Math.floor(chance({spreadSeed:s.spreadSeed,round},77)*splits.length)
 const now=at(s.round)
 return splits[s.round>1&&now===at(s.round-1)?(now+1)%splits.length:now]
}
// A place to hold, for a while, in the area `only` if there is one: { at:[x,y,z], watch:[headings], area, until }.
export function hold(a,s,only){
 const old=a.stand
 if(old?.round===s.round&&s.frame<old.until&&(!only||old.area===only))return old
 const seat=Math.floor(a.id/2),names=split(s),start=names[seat%names.length],turn=old?.round===s.round?old.turn+1:0
 let area=turn?old.area:start
 if(only)area=only
 else if(turn&&seat>1&&chance(s,a.id,turn,1)<.55){const ways=plan.next[area];area=ways[Math.floor(chance(s,a.id,turn,2)*ways.length)]}
 // Not where a teammate is, nor where this one has just been, in this round or the ones before. And always a walk
 // away: nobody guards the spot they came to life on, or takes root in one.
 const taken=s.players.filter(b=>b!==a&&b.hp&&b.team===a.team&&b.stand?.round===s.round).map(b=>b.stand.at),past=a.stood??=[],here=a.p.slice(0,3)
 const spots=posts[area],from=Math.floor(chance(s,a.id,turn,3)*spots.length)
 let best=spots[from],most=-1
 for(let k=0;k<spots.length;k++){
  const p=spots[(from+k)%spots.length],good=4*(flat(p.at,here)>(turn?140:260))+2*!taken.some(q=>flat(p.at,q)<150)+!past.includes(p)
  if(good>most){best=p;most=good}
  if(good===7)break
 }
 past.push(best);if(past.length>10)past.shift()
 return a.stand={...best,area,turn,round:s.round,until:s.frame+900+Math.floor(chance(s,a.id,turn,4)*1200)}
}
// Which way to look from there: mostly where the enemy comes from, with a glance at the other ways in.
export function lookout(a,s){
 const {watch}=a.stand,beat=Math.floor((s.frame+a.id*53)/110)
 return watch[beat%6?0:beat/6%watch.length]
}
// Where the bomb goes this round: another one of these spots each time.
export const plantSpot=(s,spots)=>spots[Math.floor(chance(s,9)*spots.length)]
// A teammate has just met somebody. Some of those who are free to leave go and help.
export function assist(a,s){
 const eager=plan.help*(Math.floor(a.id/2)<2?plan.anchors:1)
 for(const b of s.players){
  if(b===a||b.team!==a.team||!b.lastSeen||s.frame-b.lastSeen[3]>240)continue
  if(flat(a.p,b.lastSeen)>2600||chance(s,a.id,b.id,Math.floor(b.lastSeen[3]/900),5)>eager)continue
  // Go to where that was, not after whoever it was.
  if(!a.aid||s.frame-a.aid[3]>240||flat(a.aid,b.lastSeen)>400)a.aid=b.lastSeen.slice()
  return a.aid
 }
}
const flat=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const middle=b=>[(b[0]+b[3])/2,(b[1]+b[4])/2,b[2]]
const led=(a,s)=>s.hostages?.some(h=>h.leader===a.id)
// Whoever has hostages behind them brings them home instead of chasing somebody.
export const escorting=(a,s)=>!!a.team&&led(a,s)
export function pursue(a,s){
 const {attack,cutoff}=plan,pair=Math.floor(a.id/2)
 if(a.team){
  const free=s.hostages?.filter(h=>waiting(h)&&h.leader==null)??[]
  const close=free.map(h=>[flat(a.p,h.p),h]).sort((x,y)=>x[0]-y[0])[0]
  if(led(a,s)&&!(close?.[0]<450)){
   a.home??=map.rescue.map(middle).sort((x,y)=>flat(a.p,x)-flat(a.p,y))[0]
   return a.home
  }
  // Within a room or two of them: go and get them. Afterwards stay with whoever leads them.
  if(close&&(close[0]<750||a.searched||a.home)){if(a.seeks!==close[1]||!a.spot){a.seeks=close[1];a.spot=close[1].p.slice(0,3)}return a.spot}
  const boss=!free.length&&s.players[s.hostages?.find(h=>waiting(h)&&h.leader!=null)?.leader]
  if(boss&&boss!==a){if(!a.rally||flat(a.rally,boss.p)>90)a.rally=boss.p.slice(0,3);return a.rally}
  // Two groups, on ways that change every round, and never the same one.
  const first=Math.floor(chance(s,6)*attack.length),way=attack[(first+(pair%2)*(1+Math.floor(chance(s,7)*(attack.length-1))))%attack.length]
  a.leg??=0
  while(a.leg<way.length-1&&flat(a.p,way[a.leg])<110)a.leg++
  if(a.leg===way.length-1&&flat(a.p,way[a.leg])<110)a.searched=true
  return way[a.leg]
 }
 // Once a hostage has been taken, half of them head for the ways out.
 if(pair%2===0&&s.hostages?.some(h=>h.led&&waiting(h)))return cutoff[Math.floor(chance(s,a.id,8)*cutoff.length)]
 return assist(a,s)??hold(a,s).at
}
