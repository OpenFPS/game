// Trusted example. Try it with: GAME_MODE=sdk/breakables.mjs npm run classic
// Barrels blow up when shot enough, and set each other off. Other loose things break.
// Type !barrel in chat to bring a broken barrel back in front of you.
export function createMode(api){
  const health=new Map()
  const barrel=prop=>prop.name.includes('barrel')
  return {
    version:1,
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
    state(){return {broken:api.props.list().filter(p=>p.hidden).length}}
  }
}
export function mount({hud}){
  const label=document.createElement('div')
  label.style.cssText='position:absolute;top:44px;left:50%;transform:translateX(-50%)'
  hud.append(label)
  return snapshot=>{label.textContent=snapshot.mod?.broken?'Broken '+snapshot.mod.broken:''}
}
