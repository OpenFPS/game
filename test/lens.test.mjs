// Tracers start in the world where the first-person barrel ends on the screen.
import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from '../runtime/public/three.module.min.js'
import {throughLens} from '../runtime/public/lens.js'
test('the world camera sees the tip of the gun where the camera for the arms does',()=>{
 for(const aspect of [16/9,9/16,21/9])for(const fov of [74,40,15]){
  const world=new PerspectiveCamera(fov,aspect,4,10000),arms=new PerspectiveCamera(51,aspect,.1,100),tip=new Vector3(3,-4,-19)
  const seen=throughLens(new Vector3(),tip,world,arms).project(world),want=tip.clone().project(arms)
  assert(Math.abs(seen.x-want.x)<1e-6&&Math.abs(seen.y-want.y)<1e-6,fov+' '+aspect)
 }
})
