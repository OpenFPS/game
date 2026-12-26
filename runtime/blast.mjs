// What an exploding HE grenade or flashbang does to one player.
//
// Rules and numbers were measured by setting off grenades around a player in CS:GO 1.35.8.0 and
// in Counter-Strike: Source, with and without walls between them. test/reference/blast holds the
// recordings. The `grenades` setting of mix.js says how much of each to use.
import {heProfile} from './public/weapon-data.js'
import {blend,share} from './public/mix.js'
// The blast is the same in both games but for one point of damage.
const CLASSIC={damage:100,armorRatio:1.475}
export const heArmorRatio=rules=>blend(CLASSIC.armorRatio,heProfile.armorRatio,share(rules,'grenades'))
const LIFT=1                 // grenades go off one unit above where they lie
const AIM=.85                // the blast is measured to a point up to 30% below the eyes: the average
const FLASH={reach:3000,strength:3.55}
// How directly you look at the flash -> how long you are blind, per unit of strength.
const FACING=[[.6,2.5],[.3,1.75],[-.2,1],[-1,.5]]
const FADE=1.4
// Source's flash is stronger, reaches half as far and does not get around corners.
const CLASSIC_FLASH={reach:1500,strength:4},CLASSIC_FACING=[[.5,2.5],[-.5,1.75],[-1,1]]

// The bomb. It goes through walls, and lies as the map leaves it: 500 damage. test/reference/blast/css-c4.json
const BOMB={damage:500,range:1750}
export function bombDamage(at,{p,eyes}){
 const r=away(add(at,[0,0,LIFT]),add(p,[0,0,eyes*AIM]))
 return r<BOMB.range?BOMB.damage*Math.exp(-4.5*(r/BOMB.range)**2):0
}

const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const away=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
// `reach(from,to)` is the share of the way that is free, 0 to 1.
const clear=(reach,a,b)=>reach(a,b)>=1

// How much of the body the blast can see. Eyes count most, then head and feet, then the sides.
export function exposure(at,{p,eyes,yaw},reach){
 const side=[-Math.sin(yaw)*16,Math.cos(yaw)*16,0],head=[p[0],p[1],p[2]+eyes]
 const parts=[[.4,head],[.2,add(p,[0,0,71])],[.2,p],[.1,add(head,side)],[.1,add(head,side,-1)]]
 return parts.reduce((sum,[share,to])=>sum+(clear(reach,at,to)?share:0),0)
}
export function heDamage(at,player,reach,rules){
 at=add(at,[0,0,LIFT])
 const r=away(at,add(player.p,[0,0,player.eyes*AIM]))
 if(r>=heProfile.range)return 0
 return blend(CLASSIC.damage,heProfile.damage,share(rules,'grenades'))*Math.exp(-4.5*(r/heProfile.range)**2)*exposure(at,player,reach)
}
// Light also gets around corners: with the eyes hidden, it tries one step up and one to each side.
function light(at,eye,reach){
 if(clear(reach,at,eye))return 1
 const to=add(eye,at,-1),flat=Math.hypot(to[0],to[1])||1,long=Math.hypot(...to)||1
 const right=[to[1]/flat,-to[0]/flat,0],up=[-to[0]*to[2]/(flat*long),-to[1]*to[2]/(flat*long),flat/long]
 let share=0
 for(const step of [add([0,0,0],up,50),add(add([0,0,0],right,75),up,10),add(add([0,0,0],right,-75),up,10)]){
  const turn=add(at,step,reach(at,add(at,step)))
  if(clear(reach,turn,eye))share+=1/6
 }
 return share
}
// Seconds until sight is back. `pitch` is up-positive, in radians.
export function flashTime(from,{p,eyes,yaw,pitch},reach,rules){
 const much=share(rules,'grenades'),at=add(from,[0,0,LIFT])
 const eye=[p[0],p[1],p[2]+eyes],r=away(at,eye)
 if(r>=FLASH.reach)return 0
 const facing=r?((at[0]-eye[0])*Math.cos(yaw)*Math.cos(pitch)+(at[1]-eye[1])*Math.sin(yaw)*Math.cos(pitch)+(at[2]-eye[2])*Math.sin(pitch))/r:1
 const time=(flash,table,seen)=>Math.max(0,flash.strength*(1-r/flash.reach))*seen*(table.find(([least])=>facing>=least)??table.at(-1))[1]/FADE
 const go=much?time(FLASH,FACING,light(at,eye,reach)):0
 return much<1?blend(time(CLASSIC_FLASH,CLASSIC_FACING,clear(reach,at,eye)?1:0),go,much):go
}
