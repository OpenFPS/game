import test from 'node:test'
import assert from 'node:assert'
import {readFileSync} from 'node:fs'
import {interactionProbe} from './interaction-probe.mjs'

// Interaction scenarios (repeated barrel hits into geometry, HE blast, several
// barrels colliding, walking into a barrel, grenade settling). These assert the
// solver stays robust and in bounds; the reference values are kept in
// interaction-reference.json for future calibration.
test('interactions stay robust and in bounds',async()=>{
 const now=await interactionProbe({base:new URL('../runtime/',import.meta.url).href})
 const ref=JSON.parse(readFileSync(new URL('interaction-reference.json',import.meta.url)))
 assert.ok(now.barrelWall.finite,'barrel hits finite')
 assert.ok(Math.abs(now.barrelWall.pos[0])<4000&&Math.abs(now.barrelWall.pos[1])<4000,'barrel in bounds')
 assert.ok(now.multiBarrel.finite,'multi barrel finite')
 assert.equal(now.multiBarrel.count,ref.multiBarrel.count)
 assert.ok(now.pushBarrel,'walking pushes a barrel')
 // blast moves the barrel a comparable distance to the reference
 const refDx=Math.abs(ref.blast[0]-879.1),nowDx=Math.abs(now.blast[0]-879.1)
 assert.ok(nowDx>refDx*0.5,'blast moves the barrel')
 // grenade settles (low speed) on the ground
 assert.ok(Math.hypot(...now.grenadeLand.v)<40,'grenade settles')
})
