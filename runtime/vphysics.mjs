// Classic physics entry point. OPhysics is the project's own open rigid-body
// engine; it replaces the retired VPhysics/Havok wasm solver while keeping the
// createPhysics(map) / safeWorld(map) contract used by Match and the server.
import {createPhysics as createOPhysics} from './ophysics.mjs'

export function createPhysics(map,options){
 return createOPhysics(map,options)
}

// A trapped solver must never be stepped again. Keep movement and sweep
// collisions running until the arena can allocate a fresh world.
export function safeWorld(map,options){
 const world=createOPhysics(map,options)
 const api={statics:world.statics,triangles:world.triangles,failed:false}
 for(const method of ['tick','reset','projectile','fall','revive','drop','strike','blast','handle']){
  api[method]=(...args)=>{
   if(api.failed)return
   try{return world[method](...args)}
   catch(error){
    api.failed=true
    console.error('OPhysics failed during',method,error)
   }
  }
 }
 return api
}
