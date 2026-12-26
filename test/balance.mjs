// How even the guns are for a given mix of the two games: `npm run balance` compares several,
// `npm run balance -- '{"damage":0.75,"recoil":1}'` tries one. Not a test.
//
// Made-up players stand still and shoot each other with the game's own shooting code. They aim at
// the chest or head with some error and pull against part of the recoil. Every gun then
// meets every other of its class.
import {fork} from 'node:child_process'
import {recoil,cool,recoverAccuracy,shotOffset,hitDamage,intersectPlayer} from '../runtime/ballistics.mjs'
import {damage} from '../runtime/economy.mjs'
import {calm,settle} from '../runtime/public/recoil.js'
import {shop,cycleTicks,armorRatio} from '../runtime/public/catalog.js'
import {mixture} from '../runtime/public/mix.js'
import {reset} from '../runtime/public/handling.js'

const classes={
 rifles:['galil','famas','ak47','m4a1','sg552','aug'],
 smgs:['tmp','mac10','mp5','ump45','p90'],
 pistols:['glock18','usp','p228','deagle','elite','fiveseven']
}
const duels=120,limit=240,ranges=[250,500,900,1500]
const players=[{control:.25,hand:.01},{control:.55,hand:.006},{control:.85,hand:.003,head:true}]

function random(s){return()=>{
 s=s+0x6D2B79F5|0
 let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t
 return((t^t>>>14)>>>0)/4294967296
}}
const normal=r=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(2*Math.PI*r())

// Ticks until the target is dead, or Infinity.
function fight(id,mix,range,{control,hand,head},armored,r){
 const gun=shop[id]
 const a={mix,...calm(),p:[0,0,0,0,0,0,1,72],loadout:gun.slot?[null,id]:[id,'glock18'],weapon:gun.slot,
  burst:0,heat:0,cooling:0,rest:99,bloom:0,shots:0,suppressed:{m4a1:true,usp:true},modes:{},scoped:false}
 const target={hp:100,armor:armored?100:0,helmet:armored,p:[range,0,0,0,0,0,1,72],yaw:Math.PI}
 const up=((head?65:47)-64)/range+normal(r)*hand,left=normal(r)*hand
 const burst=gun.fullAuto?range>1400?3:range>800?6:99:1
 let ammo=gun.cap,run=0,due=0
 for(let t=0;t<limit;t++){
  if(t){
   a.rest++;if(a.rest>(reset[id]??14))a.burst=0
   settle(a,1);cool(a,gun);recoverAccuracy(a,gun)
  }
  if(t<due||!ammo)continue
  // Far away they fire short bursts and wait for the kick to pass.
  if(run>=burst){if(Math.hypot(a.recoil,a.drift)>.012)continue;run=0}
  const seed=Math.floor(r()*4e9)|1,shell={hp:0}
  ammo--;run++
  for(let pellet=0;pellet<gun.pellets;pellet++){
   const [x,y]=shotOffset(a,gun,false,seed,pellet)
   const v=[1,left+a.drift*(1-control)+x+normal(r)*hand*.35,up+a.recoil*(1-control)+y+normal(r)*hand*.35]
   const hit=intersectPlayer([0,0,64],v.map(c=>c/Math.hypot(...v)),target)
   if(hit.region&&hit.range<Infinity)damage(target,hitDamage(gun,hit.region,hit.range,a),hit.region,armorRatio(a,gun),gun.pellets>1?shell:undefined)
  }
  recoil(a,gun,false,seed);a.shots++
  if(!target.hp)return t
  due=t+Math.max(1,Math.round(cycleTicks(a,gun)))
 }
 return Infinity
}
// Share of duels that `a` wins, given sorted kill times.
function beats(a,b){
 let won=0,lo=0,hi=0
 for(const t of a){
  while(hi<duels&&b[hi]<=t)hi++
  while(lo<duels&&b[lo]<t)lo++
  won+=t<Infinity?duels-hi+.5*(hi-lo):.5*(duels-lo)
 }
 return won/duels/duels
}
function evaluate(mix,seed){
 const times={},rates={},spread={}
 for(const id of Object.values(classes).flat()){
  times[id]=[]
  for(const range of ranges)for(const p of players)for(const armored of [false,true]){
   const r=random(range+7777*seed)
   times[id].push(Array.from({length:duels},()=>fight(id,mix,range,p,armored,r)).sort((x,y)=>x-y))
  }
 }
 const rate=(a,b)=>times[a].reduce((s,t,k)=>s+beats(t,times[b][k]),0)/times[a].length
 for(const [name,guns] of Object.entries(classes)){
  for(const a of guns)rates[a]=guns.filter(b=>b!==a).reduce((s,b)=>s+rate(a,b),0)/(guns.length-1)
  spread[name]=Math.sqrt(guns.reduce((s,a)=>s+(rates[a]-.5)**2,0)/guns.length)
 }
 return {rates,spread}
}

if(process.send)process.on('message',({mix,seed})=>process.send(evaluate(mixture(mix),seed)))
else{
 const asked=process.argv[2]&&JSON.parse(process.argv[2]),seeds=[1,2,3]
 const mixes=asked!==undefined?[asked]:[0,.25,.5,1,{damage:.75,recoil:1},{damage:.5,recoil:1},{damage:1,recoil:.5}]
 mixes.forEach(m=>mixture(m))
 const jobs=mixes.flatMap((mix,row)=>seeds.map(seed=>({mix,seed,row}))),done=mixes.map(()=>[])
 await Promise.all(Array.from({length:Math.min(4,jobs.length)},()=>new Promise((finish,fail)=>{
  const child=fork(new URL(import.meta.url))
  let job
  const next=()=>{job=jobs.shift();if(job)child.send(job);else{child.disconnect();finish()}}
  child.on('message',result=>{done[job.row].push(result);next()}).on('error',fail)
   .on('exit',code=>code&&fail(Error('A worker stopped')))
  next()
 })))
 const mean=l=>l.reduce((s,x)=>s+x,0)/l.length
 console.log('Spread of win rates. 0 is perfectly even.\n')
 console.log('rifles smgs   pistols | all    mix (0 Source, 1 CS:GO)')
 mixes.forEach((mix,row)=>{
  const each=Object.keys(classes).map(c=>mean(done[row].map(d=>d.spread[c])))
  console.log(each.map(x=>x.toFixed(3).padEnd(6)).join(' '),' |',mean(each).toFixed(3),' ',JSON.stringify(mix))
 })
 if(asked!==undefined){
  console.log('\nShare of duels won within the class')
  for(const guns of Object.values(classes))console.log(guns.map(g=>g+' '+mean(done[0].map(d=>d.rates[g])).toFixed(2)).join('  '))
 }
}
