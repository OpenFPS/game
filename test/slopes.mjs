// Snow, sand and rock keep everybody on top of them. Used by a test for each map, because a process has only one.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
export async function slopes(name){
 process.env.GAME_MAP=name
 const {Match,map,move}=await import('../runtime/match.mjs')
 const file=f=>readFileSync(new URL('../runtime/'+f,import.meta.url)),data=file('public/'+map.collision)
 const t=new Float32Array(data.buffer.slice(data.byteOffset,data.byteOffset+data.length)),cells=new Map()
 for(let i=t[0];i<t.length;i+=8)if(t[i+7]<0){
  const q=t.slice(-t[i+7],-t[i+7]+9),cell=v=>Math.floor(v/64)
  for(let x=cell(Math.min(q[0],q[3],q[6]));x<=cell(Math.max(q[0],q[3],q[6]));x++)for(let y=cell(Math.min(q[1],q[4],q[7]));y<=cell(Math.max(q[1],q[4],q[7]));y++){const k=x+','+y;cells.set(k,[...cells.get(k)||[],q])}
 }
 // The highest surface here that is no more than `up` over somebody's feet.
 const surface=([x,y,z],up=40)=>{
  let best=-Infinity
  for(const q of cells.get(Math.floor(x/64)+','+Math.floor(y/64))||[]){
   const a=q[3]-q[0],b=q[4]-q[1],c=q[6]-q[0],d=q[7]-q[1],D=a*d-b*c
   if(Math.abs(D)<1e-3)continue
   const u=((x-q[0])*d-(y-q[1])*c)/D,v=((y-q[1])*a-(x-q[0])*b)/D
   if(u<0||v<0||u+v>1)continue
   const h=q[2]+u*(q[5]-q[2])+v*(q[8]-q[2]);if(h<z+up)best=Math.max(best,h)
  }
  return best
 }
 const spots=Object.values(JSON.parse(file(name==='office'?'office-nav.json':'nav.json'))).map(([c])=>[(c[0]+c[3])/2,(c[1]+c[4])/2,Math.max(c[2],c[5],c[6],c[7])+4])
  .filter(([x,y])=>[-64,0,64].some(i=>[-64,0,64].some(j=>cells.has(Math.floor((x+i)/64)+','+Math.floor((y+j)/64)))))
 const a=new Match(1,0,null).players[0];let runs=0
 for(const spot of spots.filter((_,i)=>i%5===0))for(let k=0;k<8;k++)for(const how of ['walk','hop','crouch']){
  const p=[...spot,0,0,0,0,72,0,0,0,0,0,0,0,0]
  for(let i=0;i<12;i++)move(p,{f:0,r:0,yaw:0,pitch:0},a)
  if(!p[6]||surface(p)>p[2]+2)break
  runs++
  for(let i=0;i<110;i++){
   const from=p.slice(0,3);move(p,{f:1,r:0,yaw:k*Math.PI/4,pitch:0,jump:how!=='walk'&&i%30<2,duck:how==='crouch'&&i%30<18},a)
   assert(surface(p)<p[2]+4||surface(from)>from[2]+2,name+': '+how+' from '+from.map(Math.round)+' gets under the ground at '+p.slice(0,3).map(Math.round))
  }
 }
 assert(runs>500,'only '+runs+' runs')
}
