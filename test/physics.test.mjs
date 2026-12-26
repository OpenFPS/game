import test from 'node:test'
import {probePhysics} from './physics-probe.mjs'
test('OPhysics terrain, moving jump, barrel impulse, grenade, weapon throw and round reset',async()=>{
  await probePhysics({base:'../runtime/',ext:'mjs'})
})
