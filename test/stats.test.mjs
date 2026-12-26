import test from 'node:test'
import assert from 'node:assert/strict'
import {Range} from '../mods/quickdraw/rules.mjs'

test('range recap counts the closest pellet once and averages personal hit intervals',()=>{
  const mode=new Range()
  const a={id:0,hits:0,roundShots:4,hp:100,rangeStats:{first:null,last:null,reaction:0,offset:0,bulls:0}}
  const m={frame:60,players:[a],time:600}
  mode.occupied.add(0)
  mode.info={radius:20,target:[0,10,0],serial:1}
  mode.openAt=30
  const fire=x=>mode.shot(m,a,[x,0,0],[0,1,0],100,()=>1)
  assert.equal(fire(21),false)
  fire(16);fire(0)
  mode.finishTick(m)
  assert.equal(a.hits,1)
  mode.info.target=[0,10,0]
  m.frame=180
  fire(20)
  mode.finishTick(m)
  mode.finish(m,0)
  assert.deepEqual(mode.info.results[0],{id:0,hits:2,shots:4,bulls:1,accuracy:50,center:50,reaction:1150,interval:2000})
})
test('no shots produces no percentages or timings',()=>{
  const mode=new Range()
  mode.occupied.add(0)
  mode.info={}
  mode.finish({players:[{id:0,hits:0,roundShots:0,rangeStats:{bulls:0}}]},null)
  for(const field of ['interval','accuracy','center','reaction'])assert.equal(mode.info.results[0][field],null)
})
