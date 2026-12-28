import test from 'node:test'
import assert from 'node:assert/strict'
import {spread} from '../runtime/public/smoke.js'
// Boxes [low, high]; a ray stops at the nearest, as the engine's does.
const world=boxes=>(x,y,z,...way)=>{
 let first=1
 for(const [low,high] of boxes){
  let from=0,to=1
  for(let k=0;k<3;k++){
   const at=[x,y,z][k],a=(low[k]-at)/way[k],b=(high[k]-at)/way[k]
   if(!way[k]){if(at<=low[k]||at>=high[k])to=-1}else{from=Math.max(from,Math.min(a,b));to=Math.min(to,Math.max(a,b))}
  }
  if(from<=to)first=Math.min(first,from)
 }
 return first
}
const far=1e4,floor=[[-far,-far,-far],[far,far,0]]
function smoke(boxes){const s=spread(world(boxes),[0,0,20],200);let steps=0;while(s.fill(50))steps++;assert(steps>3);return s.thick}
test('smoke fills the open, down to the floor and as far as it reaches',()=>{
 const thick=smoke([floor])
 for(const at of [[0,0,20],[120,0,20],[-90,90,60],[0,0,170]])assert.equal(thick(...at),1)
 assert(thick(0,0,-25)<.5);assert.equal(thick(260,0,20),0);assert.equal(thick(1e6,0,0),0)
})
test('smoke stays behind a thin wall, and goes through its door',()=>{
 const left=[[60,-far,0],[64,-30,far]],right=[[60,30,0],[64,far,far]],door=[[60,-30,0],[64,30,far]]
 const shut=smoke([floor,left,right,door]),open=smoke([floor,left,right])
 for(const at of [[90,0,20],[120,60,20],[120,-60,60]]){assert(shut(...at)<.5);assert.equal(open(...at),1)}
 for(const thick of [shut,open])assert.equal(thick(0,100,20),1)
})
