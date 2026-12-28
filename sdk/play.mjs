// Does a mod still work? Plays it with bots, first five on each side and then one, and tries every place it puts
// people. node sdk/play.mjs file.mjs prints the outcome as JSON. The server browser runs this over all listed games
// before a new version of the engine goes out.
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {Match,map,move} from '../runtime/match.mjs'
import {safeWorld} from '../runtime/vphysics.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
import {sandbox} from '../runtime/sandbox.mjs'
const quarter=Math.PI/4
// In how many of eight directions one can walk away from here, once landed.
export function waysOut([x,y,z]){
 const p=new Array(16).fill(0),still={yaw:0,pitch:0,f:0,r:0};p.splice(0,3,x,y,z);p[7]=72
 for(let t=0;t<90;t++)move(p,still)
 if(z-p[2]>1500)return 0
 let ways=0
 for(let d=0;d<8;d++){const q=p.slice();for(let t=0;t<30;t++)move(q,{...still,yaw:d*quarter,f:1});if(Math.hypot(q[0]-p[0],q[1]-p[1])>32)ways++}
 return ways
}
export async function play(code,{seconds=300}={}){
 const mod=await sandbox(code,{wasm:readFileSync(new URL('../runtime/public/quickjs.wasm',import.meta.url)),seed:()=>1}),spots=new Map()
 const out={name:mod.info.name,version:mod.info.version,hash:mod.hash,rounds:0,spots:0,trapped:[],error:null}
 let at='at the start'
 try{
  for(const size of [5,1]){
   await mod.next()
   const m=new Match(size,60,safeWorld(map),api=>mod.createMode(Object.create(api,{place:{value:(id,o)=>{
    if(o?.at)spots.set(o.at.map(Math.round).join(),[...o.at])
    return api.place(id,o)
   }}})))
   m.spreadSeed=1;m.mode.join(0)
   for(let k=0;k<seconds*60/(size===5?1:3);k++){
    at=size+' vs '+size+', after '+Math.round(k/60)+' s'
    m.step(m.players.map(()=>null))
    if(k%30===0)snapshot(m,m.players.map(()=>'Bot'),m.players.map(()=>false),m.players.map(()=>0),0)
   }
   out.rounds+=m.round
  }
 }catch(e){out.error=at+': '+String(e.message).slice(0,300)}
 // A mod may throw people about anywhere it likes. Only the first few hundred places are tried.
 const tried=[...spots.values()].slice(0,300)
 out.spots=tried.length;out.trapped=tried.filter(p=>!waysOut(p)).map(p=>p.map(Math.round))
 return out
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [,,file,seconds='300']=process.argv
 if(!file)throw Error('Usage: node sdk/play.mjs sdk/team-deathmatch.mjs [seconds]')
 console.log(JSON.stringify(await play(readFileSync(file,'utf8'),{seconds:Number(seconds)}).catch(e=>({error:String(e.message).slice(0,300),spots:0,trapped:[]}))))
}
