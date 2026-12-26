import test from 'node:test'
import assert from 'node:assert'
import {map,Match} from '../runtime/match.mjs'
import {createPhysics} from '../runtime/vphysics.mjs'

const idle={yaw:0,pitch:0,f:0,r:0,weapon:1}

test('extreme impulses stay finite and clamped',()=>{
 const w=createPhysics(map),m=new Match(1,0,w)
 const [id,x,y,z]=w.heavy.find(([pid])=>map.props[pid][0].includes('barrel'))
 w.tick(m)
 w.strike(id,[x,y,z+20],[1,0,0],1e7)
 let maxv=0
 for(let i=0;i<120;i++){
  m.step([{...idle},idle])
  const o=m.debris[id]
  if(o){assert(o.slice(0,6).every(Number.isFinite),'finite debris');maxv=Math.max(maxv,Math.abs(o[3]))}
 }
 assert(maxv<=1800,'clamped speed '+maxv)
 const o=m.debris[id]
 assert(o[0]>-3000&&o[0]<4000,'stays in map bounds')
})

test('repeated round resets leave no stale bodies',()=>{
 const w=createPhysics(map),m=new Match(1,0,w)
 const [id,x,y,z]=w.heavy.find(([pid])=>map.props[pid][0].includes('barrel'))
 w.tick(m);w.strike(id,[x,y,z+20],[1,0,0],2000)
 for(let r=0;r<5;r++){m.reset();w.tick(m);m.step([{...idle},idle])}
 assert.equal(Object.keys(m.debris).length,0,'no debris survives a reset')
 assert.equal(m.drops.length,0)
 assert.equal(m.thrown.length,0)
})
