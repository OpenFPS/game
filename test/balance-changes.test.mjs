// Where this game differs from both others on purpose.
import test from 'node:test'
import assert from 'node:assert/strict'
import {hitDamage} from '../runtime/ballistics.mjs'
import {cycleTicks,drawTicks,reloadTicks,shop,shotSpread,weaponProfile} from '../runtime/public/catalog.js'
import {limit} from '../runtime/public/movement.js'
import {mixture,stock,told} from '../runtime/public/mix.js'
test('the P228 does 40 up close, whatever the mix, and says so',()=>{
 for(const mix of [undefined,0,.5,1]){
  const a={mix:mixture(mix),suppressed:{},modes:{}}
  assert.ok(Math.abs(hitDamage(shop.p228,'chest',0,a)-40)<1e-9);assert.ok(hitDamage(shop.p228,'chest',1000,a)<40)
 }
 assert.equal(shop.p228.damage,40);assert.equal(weaponProfile({},shop.p228).damage,40)
 assert.equal(hitDamage({...shop.p228,custom:{damage:10}, damage:10},'chest',0,{mix:mixture(0),suppressed:{},modes:{}}),10,'a mod may still change it')
})
test('the AWP handles three quarters like CS:GO, and kills and fires as before',()=>{
 const holding=(mix,v=0,more)=>({mix,suppressed:{},modes:{},loadout:['awp'],weapon:0,p:[0,0,0,v,0,0,1,72],...more})
 const now=holding(stock),source=holding(mixture(0)),go=holding(mixture(1)),even=holding({...stock,awp:.25})
 assert.deepEqual([source,even,now,go].map(a=>limit(a,{})),[210,207.5,202.5,200])
 assert.deepEqual([source,even,now,go].map(a=>limit(a,{zoom:true})),[150,137.5,112.5,100])
 assert.deepEqual([source,even,now,go].map(a=>drawTicks('awp',a)),[60,64,71,75])
 // A slow step costs more aim than before.
 assert.ok(shotSpread(holding(stock,60),shop.awp,true)>1.5*shotSpread(holding({...stock,awp:.25},60),shop.awp,true))
 for(const f of [a=>cycleTicks(a,shop.awp),a=>reloadTicks('awp',a),a=>shotSpread(a,shop.awp,true),a=>shotSpread(a,shop.awp,false),
  a=>hitDamage(shop.awp,'chest',800,a),a=>hitDamage(shop.awp,'leg',800,a)])assert.equal(f(now),f(even))
 // The other guns do not notice.
 for(const id of Object.keys(shop).filter(id=>shop[id].cap&&id!=='awp')){
  const [a,b]=[stock,{...stock,awp:0}].map(mix=>holding(mix,100,{loadout:[id]}))
  for(const f of [a=>limit(a,{}),a=>limit(a,{zoom:true}),a=>drawTicks(id,a),a=>shotSpread(a,shop[id],true)])assert.equal(f(a),f(b),id)
 }
})
test('an AWP moves by the rules of a host that does not know its share, and by CS:GO\'s own where those are asked for',()=>{
 const {awp,...old}=stock,a={mix:told(old),loadout:['awp'],weapon:0,p:[0,0,0,0,0,0,1,72]}
 assert.equal(awp,.75);assert.deepEqual([limit(a,{}),limit(a,{zoom:true}),drawTicks('awp',a)],[210,150,64])
 const go={...a,game:'csgo',mix:mixture(undefined,'csgo')}
 assert.deepEqual([limit(go,{}),limit(go,{zoom:true}),drawTicks('awp',go)],[200,100,75])
 const own={...a,mix:stock,guns:{awp:{...shop.awp,custom:{runSpeed:405}}}}
 assert.deepEqual([limit(own,{}),limit(own,{zoom:true})],[405,225])
})
