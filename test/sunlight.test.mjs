// Live shadows start from the light in the map file with the sun taken out. That needs the way every face looks and
// the strength of the sun to be right.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from '../runtime/public/three.module.min.js'
import {facings} from '../runtime/public/sunlight.js'
import {combine} from '../runtime/public/maps.js'
const file=name=>new URL('../runtime/public/'+name,import.meta.url),read=name=>JSON.parse(readFileSync(file(name)))
const shared=read('map.json'),maps={dust2:combine([shared]),office:combine([shared,read('office.json')])}
for(const [name,map] of Object.entries(maps)){
 const bytes=readFileSync(file(map.renderGeo||map.geo)),corners=new Float32Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length))
 const position=new T.InterleavedBufferAttribute(new T.InterleavedBuffer(corners,8),3,0)
 test(name+' says how strong its sun is',()=>{
  assert.equal(map.sunlight.length,3);assert(map.sunlight.every(v=>v>0));assert(map.sun[2]>0)
  assert.equal(map.ranges.reduce((n,r)=>n+r[1],0),position.count)
 })
 test(name+' has no ground that looks down',()=>{
  const ways=facings(position);let at=0
  for(const [picture,count] of map.ranges){
   if(/^(ground|.*(sand|snow|rock).*_blend)/.test(picture))for(let i=at;i<at+count;i+=3)assert(ways[i*3+2]>-.35,picture+' looks '+ways[i*3+2]+' at '+corners.slice(i*8,i*8+3))
   at+=count
  }
 })
 test(name+' has floors that look up under every spawn',()=>{
  const ways=facings(position),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3(),ray=new T.Ray(),down=new T.Vector3(0,0,-1)
  for(const spawn of map.spawns.flat()){
   ray.set(new T.Vector3(...spawn.slice(0,3)).add(new T.Vector3(.3,.2,40)),down)
   let best=Infinity,up
   for(let i=0;i<position.count;i+=3){
    a.fromBufferAttribute(position,i);b.fromBufferAttribute(position,i+1);c.fromBufferAttribute(position,i+2)
    if(ray.intersectTriangle(a,b,c,false,hit)){const far=hit.distanceTo(ray.origin);if(far<best){best=far;up=ways[i*3+2]}}
   }
   assert(up>.5,'the floor below '+spawn+' looks '+up)
  }
 })
}
test('a map that does not say how strong its sun is keeps its shadows as they are',()=>{
 assert.equal(combine([shared,{sun:[0,0,1]}]).sunlight,undefined)
 // Nor does another map take over that Dust II's own light has no say in where the sun gets.
 assert.equal(maps.dust2.solid,1);assert.equal(maps.office.solid,undefined)
})
