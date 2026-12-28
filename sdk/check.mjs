// npm run mod:check -- file.mjs : reads a mod, plays half a minute with bots, and says what it costs.
import {readFileSync} from 'node:fs'
import {Match,map} from '../runtime/match.mjs'
import {safeWorld} from '../runtime/vphysics.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
import {sandbox,limits,allowance} from '../runtime/sandbox.mjs'
import {modLine} from '../runtime/public/mod-info.js'
const [,,file,size='5',seconds='30']=process.argv
if(!file)throw Error('Usage: npm run mod:check -- sdk/team-deathmatch.mjs [players per side] [seconds]')
const mod=await sandbox(readFileSync(file,'utf8'),{wasm:readFileSync(new URL('../runtime/public/quickjs.wasm',import.meta.url)),seed:()=>1})
console.log(modLine(mod.info)+'\n'+mod.hash)
const run=async create=>{
 const m=new Match(Number(size),60,safeWorld(map),create),took=[],spent=[],share=allowance(m.players.length)
 m.spreadSeed=1
 if(create)m.mode.join(0)
 for(let k=0;k<seconds*60;k++){
  const t=performance.now(),before=mod.left
  m.step(m.players.map(()=>null))
  if(k%2)for(const side of [0,1])snapshot(m,m.players.map(()=>'Bot'),m.players.map(()=>false),m.players.map(()=>0),side)
  took.push(performance.now()-t);if(create)spent.push(Math.min(limits.bank,before+share)-mod.left)
 }
 took.sort((a,b)=>a-b);spent.sort((a,b)=>a-b)
 return {m,mid:took[took.length>>1],late:took[Math.floor(took.length*.99)],most:took.at(-1),spent,share}
}
await run();const without=await run(),w=await run(mod.createMode),part=x=>(100*x/w.share).toFixed(1)+'%'
console.log(`A tick takes ${w.mid.toFixed(2)} ms, 99th ${w.late.toFixed(2)}, longest ${w.most.toFixed(2)} (without the mod ${without.mid.toFixed(2)}, ${without.late.toFixed(2)}, ${without.most.toFixed(2)})`)
console.log(`It uses ${part(w.spent[w.spent.length>>1])} of its share, 99th ${part(w.spent[Math.floor(w.spent.length*.99)])}, most ${part(w.spent.at(-1))}. More than 100% is fine now and then.`)
console.log('Round '+w.m.round+', score '+w.m.score.join(' – ')+', last state '+JSON.stringify(w.m.mode.state()??null)+', screen '+JSON.stringify(w.m.mode.hud()??[]))
