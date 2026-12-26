import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clear,open} from '../runtime/sight.mjs'
import {map} from '../runtime/match.mjs'
let seed=5
const chance=()=>(seed=Math.imul(seed,48271)%2147483647,Math.abs(seed)/2147483647)
test('remembering what was in the way never changes whether two points see each other',()=>{
 const places=[...map.spawns?.flat?.()??[]].filter(p=>Array.isArray(p)&&p.length>2),seen=[0,0]
 const spot=()=>[chance()*4200-2200,chance()*4300-1100,chance()*300-60]
 for(let pair=0;pair<400;pair++){
  // Two people walking about, with the lines between them tested as they go.
  const a=places.length&&chance()<.3?[...places[Math.floor(chance()*places.length)]]:spot(),b=spot(),walls=[]
  for(let step=0;step<60;step++){
   for(const p of [a,b])for(const j of [0,1,2])p[j]+=(chance()-.5)*(j===2?4:24)
   for(let k=0;k<6;k++){
    const from=a.map(v=>v+(chance()-.5)*60),to=k===5&&chance()<.2?[...from]:b.map(v=>v+(chance()-.5)*60),free=clear(from,to)
    assert.equal(open(from,to,walls),free)
    assert.equal(clear(from,to),free);assert(walls.length<=4);seen[+free]++
   }
  }
 }
 assert(seen[0]>10000&&seen[1]>5000,'both kinds: '+seen)
})
