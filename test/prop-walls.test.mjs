// Barrels, tyres and junk meet walls with their whole outline, not just their middle.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from '../runtime/public/three.module.min.js'
import {Match,map} from '../runtime/match.mjs'
import {createPhysics} from '../runtime/vphysics.mjs'
import {box,buildCollision} from '../runtime/collision.mjs'
const bytes=f=>readFileSync(new URL('../runtime/public/'+f,import.meta.url))
const motion=data=>{const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(bytes('motion.wasm')));new Float32Array(w.memory.buffer,w.buffer(),data.length).set(data);w.init(data.length);return w}
const find=name=>map.props.findIndex(p=>p[0].includes(name)),match=()=>new Match(1,0,null)
const forms={rusty_barrel:[[0,0,22.5],2,14.8,22.5],carparts_tire:[[0,0,0],1,16.5,4.9]}
// The outline of a barrel or tyre as its record says it lies.
function outline(o,kind){
 const [middle,axis,r,h]=forms[kind],e=new T.Euler(o[10],o[8],o[9],'ZYX'),put=p=>new T.Vector3(...p).applyEuler(e).toArray().map((v,j)=>v+o[j])
 const out=[],[u,v]=[0,1,2].filter(j=>j!==axis)
 for(let k=0;k<16;k++)for(const s of [-h,0,h]){const p=[...middle];p[axis]+=s;p[u]+=r*Math.cos(k*Math.PI/8);p[v]+=r*Math.sin(k*Math.PI/8);out.push(put(p))}
 return {middle:put(middle),out}
}
const pack=()=>{const b=bytes(map.collision);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))}

test('in a room of boxes no part of a prop gets behind a wall, into a corner or through a low ledge',()=>{
 // 400 wide inside, with a ledge 12 high along one side and a post in the middle of another
 const solids=[box([-264,-264,-32],[264,264,0]),box([-264,-264,0],[-200,264,200]),box([200,-264,0],[264,264,200]),box([-264,-264,0],[264,-200,200]),box([-264,200,0],[264,264,200]),
  box([150,-200,0],[200,200,12]),box([-20,150,0],[20,200,200])]
 const data=buildCollision({solids,props:map.props}),small={...map,movers:undefined,collision:'test room'},world=createPhysics(small,{motion:motion(data)})
 for(const kind of ['rusty_barrel','carparts_tire'])for(let k=0;k<24;k++){
  const id=find(kind),m=match();world.reset();world.tick(m)
  const a=k*Math.PI/12;world.handle(m,'move',id,{at:[0,0,40],velocity:[Math.cos(a)*600,Math.sin(a)*600,60],spin:[3*Math.sin(k),4*Math.cos(k),2]})
  for(let t=0;t<360;t++){
   world.tick(m);const {out}=outline(m.debris[id],kind)
   let deep=0;for(const p of out)for(const s of solids)deep=Math.max(deep,Math.min(...s.map(([x,y,z,d])=>d-p[0]*x-p[1]*y-p[2]*z)))
   assert.ok(deep<(t<359?6.5:1.5),kind+' '+k+' tick '+t+' is '+deep.toFixed(1)+' inside')
  }
 }
})
test('on Dust2 thrown barrels and tyres come to rest outside the walls',()=>{
 const w=motion(pack()),tree=new Float32Array(w.memory.buffer,w.buffer(),pack().length),solid=[]
 // Without the movable props themselves: they are the last brushes with 24 planes.
 for(let k=tree[0];k<tree.length;k+=8)if(tree[k+7]>0&&tree[tree[k+7]]===24)solid.push(tree[k+7])
 for(const ref of solid.sort((a,b)=>a-b).slice(-26))tree[ref+1]=1
 const nav=Object.values(JSON.parse(readFileSync(new URL('../runtime/nav.json',import.meta.url)))).filter(([c])=>c[3]-c[0]>60&&c[4]-c[1]>60),world=createPhysics(map)
 let thrown=0,inside=0
 for(let k=0;k<120;k++){
  const [c]=nav[(k*37)%nav.length],kind=k%2?'rusty_barrel':'carparts_tire',id=find(kind),a=k*2.4,x=(c[0]+c[3])/2,y=(c[1]+c[4])/2,top=Math.max(c[2],c[5])+45,f=w.trace(x,y,top,0,0,-150,0)
  const at=[x,y,top-150*f+24];if(f<=0||f>=1||[0,1,2,3,4,5,6,7].some(d=>w.trace(...at,Math.cos(d*.785)*24,Math.sin(d*.785)*24,0,0)<1))continue
  const m=match();world.reset();world.tick(m);world.handle(m,'move',id,{at,velocity:[Math.cos(a)*450,Math.sin(a)*450,120],spin:[Math.sin(k)*6,Math.cos(k)*6,2]})
  for(let t=0;t<240;t++)world.tick(m)
  const {middle,out}=outline(m.debris[id],kind);thrown++
  if(out.some(p=>{const d=p.map((v,j)=>v-middle[j]),t=w.trace(...middle,...d,0);return t<1&&Math.abs(w.hitNormal(2))<.65&&-(1-t)*(d[0]*w.hitNormal(0)+d[1]*w.hitNormal(1)+d[2]*w.hitNormal(2))>2||t===0}))inside++
 }
 // It used to be more than a quarter. A few still lean into tight corners.
 assert.ok(thrown>100);assert.ok(inside<=3,inside+' of '+thrown+' rest inside a wall')
})
