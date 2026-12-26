import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Match,map} from '../runtime/match.mjs'
import {Range} from '../mods/quickdraw/rules.mjs'
import config from '../mods/quickdraw/config.json' with {type:'json'}

test('every lane has a clear shot through the configured depth rotation',()=>{
  const read=name=>readFileSync(new URL('../runtime/public/'+name,import.meta.url))
  const w=new WebAssembly.Instance(new WebAssembly.Module(read('motion.wasm'))).exports
  const data=read(map.collision)
  new Uint8Array(w.memory.buffer,w.buffer(),data.length).set(data)
  w.init(data.length/4)
  const range=new Range()
  const match=new Match(5,90,null,range)
  for(let i=0;i<config.distances.length*2;i++){
    const [x,y,z]=range.info.target
    assert.equal(y-1000,config.distances[i%config.distances.length])
    for(const {p} of match.players){
      const eye=p[2]+64
      assert.equal(w.trace(p[0],p[1],eye,x-p[0],y-p[1],z-eye,0),1)
    }
    range.next(match)
  }
})
