// The crosshair others see while they watch a player.
import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,shapes,scopes,packLook,readLook,lookOf} from '../runtime/public/look.js'
import {Match} from '../runtime/match.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
test('a crosshair survives the trip, in one form only',()=>{
 for(const shape in shapes)for(const scope in scopes){
  const style={...defaults,shape,scope,color:'#0a1b2c',scopeColor:'#ffffff',length:24,gap:0,dot:true,dynamic:false}
  assert.deepEqual(readLook(packLook(style)),style)
 }
 const odd=packLook({shape:'__proto__',color:'red',length:1e9,gap:-4,width:NaN,alpha:'x',scope:7,scopeColor:'url(x)'})
 assert.ok(readLook(odd),odd)
 const good=packLook(defaults)
 for(const bad of [good+' ',' '+good,good+'.1',good.replace('7','07'),good.replace('bfff61','BFFF61'),good.replace('7','99'),'9'+good.slice(1),good.replace('bfff61','<b>'),'','.'.repeat(12),'1'.repeat(500),null,7,{},[]])assert.equal(readLook(bad),null,String(bad))
})
test('bots draw a crosshair each, and another one every round',()=>{
 const m=new Match(5,0,null),all=()=>m.players.map(lookOf),before=all()
 for(const text of before)assert.ok(readLook(text),text)
 assert.ok(new Set(before).size>7);m.respawn(2);assert.deepEqual(all(),before);m.reset();assert.notDeepEqual(all(),before)
 const seen=[new Set(),new Set()]
 for(let paint=0;paint<300;paint++){const l=readLook(lookOf({paint}));seen[0].add(l.shape);seen[1].add(l.scope)}
 assert.equal(seen[0].size,Object.keys(shapes).length);assert.equal(seen[1].size,Object.keys(scopes).length)
})
test('teammates are told the crosshair and the zoom, the other side is not',()=>{
 const m=new Match(2,0,null),[a]=m.players
 a.style={skins:{},models:[0,0],look:packLook(defaults)};a.scoped=true;a.deepScope=true
 const told=team=>JSON.parse(snapshot(m,m.players.map(()=>''),m.players.map(()=>true),m.players.map(()=>0),team)).players[0]
 assert.equal(told(0).look,a.style.look);assert.equal(told(0).zoom,2)
 assert.equal(told(1).look,undefined);assert.equal(told(1).zoom,undefined)
 a.style.look=undefined;assert.equal(told(0).look,undefined)
})
