// OPhysics: an open, original rigid-body engine for this project.
//
// It replaces the pinned VPhysics/Havok/IVP wasm solver with a compact
// deterministic solver of our own:
//   - cylinders, boxes and balls that all collide with each other,
//   - contacts against the shared world collision tree (terrain, static props,
//     floors) via the motion module's trace,
//   - resting bodies cost almost nothing.
//
// The public API mirrors createPhysics(map) used by Match so the match code
// does not change. Behaviour is similar to the retired solver, not identical.

import {toss} from './toss.mjs'
import {step as flyGrenade} from './grenade.mjs'
import {mobileSolid,movingCover,moverIds} from './public/solids.js'
import {fixtures} from './public/fixtures.js'
import {links,ids} from './public/body-links.js'
import {parts,weight,heft,thick,range} from './body-parts.mjs'
import {read,gunBounds} from './physics-data.mjs'
import {readFileSync} from 'node:fs'
import {tuningFor} from './physics-tuning.mjs'

const rad=Math.PI/180
const offsets=links.map(([a,b])=>[3*ids.indexOf(a),3*ids.indexOf(b)])

const v3={
 add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],
 sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
 mul:(a,s)=>[a[0]*s,a[1]*s,a[2]*s],
 dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
 len:a=>Math.sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2]), // much faster than Math.hypot
 norm:a=>{const l=v3.len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]},
}

// --- quaternion helpers (x,y,z,w) -----------------------------------------
const q={
 // ZYX rotation order (matching the renderer's Euler 'ZYX'): R = Rz(z)Ry(y)Rx(x).
 // Angles are stored as [pitch,yaw,roll], the order match.mjs and the renderer use.
 fromEuler:(y,z,x)=>{
  const c1=Math.cos(x/2),c2=Math.cos(y/2),c3=Math.cos(z/2)
  const s1=Math.sin(x/2),s2=Math.sin(y/2),s3=Math.sin(z/2)
  return [s1*c2*c3+c1*s2*s3,c1*s2*c3-s1*c2*s3,c1*c2*s3+s1*s2*c3,c1*c2*c3-s1*s2*s3]
 },
 toEuler:(q)=>{
  const [x,y,z,w]=q
  const sinr=2*(w*x+y*z),cosr=1-2*(x*x+y*y)
  const sinp=2*(w*y-z*x)
  const siny=2*(w*z+x*y),cosy=1-2*(y*y+z*z)
  const rx=Math.atan2(sinr,cosr)
  const ry=Math.abs(sinp)>=1?Math.sign(sinp)*Math.PI/2:Math.asin(sinp)
  const rz=Math.atan2(siny,cosy)
  return [ry,rz,rx]
 },
 integ:(q,w,dt)=>{ // w: angular velocity (rad/s)
  const [qx,qy,qz,qw]=q
  const wx=w[0]*.5*dt,wy=w[1]*.5*dt,wz=w[2]*.5*dt
  const dx=(wy*qz-wz*qy)+(wx*qw),dy=(wz*qx-wx*qz)+(wy*qw),dz=(wx*qy-wy*qx)+(wz*qw),dw=-(wx*qx+wy*qy+wz*qz)
  let [x,y,z,s]=[qx+dx,qy+dy,qz+dz,qw+dw]
  const l=Math.hypot(x,y,z,s)||1
  return [x/l,y/l,z/l,s/l]
 },
 inv:([x,y,z,w])=>[-x,-y,-z,w],
 rot:(q,v)=>{
  const [x,y,z,w]=q
  const ix=w*v[0]+y*v[2]-z*v[1],iy=w*v[1]+z*v[0]-x*v[2],iz=w*v[2]+x*v[1]-y*v[0],iw=-x*v[0]-y*v[1]-z*v[2]
  return [ix*w+iw*-x+iy*-z-iz*-y,iy*w+iw*-y+iz*-x-ix*-z,iz*w+iw*-z+ix*-y-iy*-x]
 },
}

// --- OPH hull loading -----------------------------------------------------
let hullCache=null
// OPH hulls come through physics-data's read(), which the Pages build serves
// from physics.bin; the Node runtime reads them from runtime/private/oph.
function loadHulls(){
 if(hullCache)return hullCache
 const index=JSON.parse(read('private/oph/index.json'))
 hullCache=new Map()
 for(const [name,file] of Object.entries(index)){
  const buf=read('private/oph/'+file)
  const view=buf instanceof Uint8Array?new DataView(buf.buffer,buf.byteOffset,buf.byteLength):new DataView(new Uint8Array(buf).buffer)
  if(view.getUint8(0)!==0x4f||view.getUint8(1)!==0x50||view.getUint8(2)!==0x48||view.getUint8(3)!==0x31)
   throw Error('Invalid OPH hull '+file)
  const n=view.getUint32(4,true),verts=new Float32Array(n*3)
  for(let i=0;i<n*3;i++)verts[i]=view.getFloat32(8+i*4,true)
  hullCache.set(name,verts)
 }
 return hullCache
}

// --- world trace (shared motion module) -----------------------------------
const motions=new Map()
export function loadMotion(map){
 if(motions.has(map.collision))return motions.get(map.collision)
 const dir=new URL('./public/',import.meta.url)
 const wasm=readFileSync(new URL('motion.wasm',dir))
 const {exports:w}=new WebAssembly.Instance(new WebAssembly.Module(wasm))
 const tree=readFileSync(new URL('public/'+map.collision,import.meta.url))
 new Uint8Array(w.memory.buffer,w.buffer(),tree.length).set(tree)
 w.init(tree.length/4)
 motions.set(map.collision,w)
 return w
}

// The simulation has its own copy of the collision tree, shared by every world
// in the process. Movable props are brushes in it: weapons and bodies must meet
// them where they are now, while the props themselves collide as bodies and must
// not see any prop brush, least of all their own.
const covers=new WeakMap()
function propCover(map,w){
 if(covers.has(w))return covers.get(w)
 const start=new Float32Array(w.memory.buffer,w.buffer(),1000000),size=start[start[0]+6] // the root's miss link is the end
 const tree=start.subarray(0,size)
 const moving=movingCover(map,tree),changing=fixtures(map,tree)
 const flags=moving.refs.map(ref=>[ref+1,tree[ref+1]])
 const cover={
  hide(m){changing.update(m);for(const [f] of flags)tree[f]=1},
  show(m){changing.update(m);for(const [f,made] of flags)tree[f]=made;moving.update(m.debris)},
  depth:moving.depth
 }
 covers.set(w,cover)
 return cover
}

export function createPhysics(map,{motion:m=null,tuning:overrides}={}){
 const w=m??loadMotion(map)
 const T=tuningFor(map,overrides)
 const step=T.step, gravity=T.gravity
 const hulls=loadHulls()
 const tree=(all=>all.subarray(0,all[all[0]+6]))(new Float32Array(w.memory.buffer,w.buffer(),1000000))
 const cover=propCover(map,w)
 const bodies=new Map()      // debris key -> body
 const grenades=new Map()     // grenade -> body
 const drops=new Map()        // item -> {body, z, safe}
 const falls=new Map()        // actor id -> skeleton
 const heavy=[],movers=new Set(moverIds(map)),mass=new Map(map.movers?.map(m=>[m[0],m[2]])),hung=new Set(map.hung?.map(([id])=>id))
 map.props.forEach((p,id)=>{
  const [,x,y,z,,,,solid]=p
  if(solid!==6||!movers.has(id))return
  heavy.push([id,x,y,z,15])
 })
 const normal=()=>[w.hitNormal(0),w.hitNormal(1),w.hitNormal(2)]

 function newBody(pos,half,mass,opts={}){
  const b={
   pos:pos.slice(),vel:[0,0,0],ang:[0,0,0],angVel:[0,0,0],
   quat:q.fromEuler(...(opts.euler||[0,0,0])),
   euler:(opts.euler||[0,0,0]).slice(),
   half:half.slice(),mass,yaw:0,sleep:0,active:false,hull:opts.hull||null,
   r:opts.r||0,kind:opts.kind||'box',friction:opts.friction??T.friction
  }
  return b
 }
 function wake(b){if(!b.frozen){b.sleep=0;b.active=true}}
 function clampVelocity(b){
  const vx=b.vel[0],vy=b.vel[1],vz=b.vel[2]
  const h=Math.hypot(vx,vy),mh=T.maxHorizSpeed,mv=T.maxVertSpeed
  if(h>mh&&h>0){const s=mh/h;b.vel[0]=vx*s;b.vel[1]=vy*s}
  if(vz>mv)b.vel[2]=mv;else if(vz<-mv)b.vel[2]=-mv
  const av=Math.hypot(b.angVel[0],b.angVel[1],b.angVel[2])
  if(av>40){const s=40/av;b.angVel[0]*=s;b.angVel[1]*=s;b.angVel[2]*=s}
 }

 // Sweep the middle and the leading edge, and answer the earliest hit.
 function wallSweep(b,dx,dy,dz){
  const L=Math.hypot(dx,dy)||1
  const ux=dx/L,uy=dy/L
  const ext=Math.abs(ux)*b.half[0]+Math.abs(uy)*b.half[1]
  const zc=b.pos[2]
  let bestT=1,bestN=null,bx=0,by=0
  // Props feel walls with their whole outline: see wallContacts.
  for(const [ox,oy,oz] of b.drop?[[0,0,0],[ux*ext,uy*ext,0]]:[[0,0,0]]){
   const t=w.trace(b.pos[0]+ox,b.pos[1]+oy,zc+oz,dx,dy,dz,0)
   if(t<=0)continue
   if(t<bestT){bestT=t;bx=ox;by=oy;bestN=[w.hitNormal(0),w.hitNormal(1),w.hitNormal(2)]}
  }
  if(bestT>=1||!bestN)return null
  const n=bestN
  const app=n[0]*dx+n[1]*dy+n[2]*dz
  if(app>=0)return null
  return {t:Math.max(0,bestT-0.01),n}
 }

 function integrate(b,dt){
  clampVelocity(b)
  b.vel[2]+=gravity*dt
  const dx=b.vel[0]*dt,dy=b.vel[1]*dt,dz=b.vel[2]*dt
  const hit=wallSweep(b,dx,dy,dz)
  if(hit){
   const n=hit.n
   const back=Math.max(0,hit.t-0.01)
   b.pos[0]+=dx*back;b.pos[1]+=dy*back;b.pos[2]+=dz*back
   const vn=b.vel[0]*n[0]+b.vel[1]*n[1]+b.vel[2]*n[2]
   if(vn<0){
    const e=T.wallRestitution??T.restitution
    const j=-(1+e)*vn
    b.vel[0]+=n[0]*j;b.vel[1]+=n[1]*j;b.vel[2]+=n[2]*j
    // friction against the wall tangent
    const vt=[b.vel[0]-n[0]*(b.vel[0]*n[0]+b.vel[1]*n[1]+b.vel[2]*n[2]),b.vel[1]-n[1]*(b.vel[0]*n[0]+b.vel[1]*n[1]+b.vel[2]*n[2]),b.vel[2]-n[2]*(b.vel[0]*n[0]+b.vel[1]*n[1]+b.vel[2]*n[2])]
    const f=T.wallFriction??.5
    b.vel[0]-=vt[0]*f;b.vel[1]-=vt[1]*f;b.vel[2]-=vt[2]*f
   }
  }else{
   b.pos[0]+=dx;b.pos[1]+=dy;b.pos[2]+=dz
  }
  if(b.angVel[0]||b.angVel[1]||b.angVel[2]){
   b.quat=q.integ(b.quat,b.angVel,dt)
   b.euler=q.toEuler(b.quat)
  }
 }

 // Last word each tick: whatever pushed it, a middle never crosses a surface.
 function keepInside(b){
  if(b.seen){
   const d=v3.sub(b.pos,b.seen),len=v3.len(d)
   if(len>1e-6){
    const t=w.trace(...b.seen,...d,0)
    // no normal means it started inside something: let it out
    if(t<1&&v3.len(normal())>0){
     const n=normal(),into=v3.dot(b.vel,n)
     b.pos=v3.add(b.seen,v3.mul(d,Math.max(0,t-.5/len)))
     if(into<0)b.vel=v3.sub(b.vel,v3.mul(n,into))
    }
   }
  }
  b.seen=b.pos.slice()
 }

 // --- props ----------------------------------------------------------------
 // Shapes and inertia (radius of gyration squared, per axis) were measured from
 // how the reference reacts to pushes. `centre` is the offset from the model origin.
 function rim(axis,r,h,n=16){
  const out=[]
  for(let k=0;k<n;k++)for(const e of [-h,h]){
   const a=r*Math.cos(2*Math.PI*k/n),b=r*Math.sin(2*Math.PI*k/n)
   out.push(axis===2?[a,b,e]:axis===1?[a,e,b]:[e,a,b])
  }
  return out
 }
 function propShape(name,r,hull){
  if(name.includes('barrel'))return {centre:[0,0,22.5],points:rim(2,14.8,22.5),k2:T.barrelTurn,solid:{axis:2,r:14.8,h:22.5}}
  if(name.includes('tire'))return {centre:[0,0,0],points:rim(1,16.5,4.9),k2:[72,101,72],solid:{axis:1,r:16.5,h:4.9}}
  const points=[];for(let i=0;hull&&i<hull.length;i+=3)points.push([hull[i],hull[i+1],hull[i+2]])
  // A model that stands on its origin turns about its middle all the same.
  const middle=points.length?[0,1,2].map(j=>(Math.max(...points.map(v=>v[j]))+Math.min(...points.map(v=>v[j])))/2):[0,0,0],off=!name.includes('plasticbucket')&&Math.hypot(...middle)>.5
  if(off)for(const p of points)for(let j=0;j<3;j++)p[j]-=middle[j]
  if(!points.length)for(const x of [-r,r])for(const y of [-r,r])for(const z of [-r,r])points.push([x,y,z])
  const h=[0,1,2].map(j=>Math.max(...points.map(v=>Math.abs(v[j]))))
  const round=/metalcan|bottle|bucket/.test(name)?{axis:2,mid:[0,1,2].map(j=>(Math.max(...points.map(v=>v[j]))+Math.min(...points.map(v=>v[j])))/2),r:Math.max(...points.map(v=>v[0]))/2-Math.min(...points.map(v=>v[0]))/2,h:h[2]}:null
  return {solid:round,centre:name.includes('plasticbucket')?[-.4,0,4.1]:off?middle:[0,0,0],points,k2:[(h[1]**2+h[2]**2)/3,(h[0]**2+h[2]**2)/3,(h[0]**2+h[1]**2)/3]}
 }
 function prepareProps(match){
  for(const [id,x,y,z,r] of [...map.loose,...heavy]){
   const key=String(id),o=match.debris[key]
   const [name,,,,pitch,yaw,roll]=map.props[id]
   const solid=movers.has(id),shape=propShape(name,r,hulls.get(name))
   const euler=o&&o.length>=11?o.slice(8,11):[(pitch||0)*rad,(yaw||0)*rad,(roll||0)*rad]
   const b=newBody([0,0,0],[0,1,2].map(j=>Math.max(...shape.points.map(v=>Math.abs(v[j])))),
    mass.get(id)??(solid?(name.includes('tire')?T.propMass.tire:name.includes('axel')?T.propMass.axel:T.propMass.barrel):Math.max(T.propMass.min,r*T.propMass.perRadius)),
    {euler,r,kind:'box'})
   b.shape=shape;b.heavy=solid;b.hung=hung.has(id)
   const c=q.rot(b.quat,shape.centre),base=o?o:[x,y,z]
   b.pos=[base[0]+c[0],base[1]+c[1],base[2]+c[2]]
   const [,,,,p,t,l]=map.props[id],turn=q.fromEuler((p||0)*rad,(t||0)*rad,(l||0)*rad)
   b.home={pos:v3.add([x,y,z],q.rot(turn,shape.centre)),quat:turn}
   bodies.set(key,b)
  }
 }
 // Torque to angular velocity in world space.
 function twist(b,t){
  const i=q.inv(b.quat),l=q.rot(i,t);for(let j=0;j<3;j++)l[j]/=b.shape.k2[j]*b.mass
  return q.rot(b.quat,l)
 }
 function push(b,arm,imp){
  if(b.frozen)return
  const s=twist(b,v3.cross(arm,imp))
  for(let j=0;j<3;j++){b.vel[j]+=imp[j]/b.mass;b.angVel[j]+=s[j]}
 }
 const speedAt=(b,arm)=>v3.add(b.vel,v3.cross(b.angVel,arm))
 // A round thing lying down touches along its lowest line, wherever it has
 // rolled to. Fixed corners would make it stop on a flat.
 function corners(b){
  const o=b.shape.solid
  if(o?.r){
   const x=q.rot(b.quat,[0,1,2].map(j=>+(j===o.axis))),m=o.mid?q.rot(b.quat,o.mid):[0,0,0]
   if(Math.abs(x[2])<.9){
    const side=Math.hypot(x[0],x[1]),down=[x[0]*x[2]/side*o.r,x[1]*x[2]/side*o.r,-side*o.r]
    // Friction acts closer to the middle, so it keeps turning while it rolls.
    return [-o.h,-o.h/2,0,o.h/2,o.h].map(e=>Object.assign(v3.add(m,v3.add(down,v3.mul(x,e))),{rub:v3.add(m,v3.add(down,v3.mul(x,e*T.rollPivot)))})).concat([-o.h,o.h].map(e=>v3.add(m,v3.sub(v3.mul(x,e),down))))
   }
  }
  return b.shape.points.map(p=>q.rot(b.quat,p))
 }
 // Is there anything but floor within reach? Saves the rays below for the props that need them.
 function nearWall(b,reach){
  const lo=b.pos.map(v=>v-reach),hi=b.pos.map(v=>v+reach),bottom=b.pos[2]-b.half[2]
  for(let k=tree[0];k<tree.length;){
   if(hi[0]<tree[k]||hi[1]<tree[k+1]||hi[2]<tree[k+2]||lo[0]>tree[k+3]||lo[1]>tree[k+4]||lo[2]>tree[k+5]){k=tree[k+6];continue}
   const ref=tree[k+7],top=tree[k+5];k+=8
   if(!ref||ref>0&&(tree[ref+1]>0||top<bottom+1))continue
   if(ref>0)return true
   const [ax,ay,az,bx,by,bz,cx,cy,cz]=tree.subarray(-ref,9-ref)
   const n=v3.cross([bx-ax,by-ay,bz-az],[cx-ax,cy-ay,cz-az])
   if(Math.abs(n[2])<=T.groundNormal*v3.len(n))return true
  }
  return false
 }
 // Rays from the middle out to the whole outline: along the axis of a round thing, and from there
 // to its rim. What they meet on the way is a wall, a corner or a ledge the prop is inside of, or
 // about to be. One contact for each surface and height is enough.
 const circle=Array.from({length:16},(_,k)=>[Math.cos(k*Math.PI/8),Math.sin(k*Math.PI/8)])
 function wallContacts(b,dt,found){
  const o=b.shape.solid,speed=v3.len(b.vel)+v3.len(b.angVel)*v3.len(b.half),slack=Math.max(.1,speed*dt)
  if(!nearWall(b,v3.len(b.half)+slack))return
  const kept=new Map()
  const feel=(from,arm,level)=>{
   const way=v3.sub(arm,from),len=v3.len(way);if(len<.01)return true
   const reach=1+slack/len
   const t=w.trace(b.pos[0]+from[0],b.pos[1]+from[1],b.pos[2]+from[2],way[0]*reach,way[1]*reach,way[2]*reach,0)
   if(t>=1||t<=0)return t>0
   const n=normal();if(n[2]>T.groundNormal)return true
   const depth=v3.dot(way,n)*(t*reach-1),key=level+'/'+n.map(v=>Math.round(v*20)),old=kept.get(key)
   if(!old||depth>old.depth)kept.set(key,{a:arm,n,depth})
   return t*reach>1
  }
  if(o?.r){
   const mid=o.mid?q.rot(b.quat,o.mid):[0,0,0],[x,u,v]=[0,1,2].map(j=>q.rot(b.quat,[0,1,2].map(i=>+(i===(o.axis+j)%3))))
   for(const e of [0,-1,-.5,.5,1]){
    const at=v3.add(mid,v3.mul(x,e*o.h))
    // The end itself is behind a wall: nothing beyond it is worth asking.
    if(!feel([0,0,0],at,e))continue
    for(const [c,s] of circle)feel(at,v3.add(at,v3.add(v3.mul(u,c*o.r),v3.mul(v,s*o.r))),e)
   }
  }else b.shape.points.forEach((p,k)=>feel([0,0,0],q.rot(b.quat,p),k))
  found.push(...kept.values())
 }
 // Contacts at the rotated corners, so an edge can catch, tip and roll. Each
 // corner is tested against the floor straight below it, from the prop's middle.
 function rigidContact(b,dt){
  const arms=corners(b)
  b.half=[0,1,2].map(j=>Math.max(...arms.map(a=>Math.abs(a[j]))))
  // Something found deep inside a step did not land there: ease it out, no bounce.
  const hits=[],[x,y,z]=b.pos,low=-b.half[2]*.3;let deep=0,out=null
  // The floor under the middle stands in for corners that are inside a wall.
  const deepest=b.half[2]+14,m=w.trace(x,y,z,0,0,-deepest,0)
  const mid=m>0&&m<1&&w.hitNormal(2)>T.groundNormal?{n:normal(),z:z-deepest*m}:null
  for(const a of arms){
   if(a[2]>low)continue
   const v=speedAt(b,a),reach=-a[2]+Math.max(.1,-v[2]*dt)
   const t=w.trace(x+a[0],y+a[1],z,0,0,-reach,0)
   if(t>=1)continue
   let n,depth
   if(t>0){
    n=normal();if(n[2]<=T.groundNormal)continue
    depth=(-a[2]-reach*t)*n[2]
   }else{
    if(!mid)continue
    n=mid.n;depth=(mid.z-z-a[2])*n[2]-n[0]*a[0]-n[1]*a[1]
   }
   const vn=v3.dot(v,n)
   if(depth<-.1&&depth-vn*dt<0)continue
   if(depth>deep){deep=depth;out=n}
   const rn=v3.cross(a,n),ki=1/b.mass+v3.dot(v3.cross(twist(b,rn),a),n)
   hits.push({a,rub:a.rub??a,n,ki,slip:vn<-T.propBounceSpeed?v3.sub(v,v3.mul(n,vn)):null,jn:0,jt:[0,0,0],bounce:vn<-T.propBounceSpeed&&depth<T.pushOut-vn*dt?-vn*(b.drop?T.dropRestitution:T.propBounce):Math.min(0,depth/dt)})
  }
  const floor=hits.length>0,walls=[]
  if(!b.drop)wallContacts(b,dt,walls)
  for(const {a,n,depth} of walls){
   const v=speedAt(b,a),vn=v3.dot(v,n)
   if(depth<-.1&&depth-vn*dt<0)continue
   const rn=v3.cross(a,n),ki=1/b.mass+v3.dot(v3.cross(twist(b,rn),a),n)
   hits.push({a,rub:a,n,ki,slip:null,jn:0,jt:[0,0,0],bounce:vn<-T.propBounceSpeed?-vn*T.wallRestitution:Math.min(0,depth/dt)})
  }
  if(!hits.length)return false
  const mu=b.grip??(b.heavy?(b.mass===T.propMass.tire?T.tyreGrip:T.propGrip):T.smallGrip)
  for(let pass=0;pass<8;pass++)for(const h of hits){
   const n=h.n
   let v=speedAt(b,h.a),vn=v3.dot(v,n),j=(h.bounce-vn)/h.ki
   const old=h.jn;h.jn=Math.max(0,old+j);push(b,h.a,v3.mul(n,h.jn-old))
   v=speedAt(b,h.rub);const vt=v3.sub(v,v3.mul(n,v3.dot(v,n))),len=v3.len(vt);if(len<1e-6)continue
   // in a bounce, friction answers the slide that came in, not the one going out
   if(h.slip&&v3.dot(vt,h.slip)<=0)continue
   const dir=v3.mul(vt,1/len),kt=1/b.mass+v3.dot(v3.cross(twist(b,v3.cross(h.rub,dir)),h.rub),dir)
   let jt=v3.sub(h.jt,v3.mul(vt,1/kt));const m=v3.len(jt),lim=mu*h.jn;if(m>lim)jt=v3.mul(jt,lim/(m||1))
   push(b,h.rub,v3.sub(jt,h.jt));h.jt=jt
  }
  if(deep>.05)b.pos=v3.add(b.pos,v3.mul(out,Math.min(T.pushOut,(deep-.05)*.5)))
  // Out of every wall in turn, as far as the ones before have not done it already.
  const moved=[0,0,0]
  for(const {n,depth} of walls.sort((a,b)=>b.depth-a.depth)){
   const left=depth-.05-v3.dot(moved,n);if(left<=0)continue
   const by=v3.mul(n,Math.min(T.pushOut,left*.5));for(let j=0;j<3;j++){moved[j]+=by[j];b.pos[j]+=by[j]}
  }
  if(!floor)return false
  b.angVel=v3.mul(b.angVel,(b.heavy?T.propRollLoss:b.drop?T.dropRollLoss:T.smallRollLoss)**(dt/step))
  return true
 }

 function strike(id,point,dir,strength){
  const b=bodies.get(String(id));if(!b)return
  push(b,v3.sub(point,b.pos),v3.mul(dir,strength*T.impulseScale))
  wake(b)
 }

 function blast(origin,sim){
  const m=sim??w
  // match.mjs already pushes the small loose props itself
  for(const [id] of heavy){
   const b=bodies.get(String(id));if(!b)continue
   const d=v3.sub(b.pos,origin),dist=v3.len(d)
   if(dist<1||dist>=330)continue
   // line of sight: a wall between the explosion and the prop blocks it
   const t=m.trace(origin[0],origin[1],origin[2],d[0],d[1],d[2],0)
   if(t*dist<dist-32)continue
   const n=v3.norm(d)
   strike(id,b.pos,[n[0],n[1],n[2]+T.blastLift],5500*(1-dist/330)*T.blastScale)
  }
 }

 // --- dropped weapons ------------------------------------------------------
 // The gun leaves upright and pointing ahead, the way it was held.
 const blocked=(p,to)=>w.trace(...p,to[0]-p[0],to[1]-p[1],to[2]-p[2],0)<1
 function drop(item,a){
  const [z,y,x]=gunBounds(map,item.code,item.quiet)
  const {p,v,spin}=toss(a,item.toss,blocked)
  const b=newBody(p,[x,y,z],y>10?T.dropMass.long:T.dropMass.short,{euler:[-Math.PI/2,a.yaw+Math.PI/2,0],kind:'box',r:Math.max(x,y,z),friction:T.dropFriction??T.friction})
  b.restitution=T.dropRestitution??.2
  b.drop=true;b.vel=v
  const box=[];for(const i of [-x,x])for(const j of [-y,y])for(const k of [-z,z])box.push([i,j,k])
  b.shape={centre:[0,0,0],points:box,k2:[(y*y+z*z)/3,(x*x+z*z)/3,(x*x+y*y)/3]};b.grip=T.dropFriction
  b.angVel=q.rot(b.quat,spin)
  drops.set(item,{body:b,z,safe:item.p})
  item.p=[p[0],p[1],p[2]-z];item.angles=b.euler.slice()
 }

 // --- ragdoll --------------------------------------------------------------
 function poseSnapshot(rag,lengths){
  for(let pass=0;pass<6;pass++){
   let error=0
   for(let k=0;k<offsets.length;k++){
    const [a,b]=offsets[k]
    const x=rag[b]-rag[a],y=rag[b+1]-rag[a+1],z=rag[b+2]-rag[a+2]
    const length=Math.sqrt(x*x+y*y+z*z),delta=length-lengths[k]
    if(Math.abs(delta)<.12||length<.001)continue
    error=Math.max(error,Math.abs(delta))
    const s=delta/(2*length)
    rag[a]+=x*s;rag[a+1]+=y*s;rag[a+2]+=z*s
    rag[b]-=x*s;rag[b+1]-=y*s;rag[b+2]-=z*s
   }
   if(error<.2)break
  }
  for(let j=0;j<rag.length;j++)rag[j]=Math.round(rag[j]*8)/8
 }

 // The fallen keep the speed they ran with. The killing blow drives the part it
 // struck, and then the whole body once more.
 function fall(a,points,dir,sim,hit={}){
  if(falls.has(a.id))return
  const nodes=[],pairs=[]
  const pose=ids.map(k=>points[k].toArray())
  const force=hit.force??0,push=(hit.dir??[dir[0],dir[1],0]).map(x=>x*force)
  const struck=parts.find(p=>p.bones[0]===hit.bone)??parts.find(p=>p.bones.includes(hit.bone))??parts.find(p=>p.region===hit.region)??parts[0]
  for(const k of ids){
   let radius=k===0||k===12||k===14?4.7:k===4||k===8?1.6:2.7
   for(const j of ids)if(j!==k)radius=Math.min(radius,points[k].distanceTo(points[j])*.46)
   const b=newBody(pose[ids.indexOf(k)],[radius,radius,radius],weight[k],{kind:'sphere',r:thick[k]})
   b.id=k;b.core=radius;b.limb=true
   const own=struck.bones.includes(k)?1/struck.mass:0
   b.vel=[0,1,2].map(j=>a.p[3+j]+push[j]*(own+1/heft))
   nodes[k]=b
  }
  const lengths=links.map(([x,y])=>points[x].distanceTo(points[y]))
  links.forEach(([x,y],j)=>pairs.push([nodes[x],nodes[y],lengths[j]]))
  // Lift the body so no foot starts inside uneven ground.
  let lift=0
  for(const k of [3,4,7,8]){
   const b=nodes[k],t=w.trace(b.pos[0],b.pos[1],a.p[2]+18,0,0,-36,0)
   if(t>0&&t<1&&w.hitNormal(2)>.5)lift=Math.max(lift,a.p[2]+18-36*t+b.r-b.pos[2])
  }
  for(const k of ids)nodes[k].pos[2]+=Math.min(5,lift)
  a.rag=pose.flat()
  falls.set(a.id,{a,nodes,links:pairs,lengths,age:0})
 }

 // Joints are spheres held together by fixed-length links. Links, overlaps and
 // world contacts are solved together, so none of them can undo another.
 function sampleFalls(solids){
  for(const [id,fall] of falls){
   const list=fall.list??=ids.map(k=>fall.nodes[k])
   if(!fall.near){
    const linked=new Set(fall.links.map(([a,b])=>list.indexOf(a)+','+list.indexOf(b)))
    fall.near=[]
    for(let i=0;i<list.length;i++)for(let k=i+1;k<list.length;k++)if(!linked.has(i+','+k)&&!linked.has(k+','+i)){
     const a=list[i],b=list[k],[near,far]=range.get(Math.min(a.id,b.id)*32+Math.max(a.id,b.id))
     fall.near.push([a,b,Math.max(near,a.core+b.core),far,v3.len(v3.sub(a.pos,b.pos))])
    }
   }
   for(const b of list){
    b.old=b.pos.slice();b.vel[2]+=T.ragdollGravity*step
    b.pos=v3.add(b.pos,v3.mul(b.vel,step))
    const met=ball(b,solids,T.ragdollBounce)
    if(met.length)b.pos=v3.add(b.old,v3.mul(b.vel,step))
    b.planes=met;probe(b)
   }
   const others=[];if(T.ragdollCrowd)for(const o of falls.values())if(o!==fall)for(const k of ids){const b=o.nodes[k];if(v3.len(v3.sub(b.pos,list[0].pos))<90)others.push(b)}
   // only the joints close enough to meet this tick
   const meet=[];for(const a of list)for(const b of others)if(v3.len(v3.sub(a.pos,b.pos))<a.core+b.core+6)meet.push([a,b])
   const ease=Math.min(1,(fall.age+1)/T.ragdollEase)
   for(let pass=0;pass<T.ragdollPasses;pass++){
    for(const [a,b,rest] of fall.links)separate(a,b,rest,true)
    for(const [a,b,near,far,from] of fall.near){
     // a pose the hinges do not allow is eased into one they do
     separate(a,b,from+(near-from)*ease,false,T.ragdollStiff)
     separate(a,b,from+(far-from)*ease,true,T.ragdollStiff,true)
    }
    for(const [a,b] of meet)separate(a,b,a.core+b.core,false)
    for(const b of list)for(const [n,d,share=1] of b.planes){
     const depth=(d+b.r-v3.dot(n,b.pos))*share;if(depth<=0)continue
     b.pos=v3.add(b.pos,v3.mul(n,depth))
     // grip: take back sideways travel in proportion to how hard it presses
     const move=v3.sub(b.pos,b.old),side=v3.sub(move,v3.mul(n,v3.dot(move,n))),len=v3.len(side)
     if(len>1e-6)b.pos=v3.sub(b.pos,v3.mul(side,Math.min(1,T.ragdollGrip*(b.id>14?T.ragdollArmGrip:1)*depth/len)))
    }
   }
   for(const b of list){
    // last word: a joint never ends a tick on the far side of a surface
    const d=v3.sub(b.pos,b.old),t=w.trace(...b.old,...d,0)
    if(t<1){const k=Math.max(0,t-.02);b.pos=v3.add(b.old,v3.mul(d,k))}
    b.vel=v3.mul(v3.sub(b.pos,b.old),T.ragdollDamp/step)
   }
   stiffen(list)
   let j=0
   for(const k of ids)for(let axis=0;axis<3;axis++){
    const x=fall.nodes[k].pos[axis]
    if(!Number.isFinite(x))throw Error('Non-finite physics joint')
    fall.a.rag[j++]=x
   }
   poseSnapshot(fall.a.rag,fall.lengths)
   if(++fall.age>=T.ragdollLifetime)falls.delete(id)
  }
 }
 // Hinges are slow to turn: a body topples more than it crumples. Take part of
 // the movement away that is not the whole body moving and turning as one.
 function stiffen(list){
  const at=[0,0,0],go=[0,0,0],turn=[0,0,0];let xx=0,yy=0,zz=0,xy=0,xz=0,yz=0
  for(const b of list)for(let j=0;j<3;j++){at[j]+=b.pos[j]*b.mass/heft;go[j]+=b.vel[j]*b.mass/heft}
  for(const b of list){
   const [x,y,z]=v3.sub(b.pos,at),[u,v,s]=v3.sub(b.vel,go),m=b.mass
   xx+=m*(y*y+z*z);yy+=m*(x*x+z*z);zz+=m*(x*x+y*y);xy-=m*x*y;xz-=m*x*z;yz-=m*y*z
   turn[0]+=m*(y*s-z*v);turn[1]+=m*(z*u-x*s);turn[2]+=m*(x*v-y*u)
  }
  const a=yy*zz-yz*yz,b=xz*yz-xy*zz,c=xy*yz-xz*yy,det=xx*a+xy*b+xz*c
  if(!(det>1e-6))return
  const [p,r,k]=turn,spin=[(a*p+b*r+c*k)/det,(b*p+(xx*zz-xz*xz)*r+(xy*xz-xx*yz)*k)/det,(c*p+(xy*xz-xx*yz)*r+(xx*yy-xy*xy)*k)/det]
  for(const b of list){
   const whole=v3.add(go,v3.cross(spin,v3.sub(b.pos,at)))
   for(let j=0;j<3;j++)b.vel[j]=whole[j]+(b.vel[j]-whole[j])*T.ragdollLoose
  }
 }
 function separate(a,b,rest,both,soft=1,apart=false){
  const p=a.pos,o=b.pos,x=o[0]-p[0],y=o[1]-p[1],z=o[2]-p[2],dd=x*x+y*y+z*z
  if(dd<1e-12||(apart?dd<=rest*rest:!both&&dd>=rest*rest))return
  const len=Math.sqrt(dd),ia=1/a.mass,ib=1/b.mass,k=soft*(len-rest)/len/(ia+ib)
  p[0]+=x*k*ia;p[1]+=y*k*ia;p[2]+=z*k*ia
  o[0]-=x*k*ib;o[1]-=y*k*ib;o[2]-=z*k*ib
 }
 // Surfaces a joint could touch this tick: along its path, below it and beside it.
 function probe(b){
  const move=v3.sub(b.pos,b.old),len=v3.len(move)||1,reach=b.r+len+3
  for(const d of [v3.mul(move,1/len),[0,0,-1],[1,0,0],[-1,0,0],[0,1,0],[0,-1,0]]){
   const t=w.trace(...b.old,d[0]*reach,d[1]*reach,d[2]*reach,0)
   if(t<=0||t>=1)continue
   const n=normal(),at=v3.add(b.old,v3.mul(d,reach*t))
   b.planes.push([n,v3.dot(n,at)])
  }
 }

 function grenadeBody(g){
  const b=newBody(g.p,[2,2,2],.4,{kind:'sphere',r:2})
  b.vel=g.v.slice()
  b.angVel=[0,0,0] // spin comes from the bounces
  return b
 }

 // --- moving things meeting each other --------------------------------------
 // Barrels and tyres are cylinders, junk and weapons are boxes, grenades and
 // the joints of a body are balls. Every one of them pushes every other.
 function solidOf(b){
  if(b.shape.solid)return b.shape.solid
  const lo=[0,1,2].map(j=>Math.min(...b.shape.points.map(p=>p[j]))),hi=[0,1,2].map(j=>Math.max(...b.shape.points.map(p=>p[j])))
  return b.shape.solid={mid:v3.mul(v3.add(lo,hi),.5),half:v3.mul(v3.sub(hi,lo),.5)}
 }
 // Where a solid is right now: middle, axes, and how far it can reach.
 function place(b){
  const o=solidOf(b)
  b.axes=[q.rot(b.quat,[1,0,0]),q.rot(b.quat,[0,1,0]),q.rot(b.quat,[0,0,1])]
  b.mid=o.mid?v3.add(b.pos,q.rot(b.quat,o.mid)):b.pos
  b.reach=o.half?v3.len(o.half):Math.hypot(o.r,o.h)
 }
 function extent(b,n){
  const o=b.shape.solid
  if(o.half)return Math.abs(v3.dot(n,b.axes[0]))*o.half[0]+Math.abs(v3.dot(n,b.axes[1]))*o.half[1]+Math.abs(v3.dot(n,b.axes[2]))*o.half[2]
  const c=v3.dot(n,b.axes[o.axis]);return Math.abs(c)*o.h+o.r*Math.sqrt(Math.max(0,1-c*c))
 }
 // Distance from a point to a solid's surface (negative inside) and the way out.
 function surface(b,p){
  const o=b.shape.solid,d=v3.sub(p,b.mid),l=b.axes.map(a=>v3.dot(d,a)),n=[0,0,0];let gap
  if(o.half){
   const e=l.map((x,j)=>Math.abs(x)-o.half[j])
   if(e.every(x=>x<=0)){const j=e.indexOf(Math.max(...e));n[j]=Math.sign(l[j])||1;gap=e[j]}
   else{for(let j=0;j<3;j++)n[j]=Math.max(0,e[j])*Math.sign(l[j]);gap=v3.len(n);for(let j=0;j<3;j++)n[j]/=gap}
  }else{
   const i=o.axis,u=(i+1)%3,v=(i+2)%3,side=Math.hypot(l[u],l[v]),er=side-o.r,eh=Math.abs(l[i])-o.h
   const k=side>1e-6?1/side:0,a=er<=0&&eh<=0?+(er>eh):Math.max(0,er),c=er<=0&&eh<=0?+(er<=eh):Math.max(0,eh)
   gap=er<=0&&eh<=0?Math.max(er,eh):Math.hypot(a,c)
   const m=Math.hypot(a,c)||1;n[u]=l[u]*k*a/m;n[v]=l[v]*k*a/m;n[i]=(Math.sign(l[i])||1)*c/m
  }
  return {gap,n:v3.add(v3.add(v3.mul(b.axes[0],n[0]),v3.mul(b.axes[1],n[1])),v3.mul(b.axes[2],n[2]))}
 }
 // The direction in which two solids overlap least, and where they touch.
 function overlap(a,b){
  const d=v3.sub(b.mid,a.mid),reach=a.reach+b.reach
  if(v3.dot(d,d)>reach*reach)return null
  const tries=[]
  for(const [s,other] of [[a,1],[b,-1]]){
   const o=s.shape.solid
   if(o.half)tries.push(...s.axes)
   else{const x=s.axes[o.axis];tries.push(x,v3.sub(d,v3.mul(x,v3.dot(d,x))))}
  }
  const edges=s=>s.shape.solid.half?s.axes:[s.axes[s.shape.solid.axis]]
  for(const x of edges(a))for(const y of edges(b))tries.push(v3.cross(x,y))
  let depth=1e9,n=null
  for(let t of tries){
   const len=v3.len(t);if(len<.05)continue
   t=v3.mul(t,(v3.dot(t,d)<0?-1:1)/len)
   const o=extent(a,t)+extent(b,t)-v3.dot(t,d)
   if(o<=0)return null
   if(o<depth-.01){depth=o;n=t}
  }
  if(!n)return null
  const spots=[]
  const face=(s,other,dir)=>{
   const pts=s.shape.points.map(p=>v3.add(s.pos,q.rot(s.quat,p))),far=Math.max(...pts.map(p=>v3.dot(p,dir))),out=pts.filter(p=>v3.dot(p,dir)>far-.6)
   for(const p of out)if(surface(other,p).gap<.6)spots.push(p)
   return v3.mul(out.reduce((x,y)=>v3.add(x,y),[0,0,0]),1/out.length)
  }
  const pa=face(a,b,n),pb=face(b,a,v3.mul(n,-1))
  if(!spots.length)spots.push(v3.mul(v3.add(pa,pb),.5))
  return {n,depth,spots}
 }
 const still=b=>b.drop?!!b.rest:!b.active
 function rouse(b){if(b.drop){if(b.rest){b.rest=false;b.calm=b.held=0}}else wake(b)}
 // `list` holds props and weapons. Resting ones act as walls until something
 // hits them hard enough to matter.
 function mingle(list,dt){
  for(const b of list)if(!b.axes||!still(b))place(b)
  const hits=[]
  for(let i=0;i<list.length;i++)for(let k=i+1;k<list.length;k++){
   let a=list[i],b=list[k];if(still(a)&&still(b))continue
   const o=overlap(a,b);if(!o)continue
   for(const [x,y,s] of [[a,b,1],[b,a,-1]])if(still(x)){
    let speed=0;for(const p of o.spots)speed=Math.max(speed,-s*v3.dot(speedAt(y,v3.sub(p,y.pos)),o.n))
    if(speed>T.wakeSpeed||o.depth>3)rouse(x)
   }
   const fa=still(a)?0:1,fb=still(b)?0:1,share=Math.min(T.pushOut,Math.max(0,o.depth-.1)*.4)
   const wa=fa/a.mass,wb=fb/b.mass,sum=wa+wb;if(!sum)continue
   if(fa)a.pos=v3.sub(a.pos,v3.mul(o.n,share*wa/sum));if(fb)b.pos=v3.add(b.pos,v3.mul(o.n,share*wb/sum))
   if(fa)a.touched=true;if(fb)b.touched=true
   for(const p of o.spots){
    const h={a,b,fa,fb,n:o.n,ra:v3.sub(p,a.pos),rb:v3.sub(p,b.pos),jn:0,jt:[0,0,0]}
    const vn=v3.dot(v3.sub(speedAt(b,h.rb),speedAt(a,h.ra)),h.n)
    h.bounce=vn<-T.propBounceSpeed?-vn*(a.drop||b.drop?T.dropRestitution:T.propRestitution):0
    h.kn=give(h,h.n);hits.push(h)
   }
  }
  for(let pass=0;pass<8;pass++)for(const h of hits){
   const gap=()=>v3.sub(h.fb?speedAt(h.b,h.rb):[0,0,0],h.fa?speedAt(h.a,h.ra):[0,0,0])
   const send=j=>{if(h.fa)push(h.a,h.ra,v3.mul(j,-1));if(h.fb)push(h.b,h.rb,j)}
   let v=gap();const old=h.jn;h.jn=Math.max(0,old+(h.bounce-v3.dot(v,h.n))/h.kn);send(v3.mul(h.n,h.jn-old))
   v=gap();const t=v3.sub(v,v3.mul(h.n,v3.dot(v,h.n))),len=v3.len(t);if(len<1e-6)continue
   let jt=v3.sub(h.jt,v3.mul(t,1/give(h,v3.mul(t,1/len))));const m=v3.len(jt),lim=T.pairGrip*h.jn;if(m>lim)jt=v3.mul(jt,lim/(m||1))
   send(v3.sub(jt,h.jt));h.jt=jt
  }
 }
 // How readily a contact moves along n, per unit of impulse.
 function give(h,n){
  let k=0
  for(const [b,r,f] of [[h.a,h.ra,h.fa],[h.b,h.rb,h.fb]])if(f)k+=1/b.mass+v3.dot(v3.cross(twist(b,v3.cross(r,n)),r),n)
  return k
 }
 // A ball (grenade or joint) against props and weapons. Answers the surfaces it
 // may not enter and trades momentum through them.
 function ball(b,list,bounce){
  const planes=[]
  for(const o of list){
   const d=v3.sub(b.pos,o.mid);if(v3.dot(d,d)>(o.reach+b.r)**2)continue
   const {gap,n}=surface(o,b.pos);if(gap>=b.r)continue
   const at=v3.sub(b.pos,v3.mul(n,gap)),arm=v3.sub(at,o.pos)
   // something loose gives way to a body as far as their weights allow
   const share=b.limb&&!still(o)?o.mass/(o.mass+heft):1
   planes.push([n,v3.dot(n,at),share])
   if(share<1)o.pos=v3.sub(o.pos,v3.mul(n,Math.min(T.pushOut,b.r-gap)*(1-share)*.5))
   const rel=v3.sub(b.vel,speedAt(o,arm)),vn=v3.dot(rel,n);if(vn>=0)continue
   if(still(o)&&-vn<=T.wakeSpeed)continue
   rouse(o)
   const k=1/b.mass+1/o.mass+v3.dot(v3.cross(twist(o,v3.cross(arm,n)),arm),n)
   const j=-(1+bounce)*vn/k,side=v3.sub(rel,v3.mul(n,vn)),len=v3.len(side)
   const grip=len>1e-6?v3.mul(side,-Math.min(T.pairGrip*j,len/k)/len):[0,0,0],all=v3.add(v3.mul(n,j),grip)
   b.vel=v3.add(b.vel,v3.mul(all,1/b.mass));push(o,arm,v3.mul(all,-1))
  }
  return planes
 }

 // --- modes ----------------------------------------------------------------
 // What a mode may do with the movable props: docs/sdk.md, "Props".
 const held=new Map(),ties=new Set()
 const free=b=>b&&!still(b)
 const spot=e=>e.b?v3.add(e.b.pos,q.rot(e.b.quat,e.arm)):e.at
 function stop(b){b.vel=[0,0,0];b.angVel=[0,0,0];b.sleep=1;b.active=false;b.calm=b.held=0;b.mark=null}
 // Players see and touch a prop where its record says. One at rest has none yet.
 function show(m,id,b){
  const o=m.debris[id]??=[0,0,0,0,0,0,0,b.r]
  const c=q.rot(b.quat,b.shape.centre)
  o[0]=b.pos[0]-c[0];o[1]=b.pos[1]-c[1];o[2]=b.pos[2]-c[2]
  o[3]=b.vel[0];o[4]=b.vel[1];o[5]=b.vel[2];b.out=b.vel.slice()
  o[6]=b.yaw;o[7]=b.r
  const e=b.euler||[0,0,0]
  o[8]=e[0];o[9]=e[1];o[10]=e[2]
 }
 function handle(m,action,id,o={}){
  if(!bodies.size)prepareProps(m)
  if(action==='list')return [...bodies].map(([key,b])=>({id:+key,name:map.props[key][0],at:b.pos.slice(),velocity:b.vel.slice(),mass:b.mass,frozen:!!b.frozen,hidden:!!b.away}))
  const b=bodies.get(String(id));if(!b)return false
  // Out of the way: still, unseen and out of reach until shown again or the round ends.
  if(action==='hide'){
   if(map.movers&&!b.away)unsettle(b)
   if(!b.away)b.away=[b.pos.slice(),b.frozen]
   held.delete(b);b.pos=[b.pos[0],b.pos[1],-9000];b.frozen=true;stop(b);place(b);show(m,id,b)
   return true
  }
  if(b.away&&action!=='show')return false
  if(action==='show'){
   if(!b.away)return false
   const [at,frozen]=b.away
   b.away=null;b.frozen=frozen;b.pos=(o.at??at).slice();b.seen=null
   o={velocity:o.velocity,spin:o.spin};action='move'
  }
  if(action==='move'&&b.frozen){
   if(o.at){b.pos=o.at.slice();b.seen=null}
   stop(b);place(b);show(m,id,b)
  }else if(action==='move'){
   if(o.at){b.pos=o.at.slice();b.seen=null}
   if(o.velocity)b.vel=o.velocity.slice()
   if(o.spin)b.angVel=o.spin.slice()
   wake(b);b.active=true;place(b)
  }else if(action==='hold'){
   if(o.at){held.set(b,{at:o.at.slice(),speed:o.speed??1200});wake(b)}else held.delete(b)
  }else if(action==='freeze'){
   b.frozen=o.on!==false
   if(b.frozen)stop(b);else wake(b)
  }else if(action==='tie'){
   const end=e=>{
    if(e.at)return {at:e.at.slice()}
    const to=bodies.get(String(e.prop));if(!to)return null
    return {b:to,arm:e.on?q.rot(q.inv(to.quat),v3.sub(e.on,to.pos)):[0,0,0]}
   }
   const a=end({prop:id,on:o.on}),to=end(o.to);if(!to)return false
   const tie={a,b:to,rigid:!!o.rigid,length:o.length??v3.len(v3.sub(spot(a),spot(to)))}
   ties.add(tie);for(const e of [a,to])if(e.b)wake(e.b)
   return ()=>{if(ties.delete(tie))for(const e of [a,to])if(e.b)wake(e.b)}
  }
  return true
 }
 // A held prop flies to its place, but still bumps into things on the way.
 function carry(){
  for(const [b,{at,speed}] of held){
   const way=v3.sub(at,b.pos),far=v3.len(way)
   if(far>.5)wake(b)
   if(!free(b))continue
   b.vel=v3.mul(way,Math.min(12,speed/(far||1)));b.angVel=v3.mul(b.angVel,.85);b.held=0
  }
 }
 // Ropes only pull. Rods also push.
 function strain(dt){
  for(const t of ties){
   const [p,s]=[spot(t.a),spot(t.b)],d=v3.sub(s,p),len=v3.len(d),over=len-t.length
   if(len<1e-6||over<0&&!t.rigid)continue
   t.n=v3.mul(d,1/len);t.over=over
   // a moving end wakes the one it pulls on
   if(free(t.a.b)!==free(t.b.b)&&Math.abs(over)>1)for(const e of [t.a,t.b])if(e.b)wake(e.b)
   t.h={a:t.a.b,b:t.b.b,ra:t.a.b?v3.sub(p,t.a.b.pos):[0,0,0],rb:t.b.b?v3.sub(s,t.b.b.pos):[0,0,0],fa:free(t.a.b)?1:0,fb:free(t.b.b)?1:0}
   t.k=give(t.h,t.n);t.j=0
  }
  for(let pass=0;pass<8;pass++)for(const t of ties){
   if(!t.h||!t.k)continue
   const {a,b,ra,rb,fa,fb}=t.h,apart=v3.dot(v3.sub(fb?speedAt(b,rb):[0,0,0],fa?speedAt(a,ra):[0,0,0]),t.n)
   // Taut ropes give back what stretched, a fifth per step.
   const old=t.j;t.j+=(-apart-t.over*.2/dt)/t.k;if(!t.rigid)t.j=Math.min(0,t.j)
   const pull=v3.mul(t.n,t.j-old)
   if(fb)push(b,rb,pull)
   if(fa)push(a,ra,v3.mul(pull,-1))
  }
  for(const t of ties)t.h=null
 }

 // What stood on something that has moved away falls after it. Pictures hang from their nails.
 function unsettle(b,from=b.pos){
  for(const o of bodies.values()){
   if(o===b||o.frozen||o.hung&&!o.loosed||!still(o)||!o.mid)continue
   const d=v3.sub(o.pos,from)
   if(d[2]<=0||d[2]>b.reach+o.reach||Math.hypot(d[0],d[1])>b.reach+o.reach)continue
   if(o.pos[2]-o.half[2]>from[2]-b.half[2]+1&&Math.abs(d[0])<b.half[0]+o.half[0]+2&&Math.abs(d[1])<b.half[1]+o.half[1]+2)wake(o)
  }
 }
 // People do not give way to furniture. Whatever would tip, swing or drop into somebody stays as it
 // was before, and loses the speed that took it there. Without this one could walk into a prop.
 function makeWay(m){
  const crowd=[...m.players,...m.hostages||[]].filter(a=>a.hp>0&&!a.rescued)
  for(const [key,b] of bodies)if(b.heavy){
   if(!b.axes)place(b)
   const last=b.kept,put=o=>{b.pos=o.pos.slice();b.quat=o.quat.slice();b.euler=o.euler?.slice();place(b);show(m,key,b);cover.show(m)}
   for(const {p} of crowd){
    const dx=b.mid[0]-p[0],dy=b.mid[1]-p[1]
    if(Math.abs(dx)>b.reach+30||Math.hypot(dx,dy)>b.reach+30||b.mid[2]>p[2]+p[7]+b.reach+4||b.mid[2]<p[2]-b.reach-4)continue
    const deep=cover.depth(+key,p,p[7]-10);if(deep<-.02)continue
    const far=Math.hypot(dx,dy)||1,n=[dx/far,dy/far,0],turned=last&&(v3.len(v3.sub(b.pos,last.pos))>1e-6||b.quat.some((x,j)=>Math.abs(x-last.quat[j])>1e-7))
    if(turned){
     const now={pos:b.pos,quat:b.quat,euler:b.euler};put(last)
     if(cover.depth(+key,p,p[7]-10)>=deep)put(now)
    }
    // Still touching: ease it out, unless a wall is behind it.
    const left=cover.depth(+key,p,p[7]-10)
    if(left>.02&&b.mid[2]<p[2]+p[7]-10){
     const go=Math.min(3,left*1.2+.05);if(w.trace(...b.mid,n[0]*(go+8),n[1]*(go+8),0,0)===1||w.trace(...b.mid,n[0]*(go+2),n[1]*(go+2),0,0)===1)put({...b,pos:v3.add(b.pos,v3.mul(n,go))})
    }
    if(!turned&&!(left>.02))continue
    const into=v3.dot(b.vel,n)
    if(into<20)b.vel=v3.add(b.vel,v3.mul(n,20-into))
    if(b.mid[2]>p[2]+p[7]*.8)b.vel[2]=Math.max(0,b.vel[2])
    b.angVel=v3.mul(b.angVel,.4)
   }
   b.kept={pos:b.pos.slice(),quat:b.quat.slice(),euler:b.euler?.slice()}
  }
 }
 // --- tick -----------------------------------------------------------------
 function tick(m){
  if(!bodies.size)prepareProps(m)
  // gather externally written velocities into the active list
  for(const [key,b] of bodies){
   const o=m.debris[key]
   // the match kicks small props by writing a new velocity, even while they move or rest
   if(o&&!b.heavy&&!b.frozen&&(o[3]||o[4]||o[5])&&(!b.out||b.out.some((v,j)=>v!==o[3+j]))){b.vel=[o[3],o[4],o[5]];b.angVel=q.rot(b.quat,[o[4]*2*rad,-o[3]*2*rad,110*rad]);wake(b)}
  }
  for(const [item,{body:b}] of drops)if(!m.drops.includes(item)){
   drops.delete(item)
   for(const o of drops.values())if(v3.len(v3.sub(o.body.pos,b.pos))<50)rouse(o.body) // whatever lay on it falls
  }
  for(const g of [...grenades.keys()])if(!m.thrown.includes(g))grenades.delete(g)
  cover.hide(m)
  const guns=[...drops.values()].map(d=>d.body),dt=step/T.substeps
  const solids=[...bodies.values(),...guns]
  const linear=T.linearDamp**(1/T.substeps),turning=T.spinDamp**(1/T.substeps),drag=T.dropAirDrag**(1/T.substeps)
  for(let sub=0;sub<T.substeps;sub++){
   if(held.size)carry()
   const moving=solids.filter(b=>!still(b))
   if(!moving.length)break
   // contacts first, so a hit against the floor is answered before anything moves
   for(const b of moving){
    b.vel[2]+=gravity*dt;b.touched=rigidContact(b,dt)
   }
   mingle(solids,dt)
   if(ties.size)strain(dt)
   for(const b of solids)if(!still(b)){
    if(moving.includes(b))b.vel[2]-=gravity*dt // integrate adds it back
    integrate(b,dt);keepInside(b)
    for(let j=0;j<3;j++){b.vel[j]*=b.drop?drag:linear;b.angVel[j]*=turning}
   }
  }
  if(map.movers)for(const b of bodies.values())if(!still(b)&&b.axes){
   b.loosed=true
   if(!b.left)b.left=b.pos.slice()
   else if(v3.len(v3.sub(b.pos,b.left))>3){unsettle(b,b.left);b.left=b.pos.slice()}
  }
  for(const b of solids)if(!still(b)){
   const slow=b.drop?T.dropSettleSpeed:T.settleSpeed,calm=b.drop?T.dropSettleSpin:T.sleepAngular
   b.calm=b.touched&&v3.len(b.vel)<slow&&v3.len(b.angVel)<calm?(b.calm||0)+1:0
   // Going nowhere for most of a second, wedged against something, is rest too.
   if(!b.mark||v3.len(v3.sub(b.pos,b.mark))>4){b.mark=b.pos.slice();b.held=0}
   if(b.calm>T.sleepTicks||++b.held>(b.drop?T.dropWedgedTicks:T.wedgedTicks)){
    b.calm=0;b.mark=null;b.vel=[0,0,0];b.angVel=[0,0,0]
    if(b.drop)b.rest=true;else{b.sleep=1;b.active=false}
   }
   if(!b.drop&&T.outOfBounds!=='ignore'){
    const [x0,x1,y0,y1,z0,z1]=T.mapBounds
    if(b.pos[0]<x0||b.pos[0]>x1||b.pos[1]<y0||b.pos[1]>y1||b.pos[2]<z0||b.pos[2]>z1){
     // out of the map: back to where it started
     b.pos=b.home.pos.slice();b.seen=null;b.quat=b.home.quat.slice();b.euler=q.toEuler(b.quat)
     b.vel=[0,0,0];b.angVel=[0,0,0];b.mark=null;b.sleep=1;b.active=false
    }
   }
   place(b)
  }
  for(const b of solids)if(!b.axes)place(b)
  sampleFalls(solids)
  for(const [g,b] of grenades){ball(b,solids.filter(o=>!o.heavy),T.grenadeElasticity);g.v=b.vel}
  // write back to debris only for awake/kicked bodies
  for(const [key,b] of bodies){
   if(!b.active&&!m.debris[key])continue
   show(m,key,b)
  }
  // dropped weapons
  cover.show(m)
  makeWay(m)
  for(const [item,{body:b,z,safe}] of drops){
   if(b.rest&&item.p[2]===b.pos[2]-z)continue
   // put a weapon back where it was dropped if it leaves the playable area
   if(b.pos[2]<safe[2]-180||b.pos[2]>safe[2]+220||Math.hypot(b.pos[0]-safe[0],b.pos[1]-safe[1])>650){drops.delete(item);item.p=safe;delete item.angles;continue}
   const dz=b.pos[2]-z-item.p[2]
   if(!item.landed&&item.dz< -1&&dz>item.dz*.4)item.landed=m.frame
   item.dz=dz
   item.angles=(b.euler||[0,0,0]).slice()
   item.p=[b.pos[0],b.pos[1],b.pos[2]-z]
  }
 }

 // Match owns the timing of grenades and calls this once per tick.
 function projectile(g,w2,frame,much){
  if(!grenades.has(g))grenades.set(g,grenadeBody(g))
  const b=grenades.get(g),hit=flyGrenade(g,w2,T,much)
  if(hit){
   if(Math.hypot(...hit.before.map((x,j)=>x-g.v[j]))>95)g.bounced=frame // for sound.js
   const {normal:n,at}=hit
   for(const o of bodies.values())if(o.heavy&&o.axes&&v3.len(v3.sub(o.mid,at))<o.reach+4&&surface(o,at).gap<T.grenadeRadius+1){
    push(o,v3.sub(at,o.pos),v3.mul(n,v3.dot(v3.sub(hit.before,g.v),n)*b.mass));wake(o);break
   }
  }
  b.pos=g.p.slice();b.vel=g.v.slice()
  // It tumbles along its path. This is only for show.
  if(hit||!b.spun){b.angVel=v3.mul([-g.v[1],g.v[0],0],.016);b.spun=true}
  b.quat=q.integ(b.quat,b.angVel,step);b.euler=q.toEuler(b.quat)
  g.angles=b.euler.slice()
 }

 function reset(){
  held.clear();ties.clear();falls.clear();bodies.clear();grenades.clear();drops.clear()
 }

 // static body / terrain triangle counts for diagnostics
 let statics=2,triangles=0
 {
  const all=new Float32Array(w.memory.buffer,w.buffer(),1000000),tree=all.subarray(0,all[all[0]+6])
  for(let j=tree[0]+7;j<tree.length;j+=8)if(-tree[j]>0)triangles++
  for(const [id,[name,,,,,,,solid]] of map.props.entries())if(solid===6&&!movers.has(id)&&!name.includes('rockcliff'))statics++
 }

 return {revive(id){falls.delete(id)},tick,projectile,fall,drop,strike,blast,reset,handle,heavy,statics,triangles,tuning:T,
  stats:()=>[0,0,0]}
}
