import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {Range} from './mods/quickdraw/rules.mjs'
import config from './mods/quickdraw/config.json' with {type:'json'}
const root=resolve(process.env.CLASSIC_DIR||'runtime')
const {Match}=await import(pathToFileURL(resolve(root,'match.mjs')))
const mode=new Range()
const game=new Match(5,1,null,mode)
assert.equal(game.range,mode,'Apply mods/quickdraw/engine.patch first')
for(const a of game.players)mode.join(a)
const seats=game.players.map(a=>a.p.slice(0,2))
assert.equal(new Set(seats.map(v=>v[0])).size,10)
const idle=()=>game.players.map(a=>({yaw:a.yaw,pitch:0,f:1,r:1,jump:true,weapon:0}))
for(const gun of config.guns){
  const a=game.players[(game.round-1)%10]
  assert.equal(a.loadout[0],gun)
  assert.equal(game.carrier,null)
  assert.equal(game.players.filter(a=>a.hp).length,10)
  const seen=new Set()
  const start=game.round
  while(!game.result && game.frame<1600){
    const i=idle()
    const [x,y,z]=mode.info.target
    seen.add(y-1000)
    const dx=x-a.p[0],dy=y-a.p[1]
    Object.assign(i[a.id],{yaw:Math.atan2(dy,dx)-a.drift,pitch:Math.atan2(z-a.p[2]-64,Math.hypot(dx,dy))-a.recoil,
      zoom:true,fire:game.frame%24===2})
    game.step(i)
  }
  assert.deepEqual(seen,new Set(config.distances.slice(0,config.goal)))
  assert.equal(mode.info.winner,a.id,gun)
  assert.equal(a.hits,config.goal)
  assert.deepEqual(game.players.map(p=>p.p.slice(0,2)),seats)
  assert.equal(mode.info.results[a.id].hits,config.goal)
  for(let t=0;t<480;t++)game.step(idle())
  assert.equal(game.round,start+1)
  console.log(gun,'won, reset and rotated')
}
mode.leave(game.players[0])
game.step([null,...idle().slice(1)])
assert.equal(game.players[0].hp,0)
mode.join(game.players[0])
assert.equal(game.players[0].hits,0)
game.time=1
game.step(idle())
assert.equal(game.result,'Time up · Draw')
