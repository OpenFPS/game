// A clock that only moves when told to, and a look inside the match at every tick. Load this before
// any game module, so that they all run on this clock.
import {createHash} from 'node:crypto'
import {length,stage} from './script.mjs'
const real={setTimeout,setInterval,clearTimeout,clearInterval,now:performance.now.bind(performance)}
export const breathe=()=>new Promise(r=>setImmediate(r))
let now=real.now(),day=Date.now()-now,follow=true,serial=0,last=now
const timers=new Map()
performance.now=()=>now
Date.now=()=>Math.floor(day+now)
function add(fn,ms,every,args){
 const id={n:++serial,unref(){return id},ref(){return id},[Symbol.toPrimitive]:()=>id.n}
 timers.set(id.n,{at:now+Math.max(0,ms||0),fn:()=>fn(...args),every})
 return id
}
globalThis.setTimeout=(fn,ms,...args)=>add(fn,ms,null,args)
globalThis.setInterval=(fn,ms,...args)=>add(fn,ms,Math.max(1,ms),args)
globalThis.clearTimeout=globalThis.clearInterval=id=>{if(id!=null)timers.delete(+id)}
function fire(){
 let id,first
 for(const [n,t] of timers)if(!first||t.at<first.at||t.at===first.at&&n<id){id=n;first=t}
 if(!first)throw Error('Nothing left to wait for')
 now=Math.max(now,first.at)
 if(first.every)first.at+=first.every;else timers.delete(id)
 first.fn()
}
// Real time until the players are connected, and none at all after that.
const pump=real.setInterval(()=>{
 if(!follow)return
 const to=now+real.now()-last;last=real.now()
 while([...timers.values()].some(t=>t.at<=to))fire()
 now=to
},2)
export function freezeClock(){follow=false;real.clearInterval(pump)}
export async function until(check,what,retry){
 for(let t=real.now(),again=t+500;!check();await breathe()){
  if(real.now()-t>20000)throw Error('Timed out: '+what)
  if(retry&&real.now()>again){again+=500;retry()}
 }
}
// Everything the match knows, to the last bit.
const exact=(key,v)=>typeof v==='number'?Object.is(v,-0)?'-0':Number.isFinite(v)?v:String(v):
 v instanceof Map||v instanceof Set||ArrayBuffer.isView(v)?[...v]:v&&typeof v==='object'&&!Array.isArray(v)?
 Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v
const own=new Set(['mode','onKill','range'])
export function state(match){
 const out={}
 for(const key of Object.keys(match))if(!own.has(key))out[key]=match[key]
 out.bodies=match.physics?.handle(match,'list')
 return JSON.stringify(out,exact)
}
export const trace={hashes:[],states:[],steps:0,match:null}
export function watch(Match,keep,staged){
 const step=Match.prototype.step
 Match.prototype.step=function(inputs){
  if(trace.steps>=length)return
  trace.match=this;stage(this,trace.steps,staged)
  step.call(this,inputs)
  const s=state(this)
  trace.hashes.push(createHash('sha1').update(s).digest('base64url').slice(0,12))
  if(keep)trace.states.push(s)
  trace.steps++
 }
}
export function tick(){
 const before=trace.steps
 for(let n=0;trace.steps===before;n++){if(n>1e5)throw Error('The match stopped');fire()}
 if(trace.steps!==before+1)throw Error('Two ticks at once')
}
// Commands carry a number here. Whoever turns one from text into a command has received it.
const arrived=new Set(),parse=JSON.parse
JSON.parse=(text,fn)=>{const v=parse(text,fn);if(v?.mark)arrived.add(v.mark);return v}
export const reached=mark=>arrived.has(mark)
export const receive=v=>{if(v?.mark)arrived.add(v.mark)}
