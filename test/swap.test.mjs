// No way of changing weapon is quicker than changing weapon.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Match} from '../runtime/match.mjs'
import {drawTicks} from '../runtime/public/catalog.js'
import {snapshot} from '../runtime/snapshot.mjs'
function ready(){
 const m=new Match(1);m.mode=null
 const a=m.players[1];a.loadout=['m4a1','usp'];a.weapon=0;a.ammo=30;a.reserve=90;a.spare=[12,100];a.grenades={he:1,flash:0,smoke:0};a.delay=0
 m.players[0].p[0]+=4000
 const step=(more={})=>m.step([null,{yaw:0,pitch:0,f:0,r:0,weapon:a.weapon,...more}])
 step()
 return {m,a,step}
}
test('dropping a gun, putting a grenade away and throwing one all cost the full draw',()=>{
 {const {m,a}=ready();assert.equal(m.drop(1,'m4a1'),'');assert.equal(a.weapon,1);assert.equal(a.delay,drawTicks('usp',a))}
 {const {a,step}=ready();step({grenade:'he'});assert.equal(a.selected,'he');step();assert.ok(a.delay>=drawTicks('m4a1',a)-1)}
 {
  const {m,a,step}=ready();m.toss(1,'he')
  const full=a.delay;step({weapon:1})
  assert.ok(a.delay>=full-3-Math.abs(drawTicks('m4a1',a)-drawTicks('usp',a)),a.delay+' of '+full)
 }
})
test('auto-buy while fitting a silencer does not silence the other gun',()=>{
 const {m,a}=ready();a.loadout[0]='famas';a.weapon=1;a.spare=[25,90];a.ammo=12;a.cash=8000;a.buy=600;m.frame=10
 m.suppress(1);assert.ok(a.attach);const said=m.buy(1,'auto')
 if(!said){assert.equal(a.attach,0);assert.equal(a.weapon,0);assert.ok(a.delay>0)}
 else assert.fail(said)
})
test('the kill feed in a snapshot stays short however long the round',()=>{
 const m=new Match(1);m.frame=100000
 m.feed=Array.from({length:3000},(_,i)=>({from:0,to:1,weapon:'ak47',head:false,through:false,frame:i*30}))
 m.players[1].hp=0
 const {feed}=JSON.parse(snapshot(m,['a','b'],[false,false],[0,0]))
 assert.equal(feed.length,1);assert.equal(feed[0].frame,2999*30)
})
