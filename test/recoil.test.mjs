import test from 'node:test'
import assert from 'node:assert'
import {recoil} from '../runtime/ballistics.mjs'
import {mixture} from '../runtime/public/mix.js'
import {calm,settle,seen,feel} from '../runtime/public/recoil.js'
import {shop,cycleTicks,scopes} from '../runtime/public/catalog.js'

// Full sprays in CS:GO, in degrees: height, width, rounds. From csstats.gg/spray-patterns
// (the CS2 value plus the stated difference). The AUG and SG 552 are left out: their
// published sizes belong to an older weapon table.
const measured={ak47:[11.75,7.38,30],m4a1:[9.44,6.56,30],galil:[7.81,7.38,35],famas:[7.43,5.06,25],
 ump45:[9.63,3.63,25],mp5:[6.57,3.56,30],tmp:[9.81,7.44,30],p90:[7.88,6.31,50]}
const deg=180/Math.PI,size=list=>[0,1].map(j=>(Math.max(...list.map(p=>p[j]))-Math.min(...list.map(p=>p[j])))*deg)
function spray(id,rounds,seed=1,mix){
 const a={mix,...calm(),p:[0,0,0,0,0,0,1,72],loadout:[id],weapon:0,burst:0,shots:0,suppressed:{},modes:{}},out=[]
 let due=0
 for(let k=0;out.length<rounds;k++){
  if(k){a.rest++;settle(a,1)}
  if(k>=due-1e-9){out.push({go:a.go.slice(),bullet:[a.recoil,a.drift],view:seen(a)});recoil(a,shop[id],false,seed^out.length);due+=cycleTicks(a,shop[id])}
 }
 return {out,a}
}
test('the CS:GO half reproduces measured sprays',()=>{
 for(const [id,[h,w,n]] of Object.entries(measured)){
  const [up,side]=size(spray(id,n,1,mixture(1)).out.map(s=>s.go))
  assert.ok(Math.abs(up/h-1)<.05,`${id} height ${up.toFixed(2)}, measured ${h}`)
  assert.ok(Math.abs(side/w-1)<.12,`${id} width ${side.toFixed(2)}, measured ${w}`)
 }
})
test('the first bullet goes where you aim, and the view climbs less than the bullets',()=>{
 const {out}=spray('ak47',30),last=out.at(-1)
 assert.deepEqual(out[0].bullet,[0,0])
 assert.ok(last.view[0]<last.bullet[0]*.9&&last.view[0]>last.bullet[0]*feel.tracking)
})
test('recoil settles after the trigger is released, in whole or part ticks alike',()=>{
 const {a}=spray('ak47',30),b=structuredClone({go:a.go,push:a.push,source:a.source,flick:a.flick})
 settle(a,3);settle(b,2.5);settle(b,.5)
 assert.ok(Math.abs(a.recoil-b.recoil)<.002)
 for(let k=0;k<90;k++)settle(a,1)
 assert.equal(a.recoil,0);assert.equal(a.drift,0)
})
test('every scoped gun has zoom levels',()=>{
 for(const gun of Object.values(shop))if(gun.group==='Snipers')assert.equal(scopes[gun.id].length,2)
})
