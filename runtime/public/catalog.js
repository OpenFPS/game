import {steadiness,bullets,busy} from './handling.js'
import {blend,handling,share,stock} from './mix.js'
import {profiles} from './weapon-data.js'
export const winsToMatch=10
import {limit} from './movement.js'
export const shop={}
// A gun as this player's match has it: see arms.js.
export const gunOf=(a,code)=>a?.guns?.[code]??shop[code]
// Ticks each action takes for player `a`: see `busy` in handling.js.
const ticks=(a,pair,much=share(a,'timing'))=>Math.round(blend(pair[0],pair[1],much)*60)
export const silencerTime=(code,a)=>busy[code]?.silencer?ticks(a,busy[code].silencer):0
// From pulling a weapon out until it can fire.
const quicker=(code,a,k)=>a?.guns?.[code]?.custom[k]??1,faster=(n,k)=>k===1?n:Math.max(1,Math.round(n/k))
export const drawTicks=(code,a)=>busy[code]?faster(ticks(a,busy[code].draw,handling(a,'timing',code)),quicker(code,a,'drawSpeed')):30
// The stages of filling a tube magazine, or null for guns with a box magazine.
export function tube(code,a){
 const {start,shell,end}=busy[code]
 const k=quicker(code,a,'reloadSpeed')
 return start?{start:faster(ticks(a,start),k),shell:faster(ticks(a,shell),k),end:faster(ticks(a,end),k)}:null
}
export function reloadTicks(code,a,shells=gunOf(a,code).cap){
 const t=tube(code,a)
 return t?t.start+shells*t.shell+t.end:faster(ticks(a,busy[code].reload),quicker(code,a,'reloadSpeed'))
}
// Ticks left in a reload when the magazine is filled.
export function refillAt(code,a){
 const [source,go,full]=busy[code].reload
 return reloadTicks(code,a)-faster(Math.round(blend(source,full,share(a,'timing'))*60),quicker(code,a,'reloadSpeed'))
}
// Where a reload is: `t` of the whole, and for a tube its stage with the share of that stage.
export function reloading(code,a,left=a.reload){
 const total=reloadTicks(code,a,a.shells),done=Math.max(0,Math.min(total,total-left)),t=done/total,s=tube(code,a)
 if(!s)return {t}
 if(done<s.start)return {t,stage:'start',part:done/s.start}
 const turns=(done-s.start)/s.shell
 return turns<a.shells?{t,stage:'insert',part:turns%1}:{t,stage:'end',part:Math.min(1,(left?s.end-left:s.end)/s.end)}
}
// Damage up close where this game differs from both others on purpose. Everything else is a mix of
// the two, as measured.
export const tuned={p228:40}
function gun(id,name,group,cost,team,cap,reserve){
 const {fullAuto,damage:measured,range,falloff,armorRatio,pellets,cycle}=profiles[id],damage=tuned[id]??measured
 shop[id]={id,fullAuto,name,group,cost,team,cap,reserve,damage,range,falloff,armorRatio,pellets,delay:Math.round(blend(bullets[id].cycle,cycle,stock.damage)*60),slot:group==='Pistols'?1:0}
}
gun('glock18','Glock 18','Pistols',400,null,20,120)
gun('usp','USP','Pistols',500,null,12,100)
gun('p228','P228','Pistols',600,null,13,52)
gun('deagle','Desert Eagle','Pistols',650,null,7,35)
gun('elite','Dual Elites','Pistols',800,0,30,120)
gun('fiveseven','Five-SeveN','Pistols',750,1,20,100)
gun('m3super90','M3','Shotguns',1700,null,8,32)
gun('xm1014','XM1014','Shotguns',3000,null,7,32)
gun('tmp','TMP','SMGs',1250,1,30,120)
gun('mac10','MAC-10','SMGs',1400,0,30,100)
gun('mp5','MP5','SMGs',1500,null,30,120)
gun('ump45','UMP-45','SMGs',1700,null,25,100)
gun('p90','P90','SMGs',2350,null,50,100)
gun('galil','Galil','Rifles',2000,0,35,90)
gun('famas','FAMAS','Rifles',2250,1,25,90)
gun('ak47','AK-47','Rifles',2500,0,30,90)
gun('m4a1','M4A1','Rifles',3100,1,30,90)
gun('sg552','SG 552','Rifles',3500,0,30,90)
gun('aug','AUG','Rifles',3500,1,30,90)
gun('scout','Scout','Snipers',2750,null,10,90)
gun('awp','AWP','Snipers',4750,null,10,30)
gun('g3sg1','G3SG1','Snipers',5000,0,20,90)
gun('sg550','SG 550','Snipers',4200,1,30,90)
gun('m249para','M249','Heavy',5750,null,100,200)
for(const [id,name,cost,description,team=null] of [
 ['vest','Kevlar',650,'100 body armor'],['helmet','Kevlar + helmet',1000,'Body and head protection'],
 ['nv','Night vision',1250,'N to toggle in dark areas'],
 ['kit','Defuse kit',200,'Defuse in 5s instead of 10s',1],
 ['he','HE grenade',300,'Area damage'],['flash','Flashbang',200,'Blind nearby players · limit 2'],
 ['smoke','Smoke grenade',300,'Block sight for 17 seconds'],
 ['primary','Primary ammo',80,'Refill primary reserve'],['secondary','Pistol ammo',40,'Refill sidearm reserve']
])shop[id]={id,name,cost,description,team,group:['he','flash','smoke'].includes(id)?'Grenades':'Equipment'}
// Scope zoom levels, as the horizontal field of view on a 4:3 screen (90 unscoped).
export const scopes={awp:[40,10],scout:[40,15],g3sg1:[40,15],sg550:[40,15],aug:[50],sg552:[50]}
export const allowed=(a,item)=>item.team==null||item.team===a.team
export function price(a,item){
 if(item.id==='helmet'&&a.armor===100&&!a.helmet)return 350
 if(item.id==='helmet'&&a.helmet&&a.armor<100)return 650
 return item.cost
}
export function unavailable(a,item){
 const k=item.id
 if(!allowed(a,item))return 'Other team'
 if(item.cap&&a.loadout.includes(k))return 'Equipped'
 if(k==='nv'&&a.nv||k==='kit'&&a.kit||k==='vest'&&a.armor===100||k==='helmet'&&a.helmet&&a.armor===100)return 'Equipped'
 if(item.group==='Grenades'&&a.grenades[k]>=(k==='flash'?2:1))return 'Full'
 if(k==='primary'||k==='secondary'){
  const slot=Number(k==='secondary'),gun=gunOf(a,a.loadout[slot])
  if(!gun)return slot?'No sidearm':'No primary'
  if((slot===a.weapon?a.reserve:a.spare[1])>=gun.reserve)return 'Full'
 }
 return a.cash<price(a,item)?'Not enough cash':''
}
export const calls=['Go A','Go B','Regroup','Need backup','Area clear','Enemy spotted',
 'Cover me','You take the point','Hold this position','Follow me','Taking fire',
 'Go, go, go!','Team, fall back','Stick together','Get in position and wait','Storm the front','Report in, team',
 'Affirmative','In position','Reporting in','Get out of there!','Negative','Enemy down']
export const radioGroups={
 KeyZ:[6,7,8,2,9,10],KeyX:[11,12,13,14,15,16],KeyC:[17,5,3,4,18,19,20,21,22],
 quick:[0,1,2,3,4,5]
}

export function weaponProfile(a,gun){
 const profile=profiles[gun.id==='m4a1'&&a?.suppressed?.m4a1?'m4a1_sil':gun.id]
 const mine=tuned[gun.id]?retuned(profile,tuned[gun.id]):profile
 return gun.custom?own(mine,gun.custom):mine
}
const balanced=new Map()
function retuned(profile,damage){
 if(!balanced.has(profile))balanced.set(profile,{...profile,damage})
 return balanced.get(profile)
}
const owned=new WeakMap()
function own(profile,custom){
 let mine=owned.get(custom)
 if(!mine)owned.set(custom,mine=new Map())
 if(!mine.has(profile)){
  const {damage=profile.damage,falloff=profile.falloff,penetration=1}=custom
  mine.set(profile,{...profile,damage,falloff,penetration:profile.penetration*penetration})
 }
 return mine.get(profile)
}
const alternate=(a,gun,zoomed)=>gun.id==='usp'||gun.id==='m4a1'?a.suppressed?.[gun.id]:
 gun.id==='famas'||gun.id==='glock18'?a.modes?.[gun.id]:zoomed
export function firingMode(a,gun,zoomed){
 const r=weaponProfile(a,gun)
 return alternate(a,gun,zoomed)&&r.alt||r.primary
}
// Both games' accuracy settings side by side. `move` is kept apart, as it grows differently.
const settings=new WeakMap()
const parts=[0,1,2,3,5]
export function accuracy(a,gun,zoomed){
 const go=firingMode(a,gun,zoomed),classic=steadiness[gun.id]
 const much=share(a,'accuracy')
 let sets=settings.get(go)
 if(!sets)settings.set(go,sets=new Map())
 let set=sets.get(much)
 if(!set){
  const source=alternate(a,gun,zoomed)&&classic.alt||classic.primary
  const [spread,stand,crouch,,fire]=source.map((x,j)=>blend(x,go[parts[j]],much))
  sets.set(much,set={spread,stand,crouch,fire,move:[source[3],go[3]]})
 }
 return set
}
export function cycleTicks(a,gun){
 if(gun.custom?.rate)return 3600/gun.custom.rate
 const cycle=weaponProfile(a,gun).cycle
 // One detachable M4 in the classic model. Preserve part of the slower suppressed cadence.
 const go=gun.id==='m4a1'?(profiles.m4a1.cycle+cycle)/2:cycle
 // In Source the AUG and SG 552 fire slower through the scope.
 const source=a?.scoped&&gun.group==='Rifles'&&scopes[gun.id]?.135:bullets[gun.id].cycle
 return blend(source,go,share(a,'damage'))*60
}
export function runFraction(a,zoomed){
 const speed=Math.hypot(a.p[3],a.p[4])
 const max=a.loadout?limit(a,{zoom:zoomed}):220
 return Math.max(0,Math.min(1,(speed/max-.34)/.61))
}
// Which damage row Source uses: silencers and burst fire have their own.
export function classicDamage(a,gun){
 const set=bullets[gun.id]
 const measured=set.alt&&alternate(a,gun)?set.alt:set.damage,custom=gun.custom
 const usual=tuned[gun.id]?[tuned[gun.id],measured[1]]:measured
 return custom?[custom.damage??usual[0],custom.falloff??usual[1]]:usual
}
// Twice the share of damage that armor lets through.
export const armorRatio=(a,gun)=>gun.custom?.armorPiercing!==undefined?2*gun.custom.armorPiercing:blend(bullets[gun.id].armorRatio,weaponProfile(a,gun).armorRatio,share(a,'damage'))
// Share of CS:GO's running error at a speed: it rises steeply once you run and evenly
// while you walk (test/reference/accuracy). Source's always rises evenly.
export function runError(a,zoomed){
 const t=runFraction(a,zoomed)
 return a.walking?t:t**.25
}
// Share of the takeoff error at a vertical speed: full at takeoff and landing, none at the
// top of the jump. Longer falls add up to twice as much. Fitted to test/reference/accuracy.
const takeoff=Math.sqrt(302)
export const airError=speed=>Math.max(0,Math.min(2,(Math.sqrt(Math.abs(speed))/takeoff-.25)/.75))
export function inaccuracy(a,gun,zoomed){
 const {stand,crouch,move}=accuracy(a,gun,zoomed)
 const running=blend(move[0]*runFraction(a,zoomed),move[1]*runError(a,zoomed),handling(a,'accuracy',gun.id))
 // The lasting part of the airborne error is in bloom, so it outlives the landing. See unsettle.
 const air=a.p[6]?0:weaponProfile(a,gun).jumpInitial*airError(a.p[5])
 return ((a.p[6]&&a.p[7]===54?crouch:stand)+running+air+(a.bloom||0))*.001*(gun.custom?.spread??1)
}
export const ownSpread=(a,gun,zoomed)=>accuracy(a,gun,zoomed).spread*.001*(gun.custom?.spread??1)
export const shotSpread=(a,gun,zoomed)=>ownSpread(a,gun,zoomed)+inaccuracy(a,gun,zoomed)
// One tracer per this many bullets, 0 for none (TracerFrequency, test/reference/weapons).
export function tracerEvery(code){
 const gun=shop[code]
 if(!gun?.cap||gun.group==='Snipers'||code==='elite')return 0
 return gun.group==='Rifles'||gun.group==='SMGs'?3:1
}
