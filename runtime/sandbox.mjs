// Runs a mod by somebody nobody knows. The mod lives in a small JavaScript engine of its own (QuickJS,
// in WebAssembly): no files, network, page or accounts, and no object of the game. It can ask for
// things through guest.mjs, and only for those it lists in `info.uses`.
//
// The engine runs on fuel (sdk/quickjs): every step costs some, and at zero it stops, even inside a
// built-in function. Requests cost fuel too, about what they take to answer. A million is close to a
// millisecond. Whatever goes wrong ends the match the mod runs in, and nothing else.
import {guest} from './guest.mjs'
import {blocked} from './blocked-mods.mjs'
import {cleanHud} from './public/hud.js'
import {powers,checkInfo} from './public/mod-info.js'
export const limits={code:262144,memory:8<<20,stack:256<<10,message:65536,load:60e6,bank:20e6,seat:4e5}
// What a mod gets each tick grows with the seats of the match: many hooks are called once for every player.
export const allowance=seats=>limits.seat*Math.max(4,seats)
const hookNeeds={command:'input',damageScale:'damage',say:'chat'}
// Need, price in fuel, and how to answer.
const requests={
 match:[null,3e4,({api})=>view(api.match,api)],
 map:[null,5e4,({api})=>({zones:api.map.zones,spawns:api.map.spawns})],
 shop:[null,5e4,({api})=>api.shop],
 look:[null,3e4,({api},id,reach)=>api.look(id,reach??undefined)],
 give:['weapons',5e3,({api},id,code,o)=>api.give(id,code,o??undefined)],
 respawn:['players',2e5,({api},id)=>api.respawn(id)],
 place:['players',5e3,({api},id,o)=>api.place(id,o??undefined)],
 speed:['players',5e3,({api},id,scale)=>api.speed(id,scale)],
 health:['players',5e3,({api},id,hp,armor)=>api.health(id,hp,armor??undefined)],
 timeScale:['time',5e3,({api},scale)=>api.timeScale(scale)],
 'bullets.list':[null,5e4,({api})=>api.bullets.list()],
 'bullets.remove':['damage',2e4,({api},id)=>api.bullets.remove(id)],
 clock:['score',5e3,({api},ticks)=>api.clock(ticks)],
 finish:['score',5e3,({api},team,reason)=>api.finish(team,reason)],
 explode:['explosions',4e5,({api},at,o)=>api.explode(at,o??undefined)],
 'props.list':[null,5e4,({api})=>api.props.list()],
 'props.move':['props',2e4,({api},id,o)=>api.props.move(id,o??undefined)],
 'props.hold':['props',2e4,({api},id,at,speed)=>api.props.hold(id,at,speed??undefined)],
 'props.freeze':['props',2e4,({api},id,on)=>api.props.freeze(id,on??undefined)],
 'props.hide':['props',2e4,({api},id)=>api.props.hide(id)],
 'props.show':['props',2e4,({api},id,o)=>api.props.show(id,o??undefined)],
 'props.tie':['props',5e4,({api,ropes},id,to,o)=>{
  if(ropes.length>=1024)throw Error('Too many ropes')
  const cut=api.props.tie(id,to,o??undefined)
  return cut?ropes.push(cut)-1:null
 }],
 'props.cut':['props',2e4,({ropes},n)=>{if(Number.isInteger(n)&&typeof ropes[n]==='function'){ropes[n]();ropes[n]=null}}]
}
const list=v=>Array.from(v??[])
function view(m,api){
 return {frame:m.frame,freeze:m.freeze,time:m.time,timeScale:m.timeScale??1,round:m.round,score:list(m.score),size:m.size,result:m.result??'',bomb:m.bomb??null,
  players:list(m.players).map(a=>person(a,api))}
}
function person(a,api){
 return {id:a.id,team:a.team,human:api.isHuman(a.id),hp:a.hp,armor:a.armor,helmet:!!a.helmet,p:list(a.p).slice(0,6),grounded:!!a.p[6],height:a.p[7],from:a.from?list(a.from).slice(0,3):null,
   yaw:a.yaw,pitch:a.pitch??0,weapon:a.weapon,loadout:list(a.loadout),ammo:a.ammo,reserve:a.reserve,knife:!!a.knife,cash:a.cash,kills:a.kills,deaths:a.deaths,spawnFrame:a.spawnFrame??0,speedScale:a.speedScale??1}
}
const flags=['jump','duck','walk','zoom','deepScope','secondary','c4','knife','fire','use','reload']
// Only what a player could have pressed.
function pressed(wanted){
 const out={},number=(k,low,high)=>{if(Number.isFinite(wanted[k]))out[k]=Math.min(high,Math.max(low,wanted[k]))}
 if(!wanted||typeof wanted!=='object')return
 for(const k of ['yaw','pitch'])if(k in wanted&&!Number.isFinite(wanted[k]))throw Error('command returned an invalid yaw or pitch')
 number('yaw',-1e4,1e4);number('pitch',-1.54,1.54);number('f',-1,1);number('r',-1,1)
 for(const k of flags)if(typeof wanted[k]==='boolean')out[k]=wanted[k]
 if(wanted.weapon===0||wanted.weapon===1)out.weapon=wanted.weapon
 if(['he','flash','smoke'].includes(wanted.grenade))out.grenade=wanted.grenade
 return out
}
const tooMuch='The mod used more time or memory than it may'
// One engine with one mod inside.
function cell(engine,code,seed){
 const {quick,fuel,intrinsics}=engine
 let dead=null,depth=0,answer=()=>{throw Error('Not while the mod loads')}
 const runtime=quick.newRuntime()
 runtime.setMemoryLimit(limits.memory);runtime.setMaxStackSize(limits.stack)
 // The polite way to stop, which still says where. Running dry is the other one.
 runtime.setInterruptHandler(()=>fuel.value<4e5)
 const vm=runtime.newContext({intrinsics:{...intrinsics,Date:false,Proxy:false}})
 fuel.value=limits.load
 // After any surprise the engine's memory cannot be trusted any more.
 const guarded=run=>{
  if(dead)throw Error(dead)
  try{return run()}
  catch(error){
   if(error instanceof WebAssembly.RuntimeError||error instanceof RangeError||error?.name==='QuickJSUseAfterFree'||fuel.value<=4e5)dead=tooMuch
   else dead='The mod stopped: '+String(error?.message??error).slice(0,300)
   throw Error(dead)
  }
 }
 const value=result=>{
  if(!result.error)return result.value
  const message=result.error.consume(e=>{const m=vm.getProp(e,'message'),s=vm.typeof(m)==='string'?vm.getString(m):'';m.dispose();return s})
  throw fuel.value<=4e5||/interrupted|out of memory/.test(message)?new RangeError(message):Error(message||'unknown error')
 }
 const text=h=>{
  if(vm.typeof(h)!=='string'||vm.getProp(h,'length').consume(n=>vm.getNumber(n))>limits.message)throw Error('A message of more than '+limits.message+' characters')
  return vm.getString(h)
 }
 const ask=vm.newFunction('ask',(name,args)=>{
  let out
  try{out={v:answer(text(name),JSON.parse(text(args)))}}
  catch(error){out={e:String(error?.message??error).slice(0,300)}}
  // A hook set off by this request may have broken the engine. Nothing runs in it after that.
  if(dead){fuel.value=0;throw Error(dead)}
  const wire=JSON.stringify(out)
  fuel.value=Math.max(0,fuel.value-wire.length*4)
  return vm.newString(wire)
 })
 let run,mod
 guarded(()=>{
  const build=value(vm.evalCode(guest,'guest.js')),n=vm.newNumber(seed)
  run=value(vm.callFunction(build,vm.undefined,ask,n));build.dispose();n.dispose();ask.dispose()
  mod=value(vm.evalCode(code,'mod.js',{type:'module'}))
 })
 return {
  get dead(){return dead},fuel,
  answer(fn){answer=fn},
  refill(n){fuel.value=Math.min(limits.bank,fuel.value+n)},
  // The outcome of one hook. An error inside the mod comes out as an ordinary one.
  run(name,args=[],withMod=false){
   const wire=guarded(()=>{
    if(++depth>8)throw Error('Hooks call each other too deeply')
    const a=vm.newString(name),b=vm.newString(JSON.stringify(args))
    try{return value(vm.callFunction(run,vm.undefined,a,b,...withMod?[mod]:[])).consume(text)}
    finally{depth--;if(!dead)try{a.dispose();b.dispose()}catch{}}
   }),{v,e}=JSON.parse(wire)
   if(e===undefined)return v
   if(/^(interrupted|out of memory)/.test(e))dead=tooMuch
   throw Error(dead??e)
  }
 }
}
let compiled
// `wasm` holds the bytes of public/quickjs.wasm. Gives back what the mod says about itself, and a
// createMode for Match. Each match gets an engine of its own.
export async function sandbox(code,{wasm,seed=()=>Math.floor(Math.random()*2**31),refused=blocked}){
 if(typeof code!=='string'||code.length>limits.code)throw Error('A mod is one file of at most '+limits.code+' characters')
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code))),n=>n.toString(16).padStart(2,'0')).join('')
 if(Object.hasOwn(refused,hash))throw Error('This mod is blocked: '+refused[hash])
 const {start}=await import('./public/quickjs.js')
 compiled??=WebAssembly.compile(wasm)
 const program=await compiled,fresh=async()=>cell(await start(program),code,seed())
 const info=checkInfo((await fresh()).run('info',[],true))
 let spare=await fresh(),last
 const refresh=()=>{spare=null;return fresh().then(c=>{spare=c})}
 return {
  info,hash,
  get left(){return last?.fuel.value},
  // Matches made right after one another have to wait for this in between.
  next:async()=>{if(!spare)await refresh()},
  createMode(api){
   const c=last=spare
   if(!c)throw Error('The mod is still loading. Try again.')
   refresh().catch(()=>{})
   const needs=what=>{if(what&&!info.uses.includes(what))throw Error("Add '"+what+"' to info.uses to "+powers[what])}
   const context={api,ropes:[]}
   c.answer((name,args)=>{
    if(!Object.hasOwn(requests,name)||!Array.isArray(args))throw Error('Unknown request')
    const [need,price,fn]=requests[name]
    needs(need)
    c.fuel.value=Math.max(0,c.fuel.value-price)
    return fn(context,...args)
   })
   const {hooks,settings}=c.run('start',[],true)
   if(Object.keys(settings).some(k=>k!=='version'))needs('rules')
   for(const k of hooks)needs(hookNeeds[k])
   const has=k=>hooks.includes(k),made={...settings,version:1}
   let frame=-1
   const run=(name,...args)=>{
    if(api.match.frame!==frame){frame=api.match.frame;c.refill(allowance(api.match.players.length))}
    return c.run(name,args)
   }
   made.round=()=>{context.ropes=[];c.refill(limits.bank);run('round')}
   made.tick=()=>{run('tick',api.match.frame)}
   for(const k of ['spawn','join','leave'])if(has(k))made[k]=a=>{run(k,person(a,api))}
   if(has('command'))made.command=(a,i)=>pressed(run('command',person(a,api),i))
   if(has('say'))made.say=(a,said)=>run('say',person(a,api),said)
   if(has('hud'))made.hud=()=>cleanHud(run('hud'))
   // The rest gets and gives plain values, which bindMode checks. Anything unknown it refuses.
   for(const k of hooks)made[k]??=(...args)=>run(k,...args)
   return made
  }
 }
}
