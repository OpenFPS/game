// Everybody leaves the place they came to life in, also when the person with the bomb stands still.
// Runs once a map: node sets GAME_MAP before the engine loads.
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const play=`import {Match,map} from './runtime/match.mjs';import {safeWorld} from './runtime/vphysics.mjs'
let stood=0,all=0
for(const [seed,human] of [[977,false],[1954,process.env.GAME_MAP==='dust2']]){const m=new Match(5,60,safeWorld(map));m.spreadSeed=seed
 for(let r=0,from,far,lived;m.round<=8;){
  if(m.round!==r){r=m.round;from=m.players.map(a=>a.p.slice());far=from.map(()=>0);lived=from.map(()=>0)}
  m.step(m.players.map(a=>human&&!a.id?{yaw:a.yaw,pitch:a.pitch,weapon:a.weapon,f:0,r:0}:null))
  if(m.frame<m.freeze||m.result)continue
  for(const {id,hp,p} of m.players)if(hp&&!(human&&!id)){far[id]=Math.max(far[id],Math.hypot(p[0]-from[id][0],p[1]-from[id][1]));const t=++lived[id];if(t===1200){all++;if(far[id]<200)stood++}if(human&&t===4200&&!(id%2)&&Math.hypot(p[0]-from[id][0],p[1]-from[id][1])<500)stood++}}}
console.log(JSON.stringify({all,stood}))`
for(const map of ['dust2','office'])test('no bot takes root at its spawn: '+map,()=>{
 const {all,stood}=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',play],{cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,GAME_MAP:map},encoding:'utf8'}))
 assert(all>60,'only '+all);assert.equal(stood,0)
})
