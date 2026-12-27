import {drawTicks} from './catalog.js'
import {share} from './mix.js'
// Ticks it takes to pull the pin of a grenade: .95 s in Source, .97 in CS:GO, times the `pin` setting.
export const pinTicks=a=>Math.max(1,Math.round(57*share(a,'pin')))
// Milliseconds. A swing can be interrupted by the next authorized attack.
export const knifeTime=()=>35000/30
export function clipTime(clip){
 return 1000*(clip[1]-1)/clip[2]
}
export const drawTime=(code,a)=>drawTicks(code.replace('_sil',''),a)*1000/60
export const idlePhase=frame=>(frame%120)/120

// The same held item must drive live, rewound and rendered poses.
export function worldCode(a){
 if(a.unarmed)return 'none'
 const gun=a.loadout[a.weapon]
 if(a.throwDelay>24)return a.thrownKind
 if(a.selected)return a.selected
 if(a.c4||!a.team&&a.progress)return 'c4'
 if(a.knife||!gun)return 'knife'
 return (a.quiet??a.suppressed?.[gun])?gun+'_sil':gun
}
