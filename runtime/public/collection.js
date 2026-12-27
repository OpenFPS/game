import {shop} from './catalog.js'
export const weapons=[...Object.keys(shop).filter(k=>shop[k].cap),'knife']
export const models=[['Elite Crew','Phoenix','Arctic Avengers','Guerrilla Warfare'],['Urban','SAS','GSG 9','GIGN']]
// One finish ID and one unlock threshold across all three surfaces.
export const finishes=[
 {name:'Factory',kills:0,paint:'#747c80'},
 {name:'Matte Black',kills:10,paint:'#181a1d',matte:true},
 {name:'Tidal',kills:50,paint:'#3bc6d4',print:2},
 {name:'Ember',kills:100,paint:'#e63b2c',print:3},
 {name:'Royal circuit',kills:150,paint:'#bf82ed',print:4},
 {name:'Aurum',kills:300,paint:'#f3c14c',print:5},
 {name:'Aurora',kills:400,paint:'#55ffd1',effect:1},
 {name:'Solar flare',kills:500,paint:'#ff7438',effect:2},
 {name:'Pulse',kills:600,paint:'#ff57c8',effect:3},
 {name:'Eclipse',kills:700,paint:'#ffe1a1',effect:4},
 {name:'Yellow gold',kills:1000,paint:'#ffbc36',metal:true},
 {name:'Supernova',kills:900,paint:'#ff9272',effect:8},
 {name:'White gold',kills:750,paint:'#ebe4d3',metal:true},
 {name:'Carbon',kills:150,paint:'#252933',weave:true},
 {name:'Ivory',kills:20,paint:'#f4ead2'},
 {name:'Crimson',kills:30,paint:'#c32239'},
 {name:'Cobalt',kills:50,paint:'#255bd0'},
 {name:'Jade',kills:70,paint:'#14a28c'},
 {name:'Violet',kills:100,paint:'#9051df'},
 {name:'Desert',kills:10,paint:'#b68a55'},
 {name:'Walnut',kills:220,paint:'#814322',grain:true},
 {name:'Glacier',kills:125,paint:'#a6e6ff',print:6},
 {name:'Verdigris',kills:175,paint:'#50bf95',print:7},
 {name:'Black cherry',kills:200,paint:'#be3560',print:8},
 {name:'Porcelain',kills:250,paint:'#e3edff',print:9},
 {name:'Magma',kills:350,paint:'#ff541c',print:10},
 {name:'Deep current',kills:450,paint:'#458fff',effect:5},
 {name:'Afterglow',kills:550,paint:'#b682ff',effect:6},
 {name:'Ion grid',kills:650,paint:'#c3ff43',effect:7}
]
export function equipped(a,code){
 if(a.loadout?.[a.weapon]===code&&a.picked?.[a.weapon]!=null)return a.picked[a.weapon]
 return ownStyle(a,code)
}
// What a player chose, or for a bot the paint it drew for this match.
export const ownStyle=(a,code)=>!code?0:a.style?a.style.skins[code]||0:drawn(a.paint??0,code)
function drawn(seed,code){
 let h=seed
 for(const c of code)h=Math.imul(h^c.charCodeAt(),0x01000193)
 const next=n=>{h=Math.imul(h^h>>>15,0x2c1b3c6d)+0x9e3779b9|0;return((h^h>>>13)>>>0)%n}
 const any=()=>1+next(finishes.length-1),part=()=>next(2)?any():0
 return packStyle(any(),part(),part())
}

export const finishOrder=finishes.map((_,i)=>i).sort((a,b)=>finishes[a].kills-finishes[b].kills)
export const swatches=finishes.map(f=>[f.name,parseInt(f.paint.slice(1),16)])
export const partKills=finishes.map(f=>f.kills)
// Preserve the original low 15 bits in profiles and dropped weapons.
export const packStyle=(base,primary,trim,barrel=0,silencer=0,handguard=0)=>
 base|(primary<<5)|(trim<<10)|(barrel<<15)|(silencer<<20)|(handguard<<25)
export function unpackStyle(id){
 const parts=[id&31,(id>>5)&31,(id>>10)&31]
 if(id>=32768)parts.push((id>>15)&31,(id>>20)&31,(id>>25)&31)
 return parts
}
export function supportsStyle(code,id){
 return validStyle(id)&&id<2**(5*(1+partNames(code).length))
}
export function validStyle(id){
 return Number.isInteger(id)&&id>=0&&id<2**30&&unpackStyle(id).every(i=>i<finishes.length)
}
// Ladder 40 used three nibbles with independent palettes. Retired gold
// converts to white gold on every surface. Never reinterpret it as effect 8.
export function migrateStyle(id){
 if(!Number.isInteger(id)||id<0||id>4095)return 0
 const base=id&15,parts=[0,10,12,12,13,14,15,16,17,18,19,20]
 const first=parts[(id>>4)&15],second=parts[id>>8]
 if(base>12||first==null||second==null)return 0
 return packStyle(base===11?12:base,first,second)
}
const oldBody=[0,1,5,15,30,60,3,10,22,45,100,Infinity,75,3,5,15,10,22,30,1,45]
export function bodyNeed(id,prior={}){
 const kills=finishes[id].kills
 if(id<oldBody.length&&id!==11&&((prior.original??0)>=oldBody[id]||(prior.previous??0)>=kills/10))return 0
 return kills
}
export const partNeed=bodyNeed
export function requiredKills(id,prior){
 return validStyle(id)?Math.max(...unpackStyle(id).map(i=>bodyNeed(i,prior))):Infinity
}
export function earnedStyle(id,count,prior){
 if(!validStyle(id))return 0
 return packStyle(...unpackStyle(id).map(i=>bodyNeed(i,prior)<=count?i:0))
}
export const milestones=finishOrder.slice(1).map(id=>({id,...finishes[id]}))
export const needed=(m,prior)=>bodyNeed(m.id,prior)
// Component order is shared with the packed shell selectors in pack-panels.py.
// The USP's former grip slot remains reserved for existing profiles.
const components={
 knife:['Handle','Guard'],
 usp:['Frame & grip',null,'Barrel','Silencer'],
 deagle:['Frame','Grip','Barrel','Safety'],
 elite:['Frame','Grip','Barrels'],
 glock18:['Frame','Grip','Barrel'],
 fiveseven:['Frame','Grip','Barrel','Muzzle'],
 p228:['Frame','Grip','Barrel'],
 m4a1:['Stock','Magazine','Barrel','Silencer','Handguard'],
 ak47:['Stock','Magazine','Barrel','Grip','Handguard'],
 aug:['Stock','Magazine','Barrel','Scope','Foregrip'],
 galil:['Stock','Magazine','Barrel','Grip','Handguard'],
 sg552:['Stock & grip','Magazine','Barrel','Scope','Handguard'],
 sg550:['Stock & grip','Magazine','Barrel','Scope','Handguard'],
 g3sg1:['Stock & grip','Magazine','Barrel','Scope','Handguard'],
 awp:['Stock','Magazine','Barrel','Scope','Bipod'],
 scout:['Stock','Barrel','Scope'],
 m3super90:['Stock','Pump','Barrel','Magazine tube'],
 xm1014:['Stock','Fore-end','Barrel','Magazine tube'],
 famas:['Stock','Barrel','Magazine'],
 p90:['Stock','Sight rail','Muzzle','Magazine'],
 mac10:['Grip','Magazine','Barrel','Strap'],
 mp5:['Grip','Magazine','Stock','Handguard'],
 tmp:['Suppressor','Magazine','Foregrip','Top rail'],
 ump45:['Stock','Front grip','Magazine','Side rails'],
 m249para:['Stock','Fore-end','Barrel','Feed cover']
}
export const partNames=code=>components[code]
export const hasSilencer=code=>code==='usp'||code==='m4a1'

// A finish earned on any weapon also unlocks its matching glove style.
export const gloveKills=data=>Math.max(0,...weapons.map(code=>data.kills[code]||0))
export function gloveNeed(data,id){
 if(!Number.isInteger(id)||id<0||id>=finishes.length)return Infinity
 return weapons.some(code=>bodyNeed(id,data.legacyKills?.[code])===0)?0:finishes[id].kills
}
