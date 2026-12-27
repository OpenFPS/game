// Retain only the fields needed to reconstruct a target's rig.
// History is private to a round and never included in snapshot serialization.
const history=new WeakMap()
// How many ticks a shot can look back: a third of a second.
export const oldest=20
const fields=['id','mix','guns','team','hp','yaw','pitch','cycle','weapon','knife','selected','prime','c4','progress','reload','shells','ammo','throwDelay','thrownKind','fired','firedCode','landedAt','hurtFrame','blendFrom','shots','stab']
export function remember(match){
 let ring=history.get(match)
 if(!ring||ring.round!==match.round){
  ring={round:match.round,slots:Array.from({length:oldest},()=>match.players.map(()=>({p:[],loadout:[]})))}
  history.set(match,ring)
 }
 const slot=ring.slots[match.frame%oldest]
 for(const player of match.players){
  const copy=slot[player.id]
  copy.frame=match.frame
  copy.model=player.style?.models?.[player.team]??Math.floor(player.id/2)%4
  copy.quiet=!!player.suppressed?.[player.loadout[player.weapon]]
  for(const key of fields)copy[key]=player[key]
  for(let j=0;j<8;j++)copy.p[j]=player.p[j]
  copy.loadout[0]=player.loadout[0];copy.loadout[1]=player.loadout[1]
 }
}
export function historical(match,player,frame){
 if(frame<player.spawnFrame||frame<player.placedAt)return player
 if(!Number.isInteger(frame)||frame<match.frame-oldest||frame>=match.frame||frame<0)return player
 const ring=history.get(match)
 if(ring?.round!==match.round)return player
 const sample=ring.slots[frame%oldest][player.id]
 if(sample.frame!==frame||!sample.hp||!player.hp)return player
 const speed=Math.max(...[sample,player].map(a=>Math.hypot(...a.p.slice(3,6))))
 if(Math.hypot(...sample.p.slice(0,3).map((v,i)=>v-player.p[i]))>96+speed*(match.frame-frame)/60)return player
 return sample
}
