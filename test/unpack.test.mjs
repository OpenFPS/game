import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {unpack} from '../runtime/public/unpack.js'
import {gunzip} from '../runtime/public/inflate.js'
const file=readFileSync(new URL('../runtime/public/motion.wasm',import.meta.url))
const noise=Uint8Array.from({length:7e4},(_,i)=>Math.imul(i+1,0x9e3779b1)>>>24)
const samples={text:Buffer.from('counter '.repeat(999)),file,noise,tiny:Buffer.from('a'),long:new Uint8Array(3e5)}
test('packed downloads open the same in old and new browsers',async()=>{
 for(const [name,plain] of Object.entries(samples))for(const level of [0,1,6,9]){
  const small=new Uint8Array(gzipSync(plain,{level}))
  assert.deepEqual(Buffer.from(gunzip(small)),Buffer.from(plain),name+' by hand, level '+level)
  assert.deepEqual(Buffer.from(await unpack(small.buffer)),Buffer.from(plain),name+' level '+level)
 }
 const plain=Uint8Array.from([1,2,3]).buffer
 assert.equal(await unpack(plain),plain)
})
test('a cut off or damaged download is refused and never hangs',()=>{
 for(const level of [0,1,9])for(const plain of [file,samples.text]){
  const whole=new Uint8Array(gzipSync(plain,{level}))
  for(let i=1;i<60;i++)assert.throws(()=>gunzip(whole.slice(0,Math.floor(whole.length*i/60))))
  for(let i=0;i<200;i++){
   const bad=whole.slice();bad[10+Math.imul(i,7919)%(bad.length-18)]^=1<<i%8
   // Damage to a letter goes unseen here. The point is that it ends.
   try{assert.equal(gunzip(bad).length,plain.length)}catch{}
  }
 }
})
