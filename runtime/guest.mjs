// What a mod finds inside its sandbox. This text runs in there, before the mod does. Everything goes
// in and out as JSON through one function each way, so no object of the game ever gets inside.
// Losing hold of `ask` would not matter: sandbox.mjs checks each request on its own.
export const guest=String.raw`
(ask,seed)=>{
 'use strict'
 const {parse,stringify}=JSON,{freeze,isFrozen,keys}=Object,now={}
 // The same mod in the same match does the same everywhere.
 Math.random=()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
 const solid=v=>{if(v!==null&&typeof v==='object'&&!isFrozen(v)){for(const k of keys(v))solid(v[k]);freeze(v)}return v}
 const call=(name,...args)=>{
  const {v,e}=parse(ask(name,stringify(args)))
  if(e!==undefined)throw Error(e)
  return v
 }
 // Changes to the match show at once.
 const act=(name,...args)=>{const v=call(name,...args);now.match=undefined;return v}
 let made,timers=[],frame=0
 const match=()=>now.match??=solid(call('match'))
 const once={},fixed=name=>once[name]??=solid(call(name))
 const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)
 const api={
  version:1,tickRate:60,
  get match(){return match()},
  get map(){return fixed('map')},
  get shop(){return fixed('shop')},
  isHuman:id=>!!match().players[id]?.human,
  zone(min,max){
   if(!point(min)||!point(max)||min.some((n,i)=>n>=max[i]))throw Error('Invalid zone bounds')
   const lo=[...min],hi=[...max],alive=id=>{const a=match().players[id];return a?.hp?a:null}
   const inside=id=>{const a=alive(id);return !!a&&lo.every((n,i)=>a.p[i]>=n&&a.p[i]<=hi[i])}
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
   if(!Number.isSafeInteger(ticks)||ticks<1||typeof fn!=='function'||timers.length>=256)
    throw Error('Expected a positive tick delay and callback, up to 256 outstanding timers')
   const timer={at:frame+ticks,fn}
   timers.push(timer)
   return ()=>{timers=timers.filter(t=>t!==timer)}
  },
  look:(id,reach)=>call('look',id,reach),
  give:(id,code,o)=>act('give',id,code,o),
  respawn:id=>act('respawn',id),
  place:(id,o)=>act('place',id,o),
  speed:(id,scale)=>act('speed',id,scale),
  health:(id,hp,armor)=>act('health',id,hp,armor),
  timeScale:scale=>act('timeScale',scale),
  clock:ticks=>act('clock',ticks),
  bullets:{list:()=>call('bullets.list'),remove:id=>act('bullets.remove',id)},
  finish:(team,reason)=>act('finish',team,reason),
  explode:(at,o)=>act('explode',at,o),
  props:{
   list:()=>call('props.list'),
   move:(id,o)=>act('props.move',id,o),
   hold:(id,at,speed)=>act('props.hold',id,at,speed),
   freeze:(id,on)=>act('props.freeze',id,on),
   hide:id=>act('props.hide',id),
   show:(id,o)=>act('props.show',id,o),
   tie(id,to,o){const rope=act('props.tie',id,to,o);return ()=>act('props.cut',rope)}
  }
 }
 freeze(api.props);freeze(api.bullets);freeze(api)
 const run={
  info:mod=>mod.info,
  start(mod){
   if(typeof mod.createMode!=='function')throw Error('A mod must export createMode')
   made=mod.createMode(api)
   if(!made||typeof made!=='object')throw Error('createMode must return an object of hooks')
   const hooks=[],settings={}
   for(const k of keys(made)){if(typeof made[k]==='function')hooks.push(k);else settings[k]=made[k]}
   return {hooks,settings}
  },
  round(){timers=[];frame=0;made.round?.()},
  // These come with a copy of their player, which is much cheaper than the whole match.
  spawn(a){made.spawn(solid(a))},join(a){made.join(solid(a))},leave(a){made.leave(solid(a))},
  command:(a,input)=>made.command(solid(a),input),
  say:(a,text)=>!!made.say(solid(a),text),
  tick(at,over){
   frame=at
   const due=timers.filter(t=>t.at<=at)
   for(const t of due){
    if(!timers.includes(t))continue
    timers=timers.filter(o=>o!==t);t.fn()
    if(match().result)return
   }
   made.tick?.()
  }
 }
 return (name,args,mod)=>{
  now.match=undefined
  try{return stringify({v:run[name]?run[name](...mod?[mod]:parse(args)):made[name](...parse(args))})}
  catch(e){
   const at=/mod\.js:\d+/.exec(e?.stack)?.[0]
   return stringify({e:String(e?.message??e).slice(0,300)+(at?' ('+at+')':'')})
  }
 }
}
`
