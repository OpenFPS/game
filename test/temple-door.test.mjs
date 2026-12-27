import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {map,penetrate} from '../runtime/match.mjs'
import {shop} from '../runtime/public/catalog.js'
test('the temple door stops players, props and bullets where it is drawn',()=>{
 const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../runtime/public/motion.wasm',import.meta.url)))),b=readFileSync(new URL('../runtime/public/'+map.collision,import.meta.url))
 new Uint8Array(w.memory.buffer,w.buffer(),b.length).set(b);w.init(b.length/4)
 const stop=(y,h=0)=>-620-200*w.trace(-620,y,h?22:60,-200,0,0,h)-(h?16:0)
 // The leaf, the stone around it, and the outer edge.
 for(const [y,x] of [[385,-767],[310,-752],[460,-752],[270,-735],[500,-735]])assert.ok(Math.abs(stop(y)-x)<1,y+': '+stop(y))
 assert.ok(Math.abs(stop(385,72)+767)<1)
 const {stop:far}=penetrate([-620,385,60],[-1,0,0],400,shop.ak47,{suppressed:{},modes:{}});assert.ok(far<200)
})
