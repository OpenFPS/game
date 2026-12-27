import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sandbox} from '../runtime/sandbox.mjs'
import {Match} from '../runtime/match.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
const example=name=>sandbox(readFileSync(new URL('../sdk/'+name+'.mjs',import.meta.url),'utf8'),{wasm:readFileSync(new URL('../runtime/public/quickjs.wasm',import.meta.url))})
const input=()=>Array.from({length:2},()=>({yaw:0,pitch:0,f:0,r:0,weapon:0}))
test('trusted mode gets a fresh lifecycle with movement, timers, loadout and state',()=>{
  const events=[]
  let api
  const game=new Match(1,0,null,null,ctx=>{
    api=ctx
    return {version:1,customObjective:true,
      round(){events.push('round')},
      spawn(a){events.push('spawn'+a.id);a.speedScale=1.3;ctx.give(a.id,'scout')},
      join(a){events.push('join'+a.id)},leave(a){events.push('leave'+a.id)},
      command(a,i){return {...i,yaw:1}},
      end(team){events.push('end'+team)},
      state:()=>({flag:ctx.isHuman(0)})}
  })
  assert.equal(game.carrier,null)
  game.mode.join(0)
  game.players[1].hp=0
  api.after(2,()=>api.respawn(1))
  game.step(input())
  assert.equal(game.result,'')
  game.step(input())
  assert.equal(game.players[0].yaw,1)
  assert.equal(game.players[1].hp,100)
  assert.equal(game.players[1].loadout[0],'scout')
  const packet=JSON.parse(snapshot(game,['A','B'],[true,false],[0,0]))
  assert.deepEqual(packet.mod,{flag:true})
  assert.equal(packet.players[0].speedScale,1.3)
  assert.equal(api.give(0,'missing'),false)
  game.mode.leave(0)
  assert.equal(api.isHuman(0),false)
  api.after(1,()=>assert.fail('stale callback'))
  api.finish(0,'Captured')
  assert.deepEqual(events,['round','spawn0','spawn1','join0','spawn1','leave0','end0'])
  game.reset()
  game.step(input())
})
test('unsupported SDK and unknown hooks fail at setup',()=>{
  assert.throws(()=>new Match(1,0,null,null,()=>({version:2})),/SDK/)
  assert.throws(()=>new Match(1,0,null,null,()=>({version:1,joim(){}})),/hook/)
})

test('custom clock, zones and locked loadouts stay authoritative',()=>{
  let api
  const game=new Match(1,0,null,null,ctx=>{
    api=ctx
    return {version:1,customObjective:true,lockedLoadout:true,
      spawn(a){ctx.give(a.id,'scout')},
      timeout(){ctx.finish(0,'Survived')}}
  })
  const a=game.players[0],pos=Array.from(a.p).slice(0,3)
  const inside=api.zone(pos,pos.map(x=>x+20))
  assert(inside(0))
  assert(!inside(1))
  assert.throws(()=>api.zone(pos,[0,NaN,0]),/zone/)
  assert.equal(game.buy(0,'vest'),'Loadout locked')
  assert.equal(game.drop(0,'scout'),'Loadout locked')
  assert.equal(game.take(0,1),'Loadout locked')
  assert.equal(a.buy,0)
  game.time=1
  game.step(input())
  assert.equal(game.result,'Survived')
  assert.deepEqual(game.score,[1,0])
  const stock=new Match()
  stock.time=1
  stock.step(input())
  assert.deepEqual(stock.score,[0,1])
})

test('protected players ignore actual blast damage and a lethal blast can decide the round',()=>{
  for(const protectedSpawn of [true,false]){
    const game=new Match(1,0,null,null,api=>({
      version:1,customObjective:true,lockedLoadout:true,
      damageScale(hit){
        assert.equal(hit.weapon,'he')
        assert.equal(hit.to,1)
        return protectedSpawn?0:2
      },
      death(){api.finish(0,'Tagged')}
    }))
    const victim=game.players[1]
    victim.hp=10
    const [x,y,z]=victim.p
    game.thrown.push({kind:'he',owner:0,p:[x,y,z+55],v:[0,0,0],born:0,fuse:1})
    game.step(input())
    assert.equal(victim.hp,protectedSpawn?10:0)
    assert.equal(game.result,protectedSpawn?'':'Tagged')
    assert.equal(game.drops.length,0)
    if(!protectedSpawn)assert.equal(game.time,240)
  }
})

test('team deathmatch example isolates rooms and respawns on the host clock',async()=>{
  const mod=await example('team-deathmatch')
  const game=new Match(1,0,null,null,mod.createMode)
  await mod.next()
  const other=new Match(1,0,null,null,mod.createMode)
  const a=game.players[1]
  assert.equal(a.loadout[0],'mp5')
  assert.equal(game.mode.scale(0,1,'mp5','head',25),0)
  for(let tick=0;tick<60;tick++)game.step(input())
  assert.equal(game.mode.scale(0,1,'mp5','head',25),25)
  a.hp=0
  game.mode.death({from:0,to:1})
  assert.deepEqual(game.mode.state().points,[1,0])
  assert.deepEqual(other.mode.state().points,[0,0])
  for(let tick=0;tick<179;tick++)game.step(input())
  assert.equal(game.players[1].hp,0)
  game.step(input())
  assert.equal(game.players[1].hp,100)
  assert.equal(game.mode.scale(0,1,'mp5','head',25),0)
  game.time=1
  game.step(input())
  assert.deepEqual(game.score,[1,0])
  game.reset()
  assert.deepEqual(game.mode.state().points,[0,0])
})

test('a mode can ask for the CS:GO rules, and the client hears about it',()=>{
  const run=game=>{
    const m=new Match(1,0,null,null,()=>({version:1,customObjective:true,...(game&&{game})})),a=m.players[0]
    a.p[3]=a.p[4]=0
    for(let k=0;k<40;k++)m.step([{yaw:0,pitch:0,f:1,r:0,weapon:0},{yaw:0,pitch:0,f:0,r:0,weapon:0}])
    return {m,a,packet:JSON.parse(snapshot(m,['A','B'],[true,false],[0,0])).players[0]}
  }
  const stock=run(),go=run('csgo')
  assert.equal(stock.packet.game,undefined)
  assert.equal(go.packet.game,'csgo')
  assert.equal(go.m.mode.movement.friction,5.2)
  assert.equal(stock.m.mode.movement,undefined)
  // Prediction replays the same inputs from the same start with the same rules.
  assert.notDeepEqual(Array.from(go.a.p).slice(0,2),Array.from(stock.a.p).slice(0,2))
  assert.throws(()=>new Match(1,0,null,null,()=>({version:1,game:'quake'})),/game/i)
})

test('a killing shot throws the body with the weight of the bullet',()=>{
  const thrown=[],none=()=>{}
  const world={tick:none,reset:none,drop:none,strike:none,blast:none,projectile:none,revive:none,fall(...a){thrown.push(a[4])}}
  const m=new Match(1,0,world),[a,b]=m.players
  a.p.splice(0,6,-832,-760,129.2,0,0,0);b.p.splice(0,6,-752,-760,129.2,0,0,0)
  a.loadout[0]='ak47';Object.assign(a,{weapon:0,ammo:8,delay:0,trigger:null});b.hp=5
  m.step([{yaw:0,pitch:-.1,f:0,r:0,weapon:0,fire:true},{yaw:0,pitch:0,f:0,r:0,weapon:0}])
  assert.equal(b.hp,0)
  const [{force,dir,region}]=thrown
  assert.ok(Math.abs(force-(region==='head'?31200:24000))<1,'force '+force)
  assert.ok(dir[0]>.9)
})

test('a CS:GO player wedged a hair into sloping ground walks free',()=>{
  for(const spot of [[-504.98,-854.65,127.99],[-1841,-393,70]]){
    const m=new Match(1,0,null,null,()=>({version:1,customObjective:true,game:'csgo'})),a=m.players[0]
    a.p.splice(0,6,...spot,0,0,0);a.p[6]=1
    for(let k=0;k<40;k++)m.step([{yaw:.28+k*.1,pitch:0,f:1,r:0,weapon:0},{yaw:0,pitch:0,f:0,r:0,weapon:0}])
    assert.ok(Math.hypot(a.p[0]-spot[0],a.p[1]-spot[1])>10,'stuck at '+spot)
  }
})
