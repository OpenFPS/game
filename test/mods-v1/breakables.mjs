// Try it with: GAME_MODE=sdk/breakables.mjs npm run classic
// Barrels blow up when shot enough, and set each other off. Other loose things break.
// Type !barrel in chat to bring a broken barrel back in front of you.
export const info={name:'Breakables',version:'1.0.0',uses:['chat','props','explosions']}
export function createMode(api){
  const health=new Map()
  const barrel=prop=>prop.name.includes('barrel')
  const count=()=>api.props.list().filter(p=>p.hidden).length
  return {
    round(){health.clear()},
    hit({prop,from,amount}){
      const thing=api.props.list().find(p=>p.id===prop)
      if(!thing||thing.hidden)return
      const left=(health.get(prop)??(barrel(thing)?100:20))-amount
      health.set(prop,left)
      if(left>0)return
      health.delete(prop)
      api.props.hide(prop)
      if(barrel(thing))api.explode(thing.at,{by:from})
    },
    say(player,text){
      if(text!=='!barrel')return false
      const spare=api.props.list().find(p=>p.hidden&&barrel(p)),seen=api.look(player.id,120)
      if(spare&&seen)api.props.show(spare.id,{at:seen.from.map((x,i)=>x+seen.dir[i]*Math.max(40,seen.distance-20))})
      return true
    },
    state:()=>({broken:count()}),
    hud(){
      const broken=count()
      return broken?[{text:'Broken '+broken,y:10}]:[]
    }
  }
}
