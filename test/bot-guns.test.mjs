import test from 'node:test'
import assert from 'node:assert/strict'
import {Match} from '../runtime/match.mjs'
import {shop} from '../runtime/public/catalog.js'
const bots=Array(10).fill(null)
// What ten bots carry in each of many rounds, with a fixed starting paint and this much money.
function rounds(cash,count=40){
 const m=new Match(5,2),carried=[]
 m.players.forEach((a,i)=>a.paint=1000+i)
 for(let r=0;r<count;r++){
  for(const a of m.players)a.cash=cash
  m.step(bots);m.step(bots)
  carried.push(m.players.map(a=>[a.loadout[0],a.loadout[1],a.armor,a.team,a.cash]))
  for(const a of m.players)a.hp=0
  m.score=[0,0];m.reset()
 }
 return carried
}
test('bots buy different guns, each their own and new ones every round',()=>{
 const all=rounds(6000)
 for(const round of all){
  assert(round.every(([gun,,armor])=>gun&&armor),'Everybody with $6000 has a gun and armor')
  for(const team of [0,1]){
   const side=round.filter(a=>a[3]===team)
   assert(side.filter(a=>a[0]==='awp').length<=1,'One AWP for each team at most')
   assert(side.every(([gun])=>shop[gun].team==null||shop[gun].team===team))
  }
 }
 const guns=all.flat().map(a=>a[0]),kinds=new Set(guns)
 assert(kinds.size>=12,'Seen: '+[...kinds])
 // Rifles stay the usual choice.
 assert(guns.filter(k=>shop[k].group==='Rifles').length>guns.length*.5)
 for(let seat=0;seat<10;seat++)assert(new Set(all.map(r=>r[seat][0])).size>=5,'Seat '+seat+' keeps buying the same gun')
})
test('on the first round some bots buy a pistol and the others armor',()=>{
 const all=rounds(800).flat()
 assert(all.every(a=>!a[0]&&a[4]>=0))
 assert(new Set(all.map(a=>a[1])).size>=5)
 const armored=all.filter(a=>a[2]).length
 assert(armored>all.length*.35&&armored<all.length*.75,armored+' of '+all.length)
})
test('bots do not buy for people',()=>{
 const m=new Match(1,2);m.players[0].cash=m.players[1].cash=6000
 m.step([{yaw:0,pitch:0,f:0,r:0},null]);m.step([{yaw:0,pitch:0,f:0,r:0},null])
 assert.equal(m.players[0].loadout[0],null);assert(m.players[1].loadout[0])
})
