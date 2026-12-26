// Gameplay-feel e2e validation: runs a built or source simulation and measures
// movement and physics quantities that define how the game feels.
import {readFileSync} from 'node:fs'
const idle={yaw:0,pitch:0,f:0,r:0,weapon:1}

export async function measureFeel({base,motionFile,opts={}}={}){
 const {Match,map,move}=await import(base+'match.'+ (opts.ext??'mjs'))
 const {createPhysics}=await import(base+'vphysics.'+(opts.ext??'mjs'))
 const w=createPhysics(map,opts.physics)
 const m=new Match(1,0,w)
 const a=m.players[0]
 const out={}
 // 1. run speed over 60 ticks
 const start=a.p.slice(0,3)
 for(let i=0;i<60;i++)m.step([{...idle,f:1},idle])
 out.runSpeed=Math.hypot(a.p[0]-start[0],a.p[1]-start[1])
 // 2. jump arc height
 const z0=a.p[2]
 let peak=z0
 for(let i=0;i<40;i++){m.step([{...idle,jump:i===0,f:1},idle]);peak=Math.max(peak,a.p[2])}
 out.jumpHeight=peak-z0
 // 3. crouch speed
 const s2=a.p.slice(0,3)
 for(let i=0;i<60;i++)m.step([{...idle,f:1,duck:true},idle])
 out.crouchSpeed=Math.hypot(a.p[0]-s2[0],a.p[1]-s2[1])
 // 4. barrel impulse displacement over 40 ticks
 const w2=createPhysics(map,opts.physics)
 const m2=new Match(1,0,w2)
 const [id,x,y,z]=w2.heavy.find(([pid])=>map.props[pid][0].includes('barrel'))
 w2.tick(m2);w2.strike(id,[x,y,z+20],[1,0,.3],2000)
 for(let i=0;i<40;i++)m2.step([{...idle},idle])
 out.barrelDisplacement=(m2.debris[id]?.[0]??x)-x
 // 5. grenade flight distance
 const w3=createPhysics(map,opts.physics)
 const m3=new Match(1,0,w3)
 const a3=m3.players[0],s3=a3.p.slice(0,3)
 const g={p:[s3[0],s3[1],s3[2]+62],v:[120,0,0],fuse:80,owner:0,kind:'he'}
 m3.thrown.push(g)
 for(let i=0;i<40;i++)m3.step([{...idle},idle])
 out.grenadeDistance=Math.hypot(g.p[0]-s3[0],g.p[1]-s3[1])
 out.grenadeFinalZ=g.p[2]
 return out
}

export async function runBotMatch({base,seconds=120,size=2,opts={}}={}){
 const {Match,map}=await import(base+'match.'+ (opts.ext??'mjs'))
 const {createPhysics}=await import(base+'vphysics.'+(opts.ext??'mjs'))
 const w=createPhysics(map,opts.physics)
 const m=new Match(size,0,w)
 let frames=0
 while(frames<seconds*60&&!m.result){m.step([]);frames++}
 return {frames,score:m.score.slice(),result:m.result,players:m.players.map(a=>({id:a.id,hp:a.hp,kills:a.kills,deaths:a.deaths,p:a.p.slice(0,3)}))}
}
