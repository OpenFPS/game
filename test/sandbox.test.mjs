// Mods come from strangers. Whatever one does, the game goes on, and it gets only what it asked for openly.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Match,map} from '../runtime/match.mjs'
import {safeWorld} from '../runtime/vphysics.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
import {sandbox,limits} from '../runtime/sandbox.mjs'
import {checkInfo,modLine,modFault,reportLink,powers} from '../runtime/public/mod-info.js'
import {cleanHud} from '../runtime/public/hud.js'
import {game} from '../pages/project.js'
import {meter} from '../sdk/quickjs/meter.mjs'
const wasm=readFileSync('runtime/public/quickjs.wasm'),every=Object.keys(powers)
const load=(code,uses=every)=>sandbox(`export const info={name:'Test',version:'1.0.0',uses:${JSON.stringify(uses)}}\n`+code,{wasm,seed:()=>7})
const mode=(hooks,uses)=>load(`export function createMode(api){let n=0;return {${hooks}}}`,uses)
const idle=m=>m.players.map(()=>({yaw:0,pitch:0,f:0,r:0,weapon:0}))
const play=(mod,ticks=1,size=1,physics=null)=>{const m=new Match(size,0,physics,mod.createMode);for(let k=0;k<ticks;k++)m.step(idle(m));return m}
const show=m=>JSON.parse(snapshot(m,m.players.map(()=>'x'),m.players.map(()=>true),m.players.map(()=>0),0))

test('a mod changes the match only through requests, and sees copies',async()=>{
 const mod=await mode(`
  spawn(p){api.give(p.id,'scout');api.speed(p.id,1.5)},
  tick(){
   n++
   if(n===1){try{api.match.players[0].hp=1}catch(e){this.said=e.message}
    api.health(0,50,20);if(api.match.players[0].hp!==50)throw Error('stale')
    api.place(1,{at:[0,0,500]});api.clock(1234);api.after(2,()=>api.finish(1,'Done'))}
  },
  state(){return {said:this.said,n}},hud(){return [{text:'Hello',x:10,y:10},{text:'<b>CT</b>',team:1}]}`)
 const m=play(mod)
 assert.equal(m.players[0].loadout[0],'scout');assert.equal(m.players[0].speedScale,1.5)
 assert.equal(m.players[0].hp,50);assert.equal(m.players[0].armor,20);assert.equal(m.time,1234)
 assert(m.players[1].p[2]>400)
 const s=show(m);assert.match(s.mod.said,/read-only|not writable/);assert.deepEqual(s.hud,[{text:'Hello',x:10,y:10}])
 m.step(idle(m));m.step(idle(m));assert.equal(m.result,'Done')
})
test('what a mod does not list, it does not get',async()=>{
 const calls={weapons:"api.give(0,'ak47')",players:'api.place(0,{velocity:[0,0,9]})',props:'api.props.hide(0)',explosions:'api.explode([0,0,0],{by:0})',score:"api.finish(0,'x')"}
 for(const [need,call] of Object.entries(calls)){
  const mod=await mode(`tick(){${call}}`,every.filter(k=>k!==need))
  assert.throws(()=>play(mod),RegExp("Add '"+need+"' to info.uses"))
  play(await mode(`tick(){if(!n++)${call}}`,[need]))
 }
 for(const [need,hook] of Object.entries({input:'command(){}',damage:'damageScale(){}',chat:'say(){}',rules:'freeForAll:true'}))
  assert.throws(()=>play({createMode:()=>{throw 0}}),()=>true),await mode(hook,[]).then(mod=>assert.throws(()=>play(mod),RegExp("'"+need+"'")))
})
test('nothing of the outside is in reach',async()=>{
 const names=['process','require','fetch','WebAssembly','self','window','document','localStorage','setTimeout','XMLHttpRequest','WebSocket','Buffer','Date','ask','module','importScripts','postMessage','crypto','performance','console']
 const mod=await load(`export const createMode=api=>({state(){
  const seen=${JSON.stringify(names)}.filter(k=>k in globalThis)
  // The usual way out: the maker of the maker of some object.
  for(const o of [api,api.match,api.match.players[0],api.look,api.shop,Error(),()=>{}]){
   const g=o.constructor.constructor('return this')()
   if(g!==globalThis||'process' in g||'document' in g)seen.push('escape')
  }
  try{api.give(0,{toString(){return 'ak47'}})}catch{}
  // Its own language it may break as it likes.
  Object.prototype.polluted=1
  return {seen}
 }})`)
 const m=play(mod);assert.deepEqual(m.mode.state(),{seen:[]})
 assert.equal({}.polluted,undefined)
 for(const code of ["import fs from 'node:fs'\nexport const createMode=()=>({})","export const createMode=()=>({tick(){import('node:fs').then(()=>{throw 1})}})"]){
  try{const n=play(await load(code),5);assert.equal(n.result,'')}catch(error){assert.doesNotMatch(error.message,/undefined is not/)}
 }
})
const greedy={
 'an endless loop':'for(;;);','a hidden endless loop':'try{for(;;);}finally{for(;;);}','one slow search':'"a".repeat(2e6).indexOf("a".repeat(1000)+"b")',
 'slow searches in a loop':'const a="a".repeat(2e6)+"x",b="a".repeat(2e6)+"y";for(;;)a===b','joins in a loop':'for(;;)new Array(1e5).join("abcdefgh")',
 'memory':'const a=[];for(;;)a.push(new Array(1e4).fill(0))','a huge text':'let s="a";for(;;)s+=s','a hopeless pattern':'/^(a+)+$/.test("a".repeat(40)+"b")',
 'a deep text':'JSON.parse("[".repeat(1e6))','a deep call':'const f=()=>f();f()','a deep generator':'function*g(){yield*g()}[...g()]','sorting':'for(;;)Array.from({length:1e5},(_,i)=>""+i%7).sort()',
 'requests':'for(;;)api.look(0)','explosions':'for(;;)api.explode([0,0,99],{by:0})','respawning for ever':'api.damage','big numbers':'9n**9999999n','a trap in the error':'throw {get message(){for(;;);}}','a huge answer':'n="x".repeat(1e6);return'
}
test('a greedy mod is stopped quickly, and the next match starts afresh',async t=>{
 const world=safeWorld(map)
 for(const [name,code] of Object.entries(greedy)){
  if(code==='api.damage')continue
  const mod=await mode(`tick(){if(api.match.frame===3){${code}}},state(){return {n}}`),before=process.memoryUsage().rss
  const m=new Match(2,0,world,mod.createMode),began=performance.now()
  let error
  try{for(let k=0;k<6;k++){m.step(idle(m));m.mode.state()}}catch(e){error=e}
  const took=performance.now()-began
  assert(error,name+' went unnoticed');assert(took<400,name+' took '+took);assert(error.message.length<500)
  t.diagnostic(name+': '+took.toFixed(0)+' ms, '+error.message.slice(0,110)+', '+((process.memoryUsage().rss-before)/1048576).toFixed(0)+' MB')
  await mod.next();const again=new Match(2,0,world,mod.createMode);again.step(idle(again))
 }
})
test('a mod that loops while loading is refused',async()=>{
 await assert.rejects(load('for(;;);\nexport const createMode=()=>({})'),/more time/)
 await assert.rejects(load('await new Promise(()=>{});export const createMode=()=>({})').then(mod=>play(mod)))
 await assert.rejects(sandbox('x'.repeat(limits.code+1),{wasm}),/at most/)
 await assert.rejects(sandbox('export const createMode=()=>({})',{wasm}),/info/)
})
test('the same mod does the same everywhere',async()=>{
 const code=`tick(){n+=Math.random();for(let i=0;i<500;i++)n=n*31%977},state(){return {n}}`,ends=[]
 for(let k=0;k<2;k++){const mod=await mode(code),m=play(mod,50);ends.push([m.mode.state().n,mod.left])}
 assert.deepEqual(ends[0],ends[1])
})
test('hooks can set off hooks, and errors say where they come from',async()=>{
 const mod=await mode(`customObjective:true,spawn(p){n++},tick(){if(api.match.frame===2)api.respawn(0)},state(){return {n}}`)
 const m=play(mod);m.players[0].hp=0;m.step(idle(m));assert.equal(m.mode.state().n,3)
 const bad=await mode(`\ntick(){\n null.x\n}`)
 assert.throws(()=>play(bad),/Mode hook tick\(\) failed: .*mod\.js:\d+/)
 for(const [hooks,why] of [['damageScale(){return 99}','damage scale'],['joim(){}','Unknown mode hook'],['state(){return "x".repeat(5000)}','4096'],['mix:{damage:9}',''],['command(){return {yaw:"x"}}','yaw']]){
  const broken=await mode(hooks)
  assert.throws(()=>{const m=play(broken,2);m.mode.scale?.(0,1,'ak47','head',9);m.mode.state()},RegExp(why))
 }
})
test('an engine that broke inside a nested hook runs nothing more',async()=>{
 const mod=await mode(`customObjective:true,spawn(p){if(api.match.frame===2)JSON.parse('['.repeat(1e6))},tick(){if(api.match.frame===2){try{api.respawn(0)}catch{}api.health(1,7)}}`)
 const m=play(mod);m.players[0].hp=0
 assert.throws(()=>m.step(idle(m)),/more time or memory/);assert.equal(m.players[1].hp,100)
})
test('what a mod says about itself and shows is plain and short',()=>{
 for(const info of [null,{},{name:'',version:'1.0.0'},{name:'a'.repeat(33),version:'1.0.0'},{name:'a\u202eb',version:'1.0.0'},{name:'a',version:'1'},{name:'a',version:'1.0.0',uses:['all']},{name:'a',version:'1.0.0',uses:['toString']},{name:'a',version:'1.0.0',uses:[['props']]}])
  {assert.throws(()=>checkInfo(info));assert.equal(modLine(info),'')}
 assert.equal(modLine({name:'Gun game',version:'1.2.0',uses:['weapons','score']}),'Mod: Gun game 1.2.0 · Can give weapons, decide rounds')
 const about='# Rules\n\n- one\n\t- two'
 assert.equal(checkInfo({name:'a',version:'1.0.0',about}).about,about);assert(!('about' in checkInfo({name:'a',version:'1.0.0'})))
 assert.equal(checkInfo({name:'a',version:'1.0.0',cover:'guns'}).cover,'guns');assert(!('cover' in checkInfo({name:'a',version:'1.0.0'})))
 for(const cover of ['','../x','https://example.com/a.jpg',7,null])assert.throws(()=>checkInfo({name:'a',version:'1.0.0',cover}),/info.cover/)
 for(const bad of [7,null,'a\u202eb','a\u0000b','x'.repeat(4001)])assert.throws(()=>checkInfo({name:'a',version:'1.0.0',about:bad}),/info.about/)
 const items=cleanHud([null,7,{},{text:{}},{text:'a\u202eb\n'+'c'.repeat(99),x:1e9,y:NaN,color:'red;background:url(x)',size:'huge',onclick:'x'},{bar:7,at:[1,2,1/0]},{text:'ok',at:[1,2,3],team:1},...Array(50).fill({text:'x'})])
 assert(items.length<=64);assert.deepEqual(items[0],{text:'a b '+'c'.repeat(76),x:98,y:12});assert.deepEqual(items[1],{bar:1,x:50,y:12});assert.deepEqual(items[2],{text:'ok',at:[1,2,3],team:1})
})
test('a blocked mod does not start, and a report names the exact file',async()=>{
 const mod=await load('export const createMode=()=>({})')
 await assert.rejects(sandbox("export const info={name:'Test',version:'1.0.0',uses:"+JSON.stringify(every)+"}\nexport const createMode=()=>({})",{wasm,refused:{[mod.hash]:'Unkind'}}),e=>/blocked: Unkind/.test(e.message)&&modFault(e.message))
 const link=new URL(reportLink({...mod.info,hash:mod.hash}))
 assert.equal(link.origin+link.pathname,'https://github.com/'+game+'/issues/new')
 assert(link.searchParams.get('body').includes(mod.hash));assert.equal(link.searchParams.get('title'),'Mod report: Test 1.0.0')
 for(const hash of [undefined,'x','javascript:alert(1)'])assert.equal(reportLink({...mod.info,hash}),null)
})
test('the fuel gauge stops code between any two steps',async()=>{
 // (func (export "f") (loop br 0)), written by hand.
 const loop=new Uint8Array([0,97,115,109,1,0,0,0, 1,4,1,0x60,0,0, 3,2,1,0, 7,5,1,1,0x66,0,0, 10,9,1,7,0,3,0x40,0x0c,0,0x0b,0x0b])
 const {wasm:out,stats}=meter(loop),{instance}=await WebAssembly.instantiate(out)
 assert.deepEqual(stats,{functions:1,loops:1,bulk:0})
 instance.exports.fuel.value=1000
 assert.throws(()=>instance.exports.f(),WebAssembly.RuntimeError);assert.equal(instance.exports.fuel.value,0)
 assert.throws(()=>meter(new Uint8Array(9)))
})
test('a mod that thinks for every player lasts as long at 5 vs 5 as at 2 vs 2',async()=>{
 const busy=`export const info={name:'Test',version:'1.0.0',uses:['weapons','time','rules','input']}
 export const createMode=api=>({version:1,weapons:{all:{bulletSpeed:600,damage:0,rate:600}},spawn(p){api.give(p.id,'ak47')},
  tick(){if(api.match.frame===api.match.freeze+20)api.timeScale(.2)},command:()=>api.match.frame>api.match.freeze?{fire:true,weapon:0}:{},
  hud:()=>[{text:api.bullets.list().length+' at '+api.match.timeScale}]})`
 for(const size of [2,5]){
  const mod=await sandbox(busy,{wasm,seed:()=>7}),m=new Match(size,0,safeWorld(map),mod.createMode)
  for(let k=0;k<1500;k++){m.step(m.players.map(()=>null));if(k%3===0)m.mode.hud()}
  assert(mod.left>limits.bank/2,size+' vs '+size+' leaves '+mod.left)
 }
})
test('the examples play',async()=>{
 for(const name of ['team-deathmatch','gravity-gun','breakables']){
  const mod=await sandbox(readFileSync('sdk/'+name+'.mjs','utf8'),{wasm,seed:()=>7}),m=new Match(3,0,safeWorld(map),mod.createMode)
  for(let k=0;k<900;k++)m.step(m.players.map(()=>null))
  assert(m.frame>10);cleanHud(m.mode.hud())
 }
})
