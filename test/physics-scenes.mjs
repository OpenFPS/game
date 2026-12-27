// The same hits, throws and falls in any engine, summed up as distributions.
// One bounce amplifies tiny differences, so single paths are not comparable
// between engines. What a player sees is how far, how high, how flat, how long.
//
// Record from a checkout that still has the retired engine:
//   node test/physics-scenes.mjs /path/to/old/checkout > test/physics-distributions.json
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {ids} from '../runtime/public/body-links.js'

const spots=[[-832,-760,129.2]]
const at=(list,p)=>[...list].sort((a,b)=>a-b)[Math.floor(p*(list.length-1))]
const blow=(c,s,region='chest')=>({dir:[c,s,0],force:region==='head'?31200:24000,region})
const spread=list=>[.25,.5,.75].map(p=>+at(list,p).toFixed(2))

export async function scenes(base,only,tuning){
 const load=f=>import(new URL('runtime/'+f,base))
 const {Match,map}=await load('match.mjs'),{createPhysics}=await load('vphysics.mjs'),{joints}=await load('hitpose.mjs')
 const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('runtime/public/motion.wasm',base))))
 const tree=readFileSync(new URL('runtime/public/'+map.collision,base))
 new Uint8Array(w.memory.buffer,w.buffer(),tree.length).set(tree);w.init(tree.length/4)
 const world=createPhysics(map,{tuning}),out={},faults={}
 const start=size=>{const m=new Match(size,0,world);world.reset();world.tick(m);return m}
 // standing places around the map: every bot spawn plus fixed open ground
 const places=[...spots,...new Match(5,0,world).players.map(a=>a.p.slice(0,3))]
 const turn=k=>k*Math.PI/4+.2
 const flat=([a,,c])=>Math.acos(Math.min(1,Math.abs(Math.cos(a)*Math.cos(c))))*180/Math.PI

 if(!only||only==='barrels'){
  const barrels=world.heavy.filter(([id])=>map.props[id][0].includes('barrel')).slice(0,10)
  for(const force of [2000,4000,8000]){
   const far=[],high=[];let restless=0,adrift=0
   for(const [id,x,y,z] of barrels)for(let d=0;d<8;d++){
    const m=start(1),c=Math.cos(turn(d)),s=Math.sin(turn(d));let top=0,last=null,went=0,flips=0
    world.strike(id,[x-c*14,y-s*14,z+36],[c,s,0],force)
    for(let k=0;k<240;k++){
     world.tick(m);const o=m.debris[id]
     top=Math.max(top,o[2]-z)
     // bobbing up and down in place, not rolling downhill
     if(last&&k>180){const dz=o[2]-last[2];if(dz*went<0&&Math.abs(dz)>.5)flips++;if(Math.abs(dz)>.5)went=dz}
     last=o.slice()
    }
    if(flips>10)restless++ // one or two hops are just rolling
    const o=m.debris[id],ground=w.trace(o[0],o[1],o[2]+60,0,0,-400,0)
    if(Math.hypot(o[3],o[4],o[5])<3&&o[2]+60-400*ground<o[2]-50)adrift++
    far.push(Math.hypot(o[0]-x,o[1]-y));high.push(top)
   }
   out['barrel '+force+' distance']=spread(far);out['barrel '+force+' height']=spread(high)
   faults['barrel '+force+' restless']=restless;faults['barrel '+force+' hanging in the air']=adrift
  }
 }
 if(!only||only==='weapons'){
  const far=[],tilt=[],rest=[];let lost=0
  for(const code of ['ak47','deagle'])for(const p of places)for(let d=0;d<8;d++){
   const m=start(1),a=m.players[0];a.p.splice(0,6,...p,0,0,0);a.yaw=turn(d);a.pitch=0
   const item={p:p.slice(),code,toss:true,owner:0,at:0,id:1,yaw:a.yaw};m.drops.push(item);world.drop(item,a)
   let still=240,last=item.p
   for(let k=1;k<=240;k++){world.tick(m);if(k%5===0){if(Math.hypot(...item.p.map((x,j)=>x-last[j]))>.3)still=240;else if(still===240)still=k;last=item.p.slice()}}
   far.push(Math.hypot(item.p[0]-p[0],item.p[1]-p[1]));tilt.push(flat(item.angles||[0,0,0]));rest.push(still/60)
   if(item.p[2]<p[2]-150)lost++
  }
  out['weapon distance']=spread(far);out['weapon tilt']=spread(tilt);out['weapon seconds to rest']=spread(rest);faults['weapon lost']=lost
 }
 if(!only||only==='grenades'){
  const far=[],speed=[],high=[]
  for(const p of places)for(let d=0;d<8;d++)for(const [h,u] of [[550,150],[300,-80]]){
   const m=start(1),g={p:[p[0],p[1],p[2]+60],v:[Math.cos(turn(d))*h,Math.sin(turn(d))*h,u],fuse:900,owner:0,kind:'he',born:0,id:1};m.thrown.push(g)
   for(let k=1;k<=86;k++){world.tick(m);world.projectile(g,w,k)}
   far.push(Math.hypot(g.p[0]-p[0],g.p[1]-p[1]));speed.push(Math.hypot(...g.v));high.push(g.p[2]-p[2])
  }
  out['grenade distance at fuse']=spread(far);out['grenade speed at fuse']=spread(speed);out['grenade height at fuse']=spread(high)
 }
 if(!only||only==='bodies'){
  // a rifle bullet to the chest or the head, standing still or running into it
  const list={'top at 0.5 s':[],'top at rest':[],'travel':[],'hips at 0.5 s':[],'hips height at rest':[],'head height at rest':[],'length at rest':[],'width at rest':[],'seconds to rest':[],'far travel, head hit':[]};let outside=0
  for(const p of places)for(let d=0;d<8;d++)for(const run of [0,220])for(const region of ['chest','head']){
   const m=start(1),a=m.players[0],c=Math.cos(turn(d)),s=Math.sin(turn(d))
   a.p.splice(0,6,p[0],p[1],p[2],-c*run,-s*run,0);a.yaw=turn(d);a.hp=0
   world.fall(a,joints(a,0,w),[c,s],w,blow(c,s,region))
   const at=k=>a.rag.slice(ids.indexOf(k)*3,ids.indexOf(k)*3+3)
   const middle=()=>{const r=a.rag;let x=0,y=0,z=-1e9;for(let i=0;i<r.length;i+=3){x+=r[i];y+=r[i+1];z=Math.max(z,r[i+2])}return [x*3/r.length,y*3/r.length,z]}
   const from=middle();let last=a.rag.slice(),still=145
   for(let k=1;k<=145;k++){world.tick(m);if(k===30){list['top at 0.5 s'].push(middle()[2]-p[2]);list['hips at 0.5 s'].push(at(0)[2]-p[2])}
    if(k%5===0){if(a.rag.some((x,i)=>Math.abs(x-last[i])>1.5))still=145;else if(still===145)still=k;last=a.rag.slice()}}
   const to=middle(),feet=[0,1,2].map(j=>(at(3)[j]+at(7)[j])/2),went=Math.hypot(to[0]-from[0],to[1]-from[1])
   list['top at rest'].push(to[2]-p[2]);list['travel'].push(went);if(region==='head')list['far travel, head hit'].push(went)
   const ground=k=>{const q=at(k);return 120*w.trace(q[0],q[1],q[2]+30,0,0,-120,0)-30}
   list['hips height at rest'].push(ground(0));list['head height at rest'].push(ground(14))
   list['length at rest'].push(Math.hypot(...at(14).map((x,j)=>x-feet[j])));list['width at rest'].push(Math.hypot(...at(18).map((x,j)=>x-at(31)[j])))
   list['seconds to rest'].push(still/60)
   for(let i=0;i<a.rag.length;i+=3){const e=[p[0],p[1],p[2]+40],v=[0,1,2].map(j=>a.rag[i+j]-e[j]);const t=w.trace(...e,...v,0);if(t<1&&(1-t)*Math.hypot(...v)>6&&Math.abs(w.hitNormal(2))<.3){outside++;break}}
  }
  for(const [k,v] of Object.entries(list))out['body '+k]=spread(v)
  faults['body through wall']=outside
 }
 if(!only||only==='contacts'){
  // everything that moves meets everything else that moves
  const barrels=world.heavy.filter(([id])=>map.props[id][0].includes('barrel')).slice(0,10)
  const moved=(m,id,x,y,z)=>{const o=m.debris[id];return o?Math.hypot(o[0]-x,o[1]-y,o[2]-z):0}
  const throwGun=(m,p,yaw,code='ak47',toss=true)=>{const a=m.players[0];a.p.splice(0,6,...p,0,0,0);a.yaw=yaw;a.pitch=0;const item={p:p.slice(),code,toss,owner:0,at:0,id:m.drops.length+1,yaw};m.drops.push(item);world.drop(item,a);return item}
  const die=(m,i,p,c,s,run)=>{const a=m.players[i];a.p.splice(0,6,...p,c*run,s*run,0);a.yaw=Math.atan2(s,c);a.hp=0;world.fall(a,joints(a,0,w),[c,s],w,blow(c,s));return a}
  const nade=(m,p,v)=>{const g={p,v,fuse:900,owner:0,kind:'he',born:0,id:1};m.thrown.push(g);return g}
  const open=(x,y,z,c,s,d)=>w.trace(x,y,z+30,c*d,s*d,0,0)>=1||0
  const run=(m,n)=>{for(let k=1;k<=n;k++){world.tick(m);for(const g of m.thrown)world.projectile(g,w,k)}}
  const top=a=>Math.max(...a.rag.filter((_,i)=>i%3===2))
  {const lift=[],gap=[]
   for(const p of places)for(let d=0;d<4;d++){const m=start(1),guns=[]
    for(let k=0;k<4;k++){guns.push(throwGun(m,p,turn(d)+k*.02,'ak47',true));run(m,40)}
    run(m,180);lift.push(Math.max(...guns.map(g=>g.p[2]))-Math.min(...guns.map(g=>g.p[2])))
    for(let i=0;i<4;i++)for(let k=0;k<i;k++)gap.push(Math.hypot(...guns[i].p.map((x,j)=>x-guns[k].p[j])))}
   out['gun pile height']=spread(lift);out['gun pile spacing']=spread(gap)}
  {const high=[]
   for(const p of places)for(let d=0;d<4;d++){const m=start(2);die(m,0,p,Math.cos(turn(d)),Math.sin(turn(d)),0);run(m,50);const b=die(m,1,p,Math.cos(turn(d)),Math.sin(turn(d)),0);run(m,90);high.push(top(b)-p[2])}
   out['body on body top']=spread(high)}
  const hit={'body into barrel':[],'gun into barrel':[],'grenade into barrel':[],'barrel into gun':[],'barrel into body':[]}
  for(const [id,x,y,z] of barrels)for(let d=0;d<8;d++){
   const c=Math.cos(turn(d)),s=Math.sin(turn(d));if(!open(x-c*17,y-s*17,z,-c,-s,75))continue
   const q=[x-c*50,y-s*50,z+1]
   {const m=start(1);die(m,0,q,c,s,250);run(m,145);hit['body into barrel'].push(moved(m,id,x,y,z))}
   {const m=start(1);throwGun(m,q,turn(d));run(m,200);hit['gun into barrel'].push(moved(m,id,x,y,z))}
   {const m=start(1);nade(m,[x-c*60,y-s*60,z+36],[c*600,s*600,60]);run(m,200);hit['grenade into barrel'].push(moved(m,id,x,y,z))}
   {const m=start(1),g=throwGun(m,[x-c*60,y-s*60,z+1],turn(d),'ak47',false);run(m,120);m.players[0].p.splice(0,3,0,0,-9000);const from=g.p.slice();world.strike(id,[x,y,z+22],[-c,-s,0],5000);run(m,200);hit['barrel into gun'].push(Math.hypot(...g.p.map((v,j)=>v-from[j])))}
   {const m=start(1),a=die(m,0,[x-c*60,y-s*60,z+1],-c,-s,0);run(m,40);const f=a.rag.slice();world.strike(id,[x,y,z+22],[-c,-s,0],5000);run(m,100);let t=0;for(let i=0;i<f.length;i+=3)t+=Math.hypot(a.rag[i]-f[i],a.rag[i+1]-f[i+1])*3/f.length;hit['barrel into body'].push(t)}
  }
  const small={'grenade into junk':[],'gun into junk':[],'body into junk':[]}
  for(const [id,x,y,z] of map.loose)for(let d=0;d<4;d++){
   const c=Math.cos(turn(d)),s=Math.sin(turn(d));if(!open(x-c*8,y-s*8,z-20,-c,-s,60))continue
   {const m=start(1);nade(m,[x-c*40,y-s*40,z+8],[c*400,s*400,-20]);run(m,200);small['grenade into junk'].push(moved(m,id,x,y,z))}
   {const m=start(1);throwGun(m,[x-c*45,y-s*45,z],turn(d));run(m,200);small['gun into junk'].push(moved(m,id,x,y,z))}
   {const m=start(1);die(m,0,[x-c*20,y-s*20,z+1],c,s,0);run(m,145);small['body into junk'].push(moved(m,id,x,y,z))}
  }
  for(const [k,v] of Object.entries({...hit,...small}))out[k]=spread(v)
 }
 return {out,faults}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const base=pathToFileURL((process.argv[2]||'.').replace(/\/?$/,'/'))
 const s=await scenes(base,process.argv[3],JSON.parse(process.argv[4]||'{}'));console.log(JSON.stringify(s,null,1).replace(/\[\s+([^\]]+?)\s+\]/g,(_,x)=>'['+x.replace(/\s+/g,'')+']'))
}
