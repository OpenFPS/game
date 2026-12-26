import {idlePhase,worldCode} from './public/timing.js'
import * as T from './public/three.module.min.js'
import {plantFeet} from './public/body-physics.js'
import {animator} from './public/kinematics.js'
import {readFileSync} from 'node:fs'
const read=name=>readFileSync(new URL('public/'+name,import.meta.url))
const hitboxes=JSON.parse(readFileSync(new URL('hitboxes.json',import.meta.url)))
const library=JSON.parse(read('players.json')),buf=read(library.file)
const {poseBody}=animator(library,new Float32Array(buf.buffer,buf.byteOffset,buf.length/4))
// Evaluate only on a shot and reuse the hierarchy for every pellet in a tick.
const cache=new WeakMap()
function build(){
 const body=new T.Group(),bones=library.parents.map(()=>new T.Bone())
 library.parents.forEach((p,i)=>(p<0?body:bones[p]).add(bones[i]))
 const transition=bones.map(()=>({p:new T.Vector3(),q:new T.Quaternion()}))
 return {body,bones,transition,phase:0,stride:0,points:bones.map(()=>new T.Vector3())}
}
export function joints(a,frame,sim){
 let rig=cache.get(a)
 if(!rig){rig=build();cache.set(a,rig)}
 if(rig.frame===frame)return rig.points
 rig.frame=frame
 rig.points.boxes=hitboxes[a.team??0];rig.points.bones=rig.bones
 const code=worldCode(a)
 rig.body.position.fromArray(a.p);rig.body.rotation.z=a.yaw
 rig.action=null;rig.clock=idlePhase(frame)
 poseBody(rig,a,a,1,code,null,frame*1000/60,1)
 if(sim)plantFeet(rig,sim,a.p[6],a.landedAt)
 rig.body.updateMatrixWorld(true)
 for(let i=0;i<rig.points.length;i++)rig.points[i].setFromMatrixPosition(rig.bones[i].matrixWorld)
 return rig.points
}
