// Bots must not be where they were last time. Shared by the tests of both maps.
import test from 'node:test'
import assert from 'node:assert/strict'
const {Match,site,plantable,map}=await import('../runtime/match.mjs')
const {plan,found,hold,plantSpot,outline}=await import('../runtime/tactics.mjs'),{mapInfo,teamSize}=await import('../runtime/public/maps.js')
export function bots(team){
 test('every area of the map has places to hold, inside it and with something to watch',()=>{
  for(const [name,[x,y,,r]] of Object.entries(plan.areas)){
   const spots=found()[name];assert(spots.length>=3,name+' has only '+spots.length)
   for(const p of spots)assert(Math.hypot(p.at[0]-x,p.at[1]-y)<=r&&p.watch.length&&p.watch.every(Number.isFinite),name)
  }
  for(const names of [...plan.splits,...Object.values(plan.next)])for(const n of names)assert(plan.areas[n],'No area '+n)
  assert(plan.splits.every(s=>s.length===5))
 })
 test('defenders stand somewhere else every round, and not on top of each other',()=>{
  const m=new Match(5,0);m.spreadSeed=4321
  const side=m.players.filter(a=>a.team===team),used=new Map(side.map(a=>[a.id,new Set()])),teams=[]
  for(m.round=1;m.round<=8;m.round++){
   const stands=side.map(a=>hold(a,m));teams.push(stands.map(q=>q.area).join())
   for(const [i,a] of side.entries())used.get(a.id).add(stands[i].at.join())
   assert.equal(new Set(stands.map(q=>q.at.join())).size,5)
   if(m.round>1)assert.notEqual(teams.at(-1),teams.at(-2))
  }
  for(const s of used.values())assert(s.size>=6,'One of them had '+s.size+' places in 8 rounds')
  // Two matches are never alike either.
  const other=new Match(5,0);other.spreadSeed=99;assert.notDeepEqual(other.players.filter(a=>a.team===team).map(a=>hold(a,other).at),side.map(a=>{a.stand=null;m.round=1;return hold(a,m).at}))
 })
 test('a map nobody has written a plan for gets one from its spawns',()=>{
  const own=outline(map.spawns)
  assert.deepEqual(Object.keys(own).sort(),Object.keys({attack:0,cutoff:0,...plan}).sort())
  for(const names of [...own.splits,...Object.values(own.next)])for(const n of names)assert(own.areas[n].every(Number.isFinite))
 })
 test('a match is five against five unless somebody picks another size',()=>{
  assert.equal(mapInfo.size,5)
  for(const n of [undefined,0,6,'3',null])assert.equal(teamSize(n),5)
  for(const n of [1,2,3,4,5])assert.equal(teamSize(n),n)
 })
}
export {test,assert,Match,plantSpot,plantable,site}
