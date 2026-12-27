// Whose skin a gun wears.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Match} from '../runtime/match.mjs'
import {recover} from '../runtime/equipment.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
import {earnedStyle,finishes,ownStyle,packParts,packStyle,partNames,sizes,supportsStyle,textured,turns,unpackParts,unpackStyle,validStyle,weapons} from '../runtime/public/collection.js'
import {validCommand} from '../runtime/input.mjs'
import {packLoadout,unpackLoadout} from '../runtime/profile-data.mjs'
const finish=(m,id)=>JSON.parse(snapshot(m,m.players.map(()=>''),m.players.map(()=>true),m.players.map(()=>0))).players[id].finish??0
test('an AK taken from an enemy keeps their skin, in later rounds too',()=>{
 const m=new Match(1,0,null),[t,ct]=m.players;t.paint=1
 const skin=ownStyle(t,'ak47')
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
test('bots draw a paint for every gun, and other ones every round',()=>{
 const m=new Match(5,0,null),all=()=>m.players.map(a=>weapons.map(code=>ownStyle(a,code))),before=all()
 for(const styles of before)styles.forEach((id,i)=>{assert.ok(supportsStyle(weapons[i],id),weapons[i]+' '+id);assert.ok(unpackStyle(id)[0]>0)})
 assert.ok(new Set(before.flat()).size>200,'they differ between bots and guns')
 m.respawn(3);assert.deepEqual(all(),before,'the same until the round ends')
 const rounds=[before]
 for(let k=0;k<5;k++){m.reset();rounds.push(all())}
 for(const id of m.players.keys())assert.ok(new Set(rounds.map(r=>r[id].join())).size===6,'bot '+id)
 assert.notDeepEqual(new Match(5,0,null).players.map(a=>ownStyle(a,'ak47')),m.players.map(a=>ownStyle(a,'ak47')),'another match, other skins')
})
test('a player without skins has none',()=>{
 const m=new Match(1,0,null);m.players[0].style={skins:{},models:[0,0]}
 assert.equal(finish(m,0),0);assert.equal(ownStyle(m.players[0],'ak47'),0)
})
test('a style without a size or rotation is the same number as before',()=>{
 for(const ids of [[0],[5,0,0],[31,31,31,31,31,31],[2,4,0,26]]){
  const style=packStyle(...ids)
  assert.equal(style,ids.reduce((n,id,i)=>n|id<<5*i,0));assert.ok(validStyle(style))
 }
})
test('every finish, size and rotation survives packing, in one form only',()=>{
 for(let id=0;id<finishes.length;id++)for(let size=0;size<sizes.length;size++)for(let turn=0;turn<turns;turn++){
  const parts=Array.from({length:6},(_,i)=>i%2?{id,size,turn}:{id:(id+i)%finishes.length,size:0,turn:0}),style=packParts(parts)
  assert.ok(validStyle(style),String(style));assert.ok(typeof style==='number'||style.length<=14)
  const back=unpackParts(style)
  assert.deepEqual(back[1],textured(id)?{id,size,turn}:{id,size:0,turn:0});assert.equal(packParts(back),style)
 }
})
test('a style the game could not have written is refused',()=>{
 const big=packParts([{id:33,size:2,turn:3}])
 for(const bad of ['',' ','0','5','0'+big,big+'!','_'.repeat(14),'_'.repeat(15),'<b>',-1,1.5,2**30,NaN,null,undefined,{},[],true])assert.equal(validStyle(bad),false,String(bad))
 assert.equal(supportsStyle('knife',packParts([{},{},{},{id:33}])),false,'a knife has three parts')
})
test('the largest loadout fits in the message that carries it',()=>{
 const data=unpackLoadout(''),part={id:finishes.length-1,size:7,turn:23}
 for(const code of weapons){
  data.kills[code]=1000;data.legacyKills[code]={original:1000,previous:1000}
  data.skins[code]=packParts(Array(partNames(code).length+1).fill(part))
 }
 const text=packLoadout(data)
 assert.ok(text.length<=880,String(text.length));assert.deepEqual(unpackLoadout(text).skins,data.skins)
 const join={name:'"'.repeat(16),size:5,mode:'practice',team:1,model:3,loadout:text}
 assert.ok(validCommand(join));assert.ok(JSON.stringify(join).length<=1024)
})
test('a part that is not earned falls back alone and the others keep their placing',()=>{
 const p={id:33,size:2,turn:5},style=packParts([p,{id:37,size:1,turn:1},p]),[a,b,c]=unpackParts(earnedStyle(style,200))
 assert.deepEqual([a,b.id,c],[p,0,p])
})
test('a bot gun wears exactly two finishes, split by whole parts, in many ways',()=>{
 const m=new Match(5,0,null)
 for(const code of weapons){
  const splits=new Set()
  for(let paint=0;paint<400;paint++){
   const ids=unpackParts(ownStyle({...m.players[1],style:undefined,paint},code)).slice(0,partNames(code).length+1).map(p=>p.id).filter((_,i)=>!i||partNames(code)[i-1])
   assert.equal(new Set(ids).size,2,code);assert.ok(!ids.includes(0))
   splits.add(ids.map(id=>+(id!==ids[0])).join(''))
  }
  assert.ok(splits.size>1,code)
 }
})
