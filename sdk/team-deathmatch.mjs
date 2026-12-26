// Trusted example. Copy createMode into runtime/public/mod.js and keep mount.
export function createMode(api){
  const points=[0,0]
  return {
    version:1,
    customObjective:true,
    lockedLoadout:true,
    round(){
      points.fill(0)
      api.match.time=180*api.tickRate
    },
    spawn(player){api.give(player.id,'mp5')},
    damageScale({to}){
      const player=api.match.players[to]
      return api.match.frame-Math.max(api.match.freeze,player.spawnFrame??0)<api.tickRate?0:1
    },
    death({from,to}){
      const team=api.match.players[from].team
      if(team!==api.match.players[to].team&&++points[team]>=20){
        api.finish(team,'20 eliminations')
        return
      }
      api.after(3*api.tickRate,()=>api.respawn(to))
    },
    timeout(){
      // Defenders hold the map on ties.
      api.finish(points[0]>points[1]?0:1,'Time expired · '+points.join(' – '))
    },
    state(){return {points:[...points],goal:20}}
  }
}
