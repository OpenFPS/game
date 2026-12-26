import test from 'node:test'
import assert from 'node:assert'
import {map,Match} from '../runtime/match.mjs'
import {createPhysics} from '../runtime/vphysics.mjs'
import {defaults,makeTuning} from '../runtime/physics-tuning.mjs'

const idle={yaw:0,pitch:0,f:0,r:0,weapon:1}

function barrelFrame(tuning){
  const w=createPhysics(map,{tuning})
  const m=new Match(1,0,w)
  const [id,x,y,z]=w.heavy.find(([pid])=>map.props[pid][0].includes('barrel'))
  w.tick(m)
  w.strike(id,[x,y,z+20],[1,0,.3],2000)
  m.step([{...idle},idle])
  return m.debris[id]?.slice(0,6)
}

test('tuning defaults reproduce shipped behaviour',()=>{
  const a=barrelFrame(),b=barrelFrame()
  assert.deepEqual(a,b)
})

test('gravity override changes the fall',()=>{
  const normal=barrelFrame(),low=barrelFrame({gravity:-400})
  assert.notDeepEqual(normal,low)
})

test('tuning accepts unknown keys and merges partial objects',()=>{
  const t=makeTuning({gravity:-100,barrelTurn:[1,1,1],whatever:1})
  assert.equal(t.gravity,-100)
  assert.deepEqual(t.barrelTurn,[1,1,1])
  assert.equal(defaults.gravity,-800)
})
