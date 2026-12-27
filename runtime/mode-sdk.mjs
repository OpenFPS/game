import {mixture} from './public/mix.js'
import {calm} from './public/recoil.js'
import {drawTicks,gunOf} from './public/catalog.js'
import {cleanHud} from './public/hud.js'
import {movementRules} from './public/movement.js'
// Binds a factory of hooks to a match. Mods do not get here themselves: sandbox.mjs speaks for them.
export function bindMode(match,factory,{shop,map,respawn,look,explode,bullets}){
  const timers=new Map()
  const humans=new Set(),hits=[]
  let shown
  const check=(v,most)=>{if(v!==undefined&&!(Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=most)))throw Error('Expected three numbers up to '+most)}
  const props=(...args)=>match.physics?.handle?.(match,...args)??false
  const api={
    version:1, tickRate:60, match, map, shop,
    isHuman:id=>humans.has(id),
    // A zone samples the authoritative position at the player's feet.
    zone(min,max){
      const point=p=>Array.isArray(p)&&p.length===3&&[0,1,2].every(i=>Number.isFinite(p[i]))
      if(!point(min)||!point(max)||min.some((n,i)=>n>=max[i]))throw Error('Invalid zone bounds')
      const lo=[...min],hi=[...max]
      const alive=id=>{const a=Number.isInteger(id)&&match.players[id];return a?.hp?a:null}
      const inside=id=>{
        const a=alive(id)
        return !!a&&lo.every((n,i)=>a.p[i]>=n&&a.p[i]<=hi[i])
      }
      // True if this tick's movement touched the zone, however thin it is.
      inside.crossed=id=>{
        const a=alive(id)
        if(!a?.from)return inside(id)
        let enter=0,leave=1
        for(let i=0;i<3;i++){
          const from=a.from[i],way=a.p[i]-from
          if(!way){if(from<lo[i]||from>hi[i])return false;continue}
          const s=(lo[i]-from)/way,t=(hi[i]-from)/way
          enter=Math.max(enter,Math.min(s,t));leave=Math.min(leave,Math.max(s,t))
        }
        return enter<=leave
      }
      return inside
    },
    after(ticks,fn){
      if(!Number.isSafeInteger(ticks)||ticks<1||typeof fn!=='function'||timers.size>=256)
        throw Error('Expected a positive tick delay and callback, up to 256 outstanding timers')
      const ticket={}
      timers.set(ticket,{frame:match.frame+ticks,fn})
      return ()=>timers.delete(ticket)
    },
    respawn(id){
      if(!Number.isInteger(id)||!match.players[id]||match.players[id].hp||match.result)return false
      const player=respawn(id)
      hooks.spawn?.(player)
      return true
    },
    // Move a living player, set their velocity, or turn their view (radians, to the left).
    // Anything left out stays as it is. For portals, jump pads and checkpoints.
    place(id,{at,velocity,turn=0}={}){
      const vector=(v,most)=>v===undefined||Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=most)
      if(!vector(at,16000)||!vector(velocity,10000)||!Number.isFinite(turn))throw Error('Invalid placement')
      const a=Number.isInteger(id)&&match.players[id]
      if(!a?.hp)return false
      if(at){
        for(let i=0;i<3;i++)a.p[i]=at[i]
        a.from=[...at];a.placedAt=match.frame
      }
      if(velocity)for(let i=0;i<3;i++)a.p[i+3]=velocity[i]
      // Off the ground, or friction would stop a launch before it starts.
      if(at||velocity?.[2]>0)a.p[6]=0
      if(turn){a.turn=(a.turn||0)+turn;a.yaw+=turn}
      return true
    },
    // Running speed, as a multiple.
    speed(id,scale){
      const a=Number.isInteger(id)&&match.players[id]
      if(!(scale>=.1&&scale<=3))throw Error('Expected a speed from 0.1 to 3')
      if(!a)return false
      a.speedScale=scale
      return true
    },
    // Of a living player. Use damageScale to kill, so that somebody gets the credit.
    health(id,hp,armor){
      const a=Number.isInteger(id)&&match.players[id]
      if(!Number.isInteger(hp)||hp<1||hp>100||armor!==undefined&&(!Number.isInteger(armor)||armor<0||armor>100))throw Error('Expected whole numbers, health from 1 to 100 and armor from 0 to 100')
      if(!a?.hp)return false
      a.hp=hp
      if(armor!==undefined)a.armor=armor
      return true
    },
    // How fast time passes for everybody: .5 is half as fast. Each round starts at 1.
    timeScale(scale){
      if(!(scale>=.1&&scale<=2))throw Error('Expected a time scale from 0.1 to 2')
      match.timeScale=scale===1?undefined:Math.round(scale*1000)/1000
    },
    // Those under way, for guns with a bulletSpeed.
    bullets,
    // Ticks left in the round.
    clock(ticks){
      if(!Number.isInteger(ticks)||ticks<1||ticks>216000)throw Error('Expected 1 to 216000 ticks')
      if(!match.result)match.time=ticks
    },
    // Where a living player points, up to `reach` units away.
    look(id,reach=4096){
      if(!(reach>0&&reach<=16000))throw Error('Invalid reach')
      return Number.isInteger(id)&&match.players[id]?.hp?look(id,reach):null
    },
    // Barrels, tyres and the smaller things lying around: docs/sdk.md.
    props:{
      list:()=>match.physics?.handle?.(match,'list')??[],
      move:(id,o={})=>{check(o.at,16000);check(o.velocity,10000);check(o.spin,40);return props('move',id,o)},
      hold:(id,at,speed=1200)=>{check(at??undefined,16000);if(!(speed>0&&speed<=5000))throw Error('Invalid speed');return props('hold',id,{at,speed})},
      freeze:(id,on=true)=>props('freeze',id,{on}),
      // Take one off the map, and bring it back anywhere: things that break, or spawn.
      hide:id=>props('hide',id),
      show:(id,o={})=>{check(o.at,16000);check(o.velocity,10000);check(o.spin,40);return props('show',id,o)},
      tie(id,to,{length,rigid,on}={}){
        const end=Array.isArray(to)?{at:to}:to
        if(!end||typeof end!=='object'||!end.at&&!Number.isInteger(end.prop)||end.prop===id)throw Error('Tie a prop to a point or to {prop: id}')
        check(end.at,16000);check(end.on,16000);check(on,16000)
        if(length!==undefined&&!(length>=0&&length<=16000))throw Error('Invalid length')
        return props('tie',id,{to:end,length,rigid,on})
      }
    },
    // Goes off like an HE grenade that player `by` threw.
    explode(at,{by,power=1}={}){
      check(at??null,16000)
      if(!Number.isInteger(by)||!match.players[by])throw Error('Say which player an explosion is by')
      if(!(power>0&&power<=10))throw Error('Expected a power from 0 to 10')
      if(!match.result)explode([...at],by,power)
    },
    // `only` takes the other gun away. A 'knife' always comes alone.
    give(id,code,{only=false}={}){
      const a=match.players[id]
      if(Number.isInteger(id)&&code==='knife'&&a?.hp){
        Object.assign(a,{loadout:[null,null],weapon:0,ammo:0,reserve:0,spare:[0,0],
          knife:true,c4:false,selected:null,prime:null,throwDelay:0,attach:0,trigger:null,
          reload:0,burstLeft:0,bloom:0,windup:0,...calm(),delay:drawTicks('knife',a)})
        return true
      }
      if(!Number.isInteger(id)||typeof code!=='string'||!a?.hp||!Object.hasOwn(shop,code))return false
      const gun=gunOf(a,code)
      if(!gun.cap||![0,1].includes(gun.slot))return false
      const other=gun.slot===a.weapon?a.spare:[a.ammo,a.reserve]
      a.loadout[gun.slot]=code
      if(only)a.loadout[1-gun.slot]=null
      Object.assign(a,{weapon:gun.slot,ammo:gun.cap,reserve:gun.reserve,spare:only?[0,0]:other,
        knife:false,c4:false,selected:null,prime:null,throwDelay:0,attach:0,trigger:null,
        reload:0,burstLeft:0,bloom:0,...calm(),delay:drawTicks(code,a),
        // Browsers keep asking for the slot they last chose until told otherwise.
        acquired:{frame:match.frame,code,slot:gun.slot,draw:true}})
      return true
    },
    finish(team,reason){
      if(![0,1].includes(team)||typeof reason!=='string'||!reason.trim())throw Error('Invalid round result')
      match.win(team,reason.slice(0,80))
    }
  }
  const made=factory(api)
  if(!made)return null
  const hooks={...made}
  if(hooks.version!==1)throw Error('Expected mode SDK v1')
  for(const key of Object.keys(hooks)){
    if(['version','movement','game','mix','weapons'].includes(key))continue
    if(['customObjective','lockedLoadout','freeForAll'].includes(key)){
      if(typeof hooks[key]!=='boolean')throw Error('Invalid mode flag '+key)
      continue
    }
    if(!['round','spawn','join','leave','command','death','tick','end','state','timeout','damageScale','hit','say','hud'].includes(key)||typeof hooks[key]!=='function')
      throw Error('Unknown mode hook '+key)
    // Whoever reads the error should not have to search for its origin.
    hooks[key]=(...args)=>{
      try{return made[key](...args)}
      catch(cause){throw Error('Mode hook '+key+'() failed: '+(cause?.message??cause),{cause})}
    }
  }
  return {
    custom:hooks.customObjective===true,
    locked:hooks.lockedLoadout===true,
    free:hooks.freeForAll===true,
    game:hooks.game??'source',
    movement:movementRules(hooks.movement,hooks.game),
    mix:mixture(hooks.mix,hooks.game),
    weapons:hooks.weapons,
    scale:hooks.damageScale&&((from,to,weapon,region,amount,through=false)=>{
      const scale=hooks.damageScale({from,to,weapon,region,amount,through})??1
      if(!Number.isFinite(scale)||scale<0||scale>10)throw Error('Invalid damage scale')
      return amount*scale
    }),
    timeout(){
      if(!this.custom||!hooks.timeout)return false
      hooks.timeout()
      return !!match.result
    },
    round(){
      timers.clear();hits.length=0
      if(this.custom)match.carrier=null
      hooks.round?.()
      for(const a of match.players)hooks.spawn?.(a)
    },
    join(id){humans.add(id);hooks.join?.(match.players[id])},
    leave(id){humans.delete(id);hooks.leave?.(match.players[id])},
    command:hooks.command&&((player,input)=>{
      const wanted=hooks.command(player,{...input})
      if(!wanted)return input
      const all={...input,...wanted}
      if(!Number.isFinite(all.yaw)||!Number.isFinite(all.pitch))throw Error('command returned an invalid yaw or pitch')
      return all
    }),
    say:hooks.say,
    // Told at the end of the tick, so that one explosion can set off the next.
    hit:hooks.hit&&(event=>{if(hits.length<256)hits.push(event)}),
    death:hooks.death,
    end:hooks.end,
    tick(){
      for(const [ticket,timer] of timers){
        if(timer.frame>match.frame)continue
        timers.delete(ticket)
        timer.fn()
        if(match.result)return
      }
      for(const event of hits.splice(0)){
        hooks.hit(event)
        if(match.result)return
      }
      hooks.tick?.()
      for(const a of match.players)if(!(Math.abs(a.p[0])+Math.abs(a.p[1])+Math.abs(a.p[2])<1e6)||!Number.isFinite(a.p[3]+a.p[4]+a.p[5]+a.yaw))
        throw Error('The mode left player '+a.id+' without a valid position, speed or view')
    },
    // Both sides get it with every snapshot. Once per tick is enough.
    hud(){
      if(!hooks.hud)return
      if(shown?.frame!==match.frame||shown.round!==match.round)shown={frame:match.frame,round:match.round,list:cleanHud(hooks.hud())}
      return shown.list
    },
    state(){
      const state=hooks.state?.()
      if(state==null)return
      const encoded=JSON.stringify(state)
      if(!encoded||encoded.length>4096)throw Error('Mode snapshot exceeds 4096 characters')
      return JSON.parse(encoded)
    }
  }
}
