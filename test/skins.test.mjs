// Whose skin a gun wears.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Match} from '../runtime/match.mjs'
import {recover} from '../runtime/equipment.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
import {ownStyle,supportsStyle,unpackStyle,weapons} from '../runtime/public/collection.js'
const finish=(m,id)=>JSON.parse(snapshot(m,m.players.map(()=>''),m.players.map(()=>true),m.players.map(()=>0))).players[id].finish??0
test('an AK taken from an enemy keeps their skin, in later rounds too',()=>{
 const m=new Match(1,0,null),[t,ct]=m.players,skin=ownStyle(t,'ak47')
 ct.style={skins:{ak47:5},models:[0,0]}
 t.loadout[0]='ak47';t.weapon=0;m.frame=m.freeze+1
 assert.equal(m.drop(0,'ak47'),'')
 const [item]=m.drops;item.p=ct.p.slice(0,3)
 assert.equal(item.finish,skin,'the bot drops the gun it carried');assert.notEqual(skin,5)
 assert.equal(recover(m,{trace:()=>1},ct,item.id),'');assert.equal(finish(m,1),skin)
 m.reset();m.players[1].style={skins:{ak47:5},models:[0,0]}
 assert.equal(m.players[1].loadout[0],'ak47');assert.equal(finish(m,1),skin)
 m.drops=[];m.frame=m.freeze+1
 assert.equal(m.drop(1,'ak47'),'');assert.equal(m.drops[0].finish,skin)
})
test('bots draw a paint for every gun and keep it for the match',()=>{
 const m=new Match(5,0,null),all=()=>m.players.map(a=>weapons.map(code=>ownStyle(a,code))),before=all()
 for(const styles of before)styles.forEach((id,i)=>{assert.ok(supportsStyle(weapons[i],id),weapons[i]+' '+id);assert.ok(unpackStyle(id)[0]>0)})
 assert.ok(new Set(before.flat()).size>200,'they differ between bots and guns')
 m.reset();assert.deepEqual(all(),before);m.respawn(3);assert.deepEqual(all(),before)
 assert.notDeepEqual(new Match(5,0,null).players.map(a=>ownStyle(a,'ak47')),m.players.map(a=>ownStyle(a,'ak47')),'another match, other skins')
})
test('a player without skins has none',()=>{
 const m=new Match(1,0,null);m.players[0].style={skins:{},models:[0,0]}
 assert.equal(finish(m,0),0);assert.equal(ownStyle(m.players[0],'ak47'),0)
})
