// Whose skin a gun wears: its last owner's until the round ends, then yours.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Match} from '../runtime/match.mjs'
import {recover} from '../runtime/equipment.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
const idle={f:0,r:0,yaw:0,pitch:0,weapon:0}
function round(own){
 const m=new Match(1,0,null),[t,ct]=m.players
 t.style={skins:{ak47:3},models:[0,0]};ct.style={skins:own,models:[0,0]}
 m.drops=[{id:9,code:'ak47',ammo:30,reserve:90,finish:3,p:ct.p.slice(0,3)}]
 assert.equal(recover(m,{trace:()=>1},ct,9),'')
 return m
}
const held=m=>{const p=JSON.parse(snapshot(m,['',''],[true,true],[0,0])).players[1];return [p.loadout[0],p.finish??0]}
for(const [what,skin] of [['your skin',5],['no skin when you use none',0]])test('an AK taken from a Terrorist wears '+what+' from the next round on',()=>{
 const own=skin?{ak47:skin}:{},m=round(own)
 assert.deepEqual(held(m),['ak47',3],'this round it stays as it was found')
 m.reset()
 // Every host hands out the skins again as a round begins.
 m.players[1].style={skins:own,models:[0,0]}
 assert.deepEqual(held(m),['ak47',skin]);m.frame=m.freeze+1
 assert.equal(m.drop(1,'ak47'),'');assert.equal(m.drops.at(-1).finish,skin,'and so it does when dropped')
})
