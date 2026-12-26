// Server-side extension. The host chooses the module. Never load code from a listing.
import config from './config.json' with {type:'json'}
export function createRules(config){
const {guns,goal,seconds,radius,title,distances=[435,250,640,800]}=config
if(!Array.isArray(distances)||!distances.length||distances.length>16||
   distances.some(d=>!Number.isInteger(d)||d<250||d>800))throw Error("Invalid lane depths")
if(!Array.isArray(guns)||!guns.length||!Number.isInteger(goal)||goal<1||goal>100||
   !Number.isInteger(seconds)||seconds<10||seconds>600||!Number.isFinite(radius)||radius<4||radius>40||
   typeof title!=='string'||!title.trim()||title.length>32)throw Error('Invalid range config')
function validate(shop){
  for(const id of guns)if(!Object.hasOwn(shop,id)||shop[id].slot!==0||!shop[id].cap)
    throw Error('Invalid primary weapon '+id)
}
const lobby={title,goal,distances}
// The left wall blocks the outer lanes at longer distances.
function laneCenter(depth){return depth>640?1490:depth>435?1440:1400}
class Range {
  occupied=new Set()
  reset(match,shop,move){
    const primary=guns[(match.round-1)%guns.length]
    this.shop=shop
    this.primary=primary
    this.lastFrame=0
    this.contenders=null
    this.info={goal,primary,target:null,radius,serial:0,last:null}
    this.openAt=match.freeze
    match.time=seconds*60
    match.carrier=null
    for(const a of match.players){
      // Center lanes fill first. Stagger left and right along Long A.
      const lane=(a.id%2?1:-1)*(Math.floor(a.id/2)+.5)
      const x=1360+lane*36
      a.p=[x,1000,50,0,0,0,0,72,0,0]
      a.yaw=Math.atan2(distances[0],laneCenter(distances[0])-x)
      a.pitch=0
      for(let j=0;j<80&&!a.p[6];j++)move(a.p,{yaw:a.yaw,pitch:0,f:0,r:0})
      this.equip(a)
      a.hp=this.occupied.has(a.id)?100:0
    }
    this.next(match)
  }
  equip(a){
    a.rangeStats={joined:this.lastFrame,first:null,last:null,reaction:0,offset:0,bulls:0}
    const rifle=this.shop[this.primary],pistol=this.shop.deagle
    Object.assign(a,{hp:100,loadout:[this.primary,'deagle'],weapon:0,ammo:rifle.cap,reserve:rifle.reserve,
      spare:[pistol.cap,pistol.reserve],buy:0,cash:0,hits:0,roundShots:0,shots:0,delay:0,
      reload:0,knife:false,attach:0,recoil:0,drift:0,bloom:0,burst:0,burstLeft:0,trigger:null,
      suppressed:{m4a1:true},rest:90,picked:[]})
  }
  join(a){
    if(this.info.results){
      this.info.results=this.info.results.filter(row=>row.id!==a.id)
      if(this.info.winner===a.id)this.info.winner=-1
    }
    this.occupied.add(a.id)
    this.equip(a)
    a.yaw=Math.atan2(this.info.target?.[1]-1000||distances[0],(this.info.target?.[0]??laneCenter(distances[0]))-a.p[0])
    a.pitch=0
    a.fired=a.firedCode=a.blendFrom=a.sightAspect=undefined
  }
  leave(a){this.occupied.delete(a.id);a.hp=0}
  next(match){
    const info=this.info
    info.serial++
    const side=info.serial%2===0?-1:1
    const depth=distances[(info.serial-1)%distances.length]
    const x=laneCenter(depth)
    info.target=info.serial===1?[x,1000+depth,68]:[
      x+side*(12+Math.floor(Math.random()*24)),1000+depth,
      68+Math.floor(Math.random()*Math.min(112,depth*.25))]
    this.openAt=match.frame+(info.serial===1?match.freeze:12)
  }
  // The engine supplies the actual spread-adjusted pellet ray and world trace.
  shot(match,a,eye,dir,maxRange,trace){
    const {target,radius}=this.info
    if(!target||dir[1]<=0||match.frame<this.openAt)return false
    const d=(target[1]-eye[1])/dir[1]
    const offset=Math.hypot(eye[0]+dir[0]*d-target[0],eye[2]+dir[2]*d-target[2])/radius
    if(d<=0||d>maxRange||offset>1)return false
    if(trace(...eye,...dir.map(v=>v*d),0)<1)return false
    // Multiple pellets from a single shell count once. Resolve simultaneous
    // hits after all players have fired so seat order does not decide a tie.
    this.contenders??=new Map()
    this.contenders.set(a.id,Math.min(offset,this.contenders.get(a.id)??1))
    return true
  }
  finishTick(match){
    this.lastFrame=match.frame
    const info=this.info
    if(this.contenders){
      const ids=[...this.contenders.keys()]
      const shots=this.contenders
      this.contenders=null
      const index=((match.spreadSeed||0)+info.serial)%ids.length
      const a=match.players[ids[index]]
      const stats=a.rangeStats
      stats.first??=match.frame
      stats.last=match.frame
      stats.reaction+=match.frame-Math.max(stats.joined??0,this.openAt)
      stats.offset+=shots.get(a.id)
      if(shots.get(a.id)<=.24)stats.bulls++
      a.hits++
      info.last={id:a.id,frame:match.frame,p:info.target}
      if(a.hits>=goal)return this.finish(match,a.id)
      this.next(match)
    }
    if(--match.time<=0){
      const order=match.players.filter(a=>a.hp).sort((a,b)=>b.hits-a.hits)
      this.finish(match,order[0]?.hits>0&&order[0].hits!==order[1]?.hits?order[0].id:null)
    }
  }
  finish(match,id){
    this.info.winner=id
    this.info.target=null
    match.result=id==null?'Time up · Draw':title
    this.info.results=match.players.filter(a=>this.occupied.has(a.id)).map(a=>{
      const {first,last,reaction,offset,bulls}=a.rangeStats
      const n=a.hits
      return {id:a.id,hits:n,shots:a.roundShots,bulls,
        accuracy:a.roundShots?Math.round(100*n/a.roundShots):null,
        center:n?Math.round(100*(1-offset/n)):null,
        reaction:n?Math.round(reaction*1000/(60*n)):null,
        interval:n>1?Math.round((last-first)*1000/(60*(n-1))):null}
    })
    match.time=480
  }
}
  return {Range,lobby,validate}
}
export const {Range,lobby,validate}=createRules(config)
