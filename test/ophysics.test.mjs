import test from 'node:test'
import assert from 'node:assert'
import {readFileSync} from 'node:fs'
import {recordPhysics} from './physics-oracle.mjs'

// Compare a recorded trace against the original game's solver, fed its own
// settings (see test/reference/README.md). Each
// scenario is summarised by its worst absolute deviation so regressions and
// calibration progress are visible.
function deviations(ref,now){
 const out={}
 const walk=(a,b,p)=>{
  if(typeof a==='number'&&typeof b==='number'){
   if(!Number.isFinite(a)||!Number.isFinite(b))return
   const k=p.split('.').slice(0,2).join('.')
   out[k]=Math.max(out[k]||0,Math.abs(a-b));return
  }
  if(a&&b&&typeof a==='object')for(const k of Object.keys(a)){
   if(k==='stats')continue
   walk(a[k],b[k],p+'.'+k)
  }
 }
 walk(ref,now,'')
 return out
}

test('OPhysics tracks the reference VPhysics feel',async()=>{
 const ref=JSON.parse(readFileSync(new URL('physics-reference.json',import.meta.url)))
 const now=await recordPhysics({
  base:new URL('../runtime/',import.meta.url).href,
  ext:'mjs',
  mapFile:new URL('../runtime/public/map.json',import.meta.url).pathname
 })
 const d=deviations(ref,now)
 console.log('feel deviations',d)
 assert.deepEqual([now.stats[0],now.stats[1]],[ref.stats[0],ref.stats[1]])
 assert.ok(d['.reset']===0,'reset')
 // Worst gap along one path each. After the first bounce, paths separate even
 // between near-identical throws, so these only catch gross breakage. The real
 // comparison is physics-distributions.test.mjs.
 assert.ok(d['.barrel']<15,'barrel slide '+d['.barrel'])
 // Grenades are not solver bodies. reference.test.mjs checks their flight.
 assert.ok(d['.weapon']<30,'weapon '+d['.weapon'])
 assert.ok(d['.ragdoll']<50,'ragdoll '+d['.ragdoll'])
})
