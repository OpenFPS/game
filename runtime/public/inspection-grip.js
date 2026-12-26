import {poseActor} from './actors.js'
import {idlePhase} from './timing.js'

export function inspectPose(actor,state,guns,frame){
 actor.frame=frame
 actor.clock=idlePhase(frame)
 poseActor(actor,state,state,1,state.loadout[0],guns,frame*1000/60,1/30)
 actor.body.updateMatrixWorld(true)
}
