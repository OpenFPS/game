// Where this game differs from both others on purpose.
import test from 'node:test'
import assert from 'node:assert/strict'
import {hitDamage} from '../runtime/ballistics.mjs'
import {shop,weaponProfile} from '../runtime/public/catalog.js'
import {mixture} from '../runtime/public/mix.js'
test('the P228 does 43 up close, whatever the mix, and says so',()=>{
 for(const mix of [undefined,0,.5,1]){
  const a={mix:mixture(mix),suppressed:{},modes:{}}
  assert.ok(Math.abs(hitDamage(shop.p228,'chest',0,a)-43)<1e-9);assert.ok(hitDamage(shop.p228,'chest',1000,a)<43)
 }
 assert.equal(shop.p228.damage,43);assert.equal(weaponProfile({},shop.p228).damage,43)
 assert.equal(hitDamage({...shop.p228,custom:{damage:10}, damage:10},'chest',0,{mix:mixture(0),suppressed:{},modes:{}}),10,'a mod may still change it')
})
