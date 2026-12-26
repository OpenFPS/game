import test from 'node:test'
import assert from 'node:assert'
import {measureFeel} from './gameplay-feel.mjs'

// Physics metrics measured from the project's first solver on the same map.
// Movement follows Counter-Strike: Source, see test/reference/movement.
const ORIGINAL={runSpeed:214.4,jumpHeight:54.51,crouchSpeed:114.5,
  barrelDisplacement:23.8,grenadeDistance:77.0,grenadeFinalZ:142.3}

test('gameplay feel matches the original',async()=>{
  const m=await measureFeel({base:new URL('../runtime/',import.meta.url).href})
  assert.ok(Math.abs(m.runSpeed-ORIGINAL.runSpeed)<0.5,'run speed')
  assert.ok(Math.abs(m.jumpHeight-ORIGINAL.jumpHeight)<0.5,'jump height')
  assert.ok(Math.abs(m.crouchSpeed-ORIGINAL.crouchSpeed)<0.5,'crouch speed')
  // One hit on one barrel: a coarse guard. physics-distributions.test.mjs holds
  // the many-hit comparison.
  assert.ok(Math.abs(m.barrelDisplacement-ORIGINAL.barrelDisplacement)<15,'barrel impulse')
  assert.ok(Math.abs(m.grenadeDistance-ORIGINAL.grenadeDistance)<6,'grenade throw')
  assert.ok(Math.abs(m.grenadeFinalZ-ORIGINAL.grenadeFinalZ)<3,'grenade arc')
})
