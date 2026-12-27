// Checks a map the way players would break it. Run it after every change to props, colliders or ground:
//
//   node tools/maps/check.mjs dust2                 all three checks
//   node tools/maps/check.mjs office sides crate    one check, only props with "crate" in their name
//
// sides  pushes a body at every prop from all six sides and tells where it gets inside of what is drawn
// under  walks and jumps from everywhere and tells where somebody ends up below sand or snow
// shove  pushes every loose prop about and tells how often a player is inside of one
import {spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {availableParallelism} from 'node:os'
import {fileURLToPath} from 'node:url'

const [,,name='dust2',only='all',filter='',share]=process.argv
const CHECKS=['sides','under','shove']
function run(check,part){
  return new Promise((done,fail)=>{
    const child=spawn(process.execPath,[fileURLToPath(import.meta.url),name,check,filter,part],{stdio:['ignore','pipe','inherit']})
    let text=''
    child.stdout.on('data',chunk=>text+=chunk)
    child.on('exit',code=>code?fail(Error(check+' failed')):done(JSON.parse(text.trim().split('\n').pop())))
  })
}

// --- what they share ---------------------------------------------------------
function open(path){return import(new URL('../../runtime/'+path,import.meta.url))}
function file(path){return readFileSync(new URL('../../runtime/'+path,import.meta.url))}
function floats(bytes){return new Float32Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length))}
const stem=path=>path.split('/').pop().slice(0,-4)
const idle={yaw:0,pitch:0,f:0,r:0}
function navigation(){return Object.values(JSON.parse(file(name==='office'?'office-nav.json':'nav.json'))).map(([corners])=>corners)}
/** The triangles of each prop, as flat arrays of places. */
function drawn(map){
  const bundle=file('public/'+map.propBundle),shapes=new Map()
  return prop=>{
    if(!shapes.has(prop))shapes.set(prop,(map.scenery[prop]??[]).flatMap(([,part])=>{
      const [at,length]=map.propOffsets[part],rows=floats(bundle.subarray(at,at+length)),places=[]
      for(let i=0;i<rows.length;i+=8)places.push([rows[i],rows[i+1],rows[i+2]])
      return places
    }))
    return shapes.get(prop)
  }
}

// --- sides -------------------------------------------------------------------
async function sides(mine){
  const {Match,map}=await open('match.mjs'),{movingCover}=await open('public/solids.js')
  const {fixtures}=await open('public/fixtures.js'),{createPhysics}=await open('vphysics.mjs')
  const {Matrix4,Euler,Vector3,Quaternion}=await open('public/three.module.min.js')
  const match=new Match(1,0,createPhysics(map)),world=file('public/'+map.collision)
  match.time=9999
  match.step([idle,idle])
  const {exports:engine}=new WebAssembly.Instance(new WebAssembly.Module(file('public/motion.wasm')))
  new Uint8Array(engine.memory.buffer,engine.buffer(),world.length).set(world)
  engine.init(world.length/4)
  const tree=new Float32Array(engine.memory.buffer,engine.buffer(),world.length/4)
  movingCover(map,tree).update({})
  fixtures(map,tree).update(match)
  const shape=drawn(map),nav=navigation(),loose=new Set((map.movers??[]).map(m=>m[0])),found={}
  const HEIGHT=62,HALF=16,turn=Math.PI/180
  // Only places that somebody who jumps from the ground nearby could get to.
  const floor=(c,x,y)=>{
    const u=Math.max(0,Math.min(1,(x-c[0])/(c[3]-c[0]||1))),v=Math.max(0,Math.min(1,(y-c[1])/(c[4]-c[1]||1)))
    return (c[2]*(1-u)+c[6]*u)*(1-v)+(c[7]*(1-u)+c[5]*u)*v
  }
  const reachable=([x,y,z])=>nav.some(c=>x>c[0]-70&&x<c[3]+70&&y>c[1]-70&&y<c[4]+70&&z>floor(c,x,y)-6&&z<floor(c,x,y)+80)
  for(const [id,prop] of map.props.entries()){
    if(!mine(id)||!prop[0].includes(filter)||prop[3]<-5000)continue
    const pose=new Matrix4().compose(new Vector3(...prop.slice(1,4)),
      new Quaternion().setFromEuler(new Euler(prop[6]*turn,prop[4]*turn,prop[5]*turn,'ZYX')),new Vector3(...prop[8]??[1,1,1]))
    const corners=shape(prop[0]).map(p=>new Vector3(...p).applyMatrix4(pose).toArray()),dots=[]
    for(let i=0;i<corners.length;i+=3){
      const [a,b,c]=corners.slice(i,i+3),far=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
      const n=Math.min(24,Math.max(1,Math.ceil(Math.max(far(a,b),far(b,c),far(a,c))/5)))
      for(let u=0;u<=n;u++)for(let v=0;v<=n-u;v++)dots.push(a.map((q,k)=>q+(b[k]-q)*u/n+(c[k]-q)*v/n))
    }
    if(!dots.length)continue
    const lo=[0,1,2].map(k=>dots.reduce((m,d)=>Math.min(m,d[k]),1e9)),hi=[0,1,2].map(k=>dots.reduce((m,d)=>Math.max(m,d[k]),-1e9))
    if(Math.max(...hi.map((v,k)=>v-lo[k]))<8)continue
    const key=stem(prop[0])+(loose.has(id)?' (loose)':''),row=found[key]??={count:0,size:hi.map((v,k)=>Math.round(v-lo[k])),sides:{}}
    row.count++
    for(const axis of [0,1,2])for(const way of [1,-1]){
      const [across,along]=[0,1,2].filter(k=>k!==axis),half=k=>k===2?HEIGHT/2:HALF
      const steps=k=>{
        const from=lo[k]-half(k)+3,to=hi[k]+half(k)-3,n=Math.max(1,Math.min(10,Math.ceil((to-from)/14)))
        return Array.from({length:n+1},(_,i)=>from+(to-from)*i/n)
      }
      const side=row.sides['xyz'[axis]+(way>0?'-':'+')]??={tried:0,inside:0,deepest:0}
      for(const u of steps(across))for(const v of steps(along)){
        let first=1e9
        for(const d of dots)if(Math.abs(d[across]-u)<half(across)-1&&Math.abs(d[along]-v)<half(along)-1)first=Math.min(first,way*d[axis])
        if(first>1e8)continue
        const body=[0,0,0]
        body[across]=u;body[along]=v
        // A long run-up where there is room for one.
        for(const back of [24,10,3]){
          body[axis]=way*(first-half(axis)-back)
          const feet=[body[0],body[1],body[2]-HEIGHT/2],push=[0,0,0]
          push[axis]=way*(back+14)
          if(engine.trace(...feet,0,0,0,72)<1||!reachable(feet))continue
          const deep=engine.trace(...feet,...push,72)*(back+14)-back
          side.tried++
          if(deep>3){
            side.inside++
            if(deep>side.deepest){side.deepest=deep;side.at='prop '+id+' at '+body.map(Math.round)}
          }
          break
        }
      }
    }
  }
  return Object.entries(found)
}

// --- under -------------------------------------------------------------------
async function under(mine){
  const {Match,map,move}=await open('match.mjs'),world=floats(file('public/'+map.collision)),cells=new Map()
  const cell=(x,y)=>Math.floor(x/64)+','+Math.floor(y/64)
  for(let i=world[0];i<world.length;i+=8){
    if(world[i+7]>=0)continue
    const t=world.subarray(-world[i+7],-world[i+7]+9),xs=[t[0],t[3],t[6]],ys=[t[1],t[4],t[7]]
    for(let x=Math.floor(Math.min(...xs)/64);x<=Math.floor(Math.max(...xs)/64);x++){
      for(let y=Math.floor(Math.min(...ys)/64);y<=Math.floor(Math.max(...ys)/64);y++){
        const k=x+','+y
        if(!cells.has(k))cells.set(k,[])
        cells.get(k).push(t)
      }
    }
  }
  const heights=(x,y)=>(cells.get(cell(x,y))??[]).flatMap(t=>{
    const a=t[3]-t[0],b=t[4]-t[1],c=t[6]-t[0],d=t[7]-t[1],area=a*d-b*c
    if(Math.abs(area)<1e-3)return []
    const u=((x-t[0])*d-(y-t[1])*c)/area,v=((y-t[1])*a-(x-t[0])*b)/area
    return u>=0&&v>=0&&u+v<=1?[t[2]+u*(t[5]-t[2])+v*(t[8]-t[2])]:[]
  })
  const near=(x,y)=>{
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)if(cells.has(cell(x+i*64,y+j*64)))return true
    return false
  }
  const player=new Match(1,0,null).players[0],found={}
  let start=0,runs=0
  for(const c of navigation())for(let x=c[0]+8;x<c[3];x+=32)for(let y=c[1]+8;y<c[4];y+=32){
    if(!mine(start++)||!near(x,y))continue
    for(let way=0;way<16;way++)for(const jump of [0,1,2]){
      const p=[x,y,Math.max(c[2],c[5],c[6],c[7])+4,0,0,0,0,72,0,0,0,0,0,0,0,0]
      for(let t=0;t<12;t++)move(p,idle,player)
      if(!p[6]||heights(p[0],p[1]).some(z=>z>=p[2]+4&&z<=p[2]+80))break
      runs++
      for(let t=0;t<100;t++){
        const was=p.slice(0,3)
        move(p,{f:1,r:0,yaw:way*Math.PI/8,pitch:0,jump:jump&&t%30<2,duck:jump===2},player)
        const deep=Math.max(...heights(p[0],p[1]).map(z=>z-p[2]).filter(d=>d>6&&d<66))
        if(deep<0)continue
        const at=was.slice(0,2).map(v=>Math.round(v/48)*48).join(),row=found[at]??={times:0,deepest:0}
        row.times++
        if(deep>row.deepest){row.deepest=deep;row.from=was.map(Math.round).join();row.to=p.slice(0,3).map(Math.round).join()}
        break
      }
    }
  }
  return [[runs,found]]
}

// --- shove -------------------------------------------------------------------
async function shove(mine){
  const {Match,map}=await open('match.mjs'),{createPhysics}=await open('vphysics.mjs')
  const {moverIds,movingCover}=await open('public/solids.js')
  const world=createPhysics(map),cover=movingCover(map,floats(file('public/'+map.collision))),found={}
  const spot=map.spawns[1][0].slice(0,3)
  for(const [n,id] of moverIds(map).entries()){
    const prop=map.props[id]
    if(!mine(n)||!prop[0].includes(filter))continue
    const row=found[stem(prop[0])]??={count:0,ticks:0,inside:0,deepest:0}
    row.count++
    for(let k=0;k<6;k++){
      world.reset()
      const match=new Match(1,0,world),[pusher,other]=match.players,way=k*Math.PI/3+.2
      const from=[prop[1]+Math.cos(way)*62,prop[2]+Math.sin(way)*62,prop[3]+8]
      pusher.p.splice(0,6,...from,0,0,-50)
      for(let t=0;t<170;t++){
        match.time=9999
        pusher.hp=other.hp=100
        other.p.splice(0,3,...spot)
        const now=match.debris[id]??prop.slice(1),yaw=Math.atan2(now[1]-pusher.p[1],now[0]-pusher.p[0])+(t<130?0:1.5)
        match.step([{...idle,yaw,f:1,jump:k%3===2&&t%50===30,duck:k%3===1&&t>60},idle])
        // Thrown out right away: there is a wall where the run should start.
        if(t===4&&Math.hypot(pusher.p[0]-from[0],pusher.p[1]-from[1])>30)break
        cover.update(match.debris)
        const deep=cover.depth(id,pusher.p,pusher.p[7]-10)
        row.ticks++
        if(deep>.6){row.inside++;if(deep>row.deepest){row.deepest=deep;row.at='prop '+id+' at '+now.slice(0,3).map(Math.round)}}
      }
    }
  }
  return Object.entries(found)
}

// --- reports -----------------------------------------------------------------
const show={
  sides(rows){
    const all=new Map()
    for(const [key,row] of rows){
      const sum=all.get(key)??{count:0,size:row.size,sides:{}}
      all.set(key,sum)
      sum.count+=row.count
      for(const [side,s] of Object.entries(row.sides)){
        const to=sum.sides[side]??={tried:0,inside:0,deepest:0}
        to.tried+=s.tried;to.inside+=s.inside
        if(s.deepest>to.deepest){to.deepest=s.deepest;to.at=s.at}
      }
    }
    let open=0
    for(const [key,row] of [...all].sort()){
      const bad=Object.entries(row.sides).filter(([,s])=>s.inside)
      if(!bad.length)continue
      open++
      console.log(key,'x'+row.count,row.size.join(' by '))
      for(const [side,s] of bad)console.log('   '+side,s.inside+' of '+s.tried,s.deepest>13?'goes right through':'up to '+s.deepest.toFixed(0)+' deep',s.at)
    }
    console.log(all.size+' kinds of props, '+(all.size-open)+' solid from every side')
  },
  under(rows){
    let runs=0
    const places=rows.flatMap(([n,found])=>{runs+=n;return Object.values(found)}).sort((a,b)=>b.times-a.times)
    for(const p of places.slice(0,20))console.log(p.times+' times',p.deepest.toFixed(0)+' deep','from '+p.from,'to '+p.to)
    console.log(runs+' runs, '+places.length+' places where one gets below the ground')
  },
  shove(rows){
    const all=new Map()
    for(const [key,row] of rows){
      const sum=all.get(key)??{count:0,ticks:0,inside:0,deepest:0}
      all.set(key,sum)
      sum.count+=row.count;sum.ticks+=row.ticks;sum.inside+=row.inside
      if(row.deepest>sum.deepest){sum.deepest=row.deepest;sum.at=row.at}
    }
    for(const [key,row] of [...all].sort())console.log(key,'x'+row.count,'inside '+(100*row.inside/row.ticks).toFixed(1)+'% of the time',row.deepest?'up to '+row.deepest.toFixed(1)+' deep, '+row.at:'')
  }
}

// --- the run itself ----------------------------------------------------------
if(share){
  process.env.GAME_MAP=name
  const [part,parts]=share.split('/').map(Number)
  const report=await {sides,under,shove}[only](i=>i%parts===part)
  console.log(JSON.stringify(report))
}else{
  const jobs=Math.max(1,Math.min(6,availableParallelism()-2))
  for(const check of only==='all'?CHECKS:[only]){
    if(!CHECKS.includes(check))throw Error('Choose one of '+CHECKS.join(', '))
    const parts=await Promise.all(Array.from({length:jobs},(_,i)=>run(check,i+'/'+jobs)))
    console.log('\n== '+check)
    show[check](parts.flat())
  }
}
