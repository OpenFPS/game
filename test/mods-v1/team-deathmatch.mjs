// Try it with: GAME_MODE=sdk/team-deathmatch.mjs npm run classic
// First team to 20 eliminations. Everybody has an MP5, comes back after three seconds, and cannot be
// hurt during the first.
export const info={name:'Team deathmatch',version:'1.0.0',description:'First to 20 eliminations.',uses:['weapons','players','damage','score','rules']}
export function createMode(api){
  const points=[0,0]
  return {
    customObjective:true,
    lockedLoadout:true,
    round(){
      points.fill(0)
      api.clock(180*api.tickRate)
    },
    spawn(player){api.give(player.id,'mp5')},
    damageScale({to}){
      const {players,frame,freeze}=api.match
      return frame-Math.max(freeze,players[to].spawnFrame)<api.tickRate?0:1
    },
    death({from,to}){
      const {players}=api.match,{team}=players[from]
      if(team!==players[to].team&&++points[team]>=20)return api.finish(team,'20 eliminations')
      api.after(3*api.tickRate,()=>api.respawn(to))
    },
    timeout(){
      // Defenders hold the map on ties.
      api.finish(points[0]>points[1]?0:1,'Time expired · '+points.join(' – '))
    },
    state:()=>({points,goal:20}),
    hud:()=>[{text:'T '+points[0]+'  –  '+points[1]+' CT',x:50,y:12,size:'large',color:'#ffcf72'}]
  }
}
