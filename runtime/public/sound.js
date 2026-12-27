import {preferences} from './settings.js'
import {worldNow,soundRate} from './world-clock.js'
import {manifest,binary} from './payload.js'
import {footfall} from './gait.js'
import {drawTime,clipTime} from './timing.js'
import {reloadTicks,silencerTime,tube} from './catalog.js'
import {moverIds} from './solids.js'
import {isNoise,noise} from './noises.js'
import {transmission,enclosure,roomEffects} from './acoustics.js'
export const [assets,spatial,views]=await Promise.all(['audio.json','spatial.json','views.json'].map(manifest))
const alias={galil:'galilar',sg552:'sg556',sg550:'scar20',scout:'ssg08',p228:'p250',m249para:'m249',m3super90:'nova',tmp:'mp9',mp5:'mp7'}
export function mixer(map,sim,surface=()=>'concrete'){
 let ear,room
 const clatter=new Map(),movers=new Set(moverIds(map))
 const strides=new Map()
 const clocks=new Map()
 const cache=new Map(),bus={},levels={music:.4,masterVolume:1},voices=new Set()
 let ctx,master,started=false,playing=false,muted=false,inside,wind,probe=0,nextBeep=0
 const hrtf=document.getElementById('hrtf')
 if(hrtf){
  hrtf.checked=preferences.getItem('dust.hrtf')==='true'
  hrtf.onchange=()=>preferences.setItem('dust.hrtf',String(hrtf.checked))
 }
 let background=document.hidden
 const track=new Audio()
 function visibility(hidden){
  background=hidden
  track.muted=hidden
  if(hidden){
   track.pause();started=false
   for(const voice of voices)if(!voice.loop)voice.stop()
   ctx?.suspend().then(()=>{if(!background)unlock()}).catch(()=>{})
  }else if(ctx)unlock()
 }
 document.addEventListener('visibilitychange',()=>visibility(document.hidden))
 addEventListener('pagehide',()=>visibility(true))
 addEventListener('pageshow',()=>visibility(document.hidden))
 track.preload='none';track.src=assets.music;track.loop=true
 for(const name of ['masterVolume','music','effects','ambience','footsteps','weapons','radioVolume']){
  const slider=document.getElementById(name)
  slider.value=preferences.getItem('dust.'+name)??slider.value
  const change=()=>{
   levels[name]=slider.value/100
   if(name==='masterVolume'&&master&&!muted)master.gain.setTargetAtTime(levels.masterVolume,ctx.currentTime,.02)
   if(bus[name])bus[name].gain.setTargetAtTime(levels[name],ctx.currentTime,.02)
   track.volume=muted?0:levels.masterVolume*levels.music*.35
   slider.nextElementSibling.textContent=slider.value+'%'
  }
  slider.oninput=()=>{change();preferences.setItem('dust.'+name,slider.value)}
  change()
 }
 function unlock(event){
  if(background)return
  if(!ctx){
   ctx=new AudioContext()
   master=ctx.createGain();master.gain.value=muted?0:levels.masterVolume;master.connect(ctx.destination)
   for(const name in levels){
    if(name==='masterVolume')continue
    const gain=bus[name]=ctx.createGain()
    gain.gain.value=levels[name];gain.connect(master)
   }
  }
  if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume().catch(()=>{})
  // Joining a match stops the lobby music at once, so do not start downloading it.
  if(!playing&&!started&&!event?.target?.closest?.('#teamChoices button,#rangeJoin')){
   started=true
   track.play().catch(()=>{started=false})
  }
 }
 document.addEventListener('pointerdown',unlock,true)
 document.addEventListener('keydown',unlock,true)
 const clips=new Map(),bulky=new Map(),coming=new Map()
 function bankTask({file,size,spans}){
  const task=()=>{
   if(!coming.has(file))coming.set(file,fetchBank().catch(e=>{coming.delete(file);throw e}))
   return coming.get(file)
  }
  // The banks hold long tracks in a compressed form. The loose files are many times larger.
  for(const [name,[,length]] of Object.entries(spans))if(length>3e5)bulky.set(name,task)
  async function fetchBank(){
   const bytes=await binary(file)
   if(bytes.byteLength!==size)throw Error('Incomplete audio bank '+file)
   const blob=new Blob([bytes])
   for(const [name,[start,length]] of Object.entries(spans)){
    if(start<0||length<=0||start+length>size)throw Error('Invalid sound '+name)
    clips.set(name,blob.slice(start,start+length))
   }
  }
  return task
 }
 function checkSounds(voices){
  const sources=JSON.stringify([map,voices,assets,spatial,views])
  for(const name of sources.match(/[a-f0-9]{20}\.wav/g)||[]){
   if(!clips.has(name))throw Error('Missing sound '+name)
  }
 }
 async function sound(url){
  if(!clips.has(url))await bulky.get(url)?.()
  return clips.get(url)?.arrayBuffer()??binary(url)
 }
 function load(url){
  if(isNoise(url))return noise(ctx,url)
  if(!cache.has(url))cache.set(url,sound(url).then(b=>ctx.decodeAudioData(b))
   .catch(e=>{console.warn('Audio unavailable',url,e);cache.delete(url)}))
  return cache.get(url)
 }
 async function play(key,volume=.2,p=null,range=220,channel='effects',loop=false){
  const url=assets[key]||key
  if(!ctx||!url||(!loop&&(muted||background)))return
  const start=performance.now(),buffer=await load(url)
  if(!buffer||!loop&&(background||performance.now()-start>650||voices.size>=48))return
  const src=ctx.createBufferSource(),gain=ctx.createGain()
  src.buffer=buffer;src.loop=loop;if(!loop&&!['music','radioVolume'].includes(channel))src.playbackRate.value=soundRate()
  src.connect(gain);gain.gain.value=volume
  if(p){
   const pan=ctx.createPanner()
   // Default to clean stereo on speakers. Avoid a hard near-field volume
   // plateau that made a distant rifle sound as close as a nearby one.
   pan.panningModel=hrtf?.checked?'HRTF':'equalpower'
   pan.distanceModel='inverse'
   pan.refDistance=range*.48;pan.maxDistance=6500;pan.rolloffFactor=.66
   position(pan,p[0],p[1],p[2])
   const pass=loop?1:transmission(sim,ear,p)
   if(pass<1){
    const filter=ctx.createBiquadFilter()
    filter.type='lowpass';filter.frequency.value=pass<.5?2350:5900
    gain.gain.value*=pass
    gain.connect(filter);filter.connect(pan)
   }else gain.connect(pan)
   if(hrtf?.checked)pan.connect(bus[channel])
   else{
    // A small centered component avoids muting the far ear at 90 degrees.
    const direct=ctx.createGain(),cross=ctx.createGain()
    direct.gain.value=.68;cross.gain.value=.32
    cross.channelCount=1;cross.channelCountMode='explicit'
    pan.connect(direct);direct.connect(bus[channel])
    pan.connect(cross);cross.connect(bus[channel])
   }
  }else gain.connect(bus[channel])
  voices.add(src);src.onended=()=>{voices.delete(src);src.disconnect();gain.disconnect()}
  src.start()
  return gain
 }
 function join(){
  if(playing)return
  playing=true;track.pause()
  if(!ctx)unlock()
  if(ctx)room=roomEffects(ctx,bus,master)
  play('wind',.28,null,0,'ambience',true).then(g=>wind=g)
  play('room',0,null,0,'ambience',true).then(g=>inside=g)
  for(const p of assets.fires)play('fire',.25,p,95,'ambience',true)
  for(const url of [...map.sounds,assets.impact,assets.impact2,assets.land,assets.sand1,assets.sand2])load(url)
 }
 // Some Web Audio implementations expose only the vector setters.
 function position(node,x,y,z){
  if(!node.positionX)return node.setPosition?.(x,y,z)
  node.positionX.value=x;node.positionY.value=y;node.positionZ.value=z
 }
 function listen(pos,yaw,pitch,now){
  if(!ctx)return
  ear=pos
  const l=ctx.listener,c=Math.cos(yaw),s=Math.sin(yaw),h=Math.cos(pitch),z=Math.sin(pitch)
  position(l,pos.x,pos.y,pos.z)
  if(l.forwardX){
   l.forwardX.value=c*h;l.forwardY.value=s*h;l.forwardZ.value=z
   l.upX.value=-c*z;l.upY.value=-s*z;l.upZ.value=h
  }else l.setOrientation?.(c*h,s*h,z,-c*z,-s*z,h)
  if(now>probe&&inside&&wind){
   probe=now+240
   const roof=enclosure(sim,pos)
   room?.(roof)
   inside.gain.setTargetAtTime(.33*roof,ctx.currentTime,.35)
   wind.gain.setTargetAtTime(.28-.24*roof,ctx.currentTime,.35)
  }
 }
 const report=(a,code)=>{
  const quiet=a.suppressed?.[code]||code==='tmp'
  return [map.events[code]?.[quiet?'quiet':'loud']||map.arsenal[code]?.sound||assets[code]||map.sounds[a.weapon?2:0],quiet]
 }
 // Your own gun, the moment it fires.
 function shot(a){
  if(!ctx)return
  const [url,quiet]=report(a,a.loadout[a.weapon])
  play(url,quiet?.22:.38,null,quiet?190:410,'weapons')
 }
 // Own shots up to `heard` have been played already.
 function snapshot(s,prev,id,listenerId=id,heard=0){
  if(!ctx)return
  const me=s.players[id],now=worldNow()
  if(s===prev){clocks.clear();clatter.clear();strides.clear();nextBeep=0;play('stinger',.27,null,0,'music')}
  if(prev.frame<=s.freeze&&s.frame>s.freeze)play('go',.26,null,220,'radioVolume')
  if(!prev.bomb&&s.bomb){play(map.sounds[6],.2,null,220,'radioVolume');play('plant',.35,s.bomb)}
  if(s.saved&&s.saved.frame!==prev.saved?.frame)play('go',.3,null,220,'radioVolume')
  if(!prev.result&&s.result){
   if(s.result.includes('defused'))play(map.sounds[7],.2,null,220,'radioVolume')
   if(s.result.includes('Detonation'))play(map.sounds[9],.68,s.bomb,1100)
   if(!s.freeForAll)play(s.result.startsWith('CT')?'ct':'t',.3,null,220,'radioVolume')
   play('stinger',.32,null,0,'music')
  }
  if(!s.result&&s.bomb&&now>=nextBeep){
   play(s.time<50?'final':map.sounds[8],.36,s.bomb,230);nextBeep=now+140+s.time*.38
  }
  for(const [key,o] of Object.entries(s.debris||{})){
   const old=prev.debris?.[key],name=map.props[key][0]
   if(!old||!movers.has(+key)||o[2]<-8000||now-(clatter.get(key)??-Infinity)<140)continue
   const speed=Math.hypot(old[3],old[4],old[5])
   const change=Math.hypot(o[3]-old[3],o[4]-old[4],o[5]-old[5])
   if(speed<55||change<45||Math.hypot(o[3],o[4],o[5])>speed)continue
   clatter.set(key,now)
   const set=spatial.contacts[!map.movers?name.includes('tire')?'thud':'clang':/barrel|cabinet|microwave|bucket|computer_case/.test(name)?'clang':'thud']
   play(set[(s.frame+Number(key))%set.length],Math.min(.38,change*.002),[o[0],o[1],o[2]+6],210)
  }
  for(const item of s.drops||[]){
   const prior=prev.drops?.find(d=>d.id===item.id)
   if(!prior&&item.toss){
    const owner=s.players[item.owner]
    if(owner)play('throw',.22,owner.id===listenerId?null:[owner.p[0],owner.p[1],owner.p[2]+40],170,'weapons')
   }
   if(item.landed>prev.frame){
    const set=spatial.contacts.metal
    play(set[item.id%set.length],.26,item.p,180)
   }
  }
  for(const g of s.thrown)if(g.bounced>prev.frame)play('bounce',.38,g.p,130)
  for(const g of s.effects)if(g.start>prev.frame)play(g.kind,.52,g.p,g.kind==='he'?550:250)
  if(me.blind>prev.players[id].blind)play('ring',.1)
  for(const a of s.players){
   let b=prev.players[a.id]
   // Coming into view makes no sound by itself.
   if(b.hidden&&a.hp)b={...a,shots:b.shots,hp:a.hp+(a.hurtFrame>prev.frame?1:0)}
   const code=a.loadout[a.weapon],bank=map.soundbank?.[alias[code]||code]
   const p=a.id===listenerId?null:[a.p[0],a.p[1],a.p[2]+a.p[7]-10],feet=p?a.p:null
   const cue=(url,v=.22,channel='weapons')=>play(url,v,p,135,channel)
   if(a.hidden)continue
   const events=map.events[code],[shot,quiet]=report(a,code)
   const switched=b.knife||code!==b.loadout[b.weapon]
   if(events&&!a.knife){
    if(s===prev||switched){
     for(const action of ['reload','draw','fire','attach','detach'])for(const [,url] of events[action]||[])load(url)
     clocks.set(a.id,{draw:s.frame})
    }
    if(!clocks.has(a.id))clocks.set(a.id,{})
    const clock=clocks.get(a.id)
    if(a.shots>b.shots){clock.fire=s.frame;delete clock.draw}
    const trigger=(action,t,old)=>{
     if(!p&&action!=='fire')return
     for(const [when,url] of events[action]||[])if(when>old&&when<=t)cue(url,.27)
    }
    for(const action of ['draw','fire']){
     const start=clock[action]
     if(start==null)continue
     const clips=views[code].clips
     const duration=.06*(action==='draw'?drawTime(code,a):clipTime(clips.fire))
     if(!a.reload&&!a.attach)trigger(action,(s.frame-start)/duration,start===s.frame?-1:(prev.frame-start)/duration)
     if(s.frame-start>=duration||a.reload||a.attach)delete clock[action]
    }
    if(a.reload){
     const total=reloadTicks(code,a,a.shells)
     trigger('reload',1-a.reload/total,b.reload?1-b.reload/total:-1)
    }
    if(a.attach){
     const duration=silencerTime(code,a)
     trigger(quiet?'detach':'attach',1-a.attach/duration,b.attach?1-b.attach/duration:-1)
    }
   }
   if(a.id===id&&(s===prev||b.loadout[b.weapon]!==code))load(shot)
   if(a.knife&&s.impacts?.some(h=>h[1]>prev.frame&&h[2]===a.id&&h[3]&&h[10]==null))cue(map.soundbank?.knife?.hitwall1)
   if(a.shots>b.shots){
    if(a.knife)cue(map.soundbank?.knife?.[a.shots%2?'slash1':'slash2'])
    else if(a.id!==id||a.shots>heard){
     const far=!quiet&&p&&ear&&spatial.far[code]
     const mix=far?Math.min(1,Math.max(0,(Math.hypot(p[0]-ear.x,p[1]-ear.y,p[2]-ear.z)-720)/640)):0
     if(mix<1)play(shot,quiet?.22:.38*Math.sqrt(1-mix),p,quiet?190:410,'weapons')
     if(mix>0)play(far,.36*Math.sqrt(mix),p,410,'weapons')
    }
   }
   if(a.knife&&a.hits>b.hits)cue(a.stab?map.stab:map.soundbank?.knife?.hit1)
   if(b.hp>a.hp){
    const head=s.feed.some(f=>f.to===a.id&&f.head&&f.frame>prev.frame)
    cue(head?'head':a.armor<b.armor?'armor':'damage',.32,'effects')
    if(!a.hp)cue('death',.34,'effects')
   }
   if(!a.hp)continue
   if(a.acquired?.frame>prev.frame)cue(map.soundbank?.[alias[a.acquired.code]||a.acquired.code]?.clipin||'confirm',.22)
   if(b.p[6]&&!a.p[6]&&a.p[5]>150){
    const sounds=spatial.steps[surface(b.p)]||spatial.steps.concrete
    play(sounds[(a.id+s.frame)%sounds.length],.2,p?[b.p[0],b.p[1],b.p[2]+5]:null,155,'footsteps')
   }
   if(!b.p[6]&&a.p[6]&&b.p[5]<-110)play('land',Math.min(.5,.1-b.p[5]*.0006),feet,150,'footsteps')
   // Use the same distance-driven run cycle as the animated legs.
   const run=a.p[6]&&a.p[7]>63&&Math.hypot(a.p[3],a.p[4])>=110
   if(run&&b.p[6]&&a.cycle!=null&&b.cycle!=null&&footfall(b.cycle,a.cycle)){
    const step=strides.get(a.id)??0
    strides.set(a.id,step+1)
    const sounds=spatial.steps[surface(a.p)]||spatial.steps.concrete
    const url=sounds[(step+a.id)%sounds.length]
    if(!p||!ear||Math.hypot(a.p[0]-ear.x,a.p[1]-ear.y)<850)
     play(url,.19,p?[a.p[0],a.p[1],a.p[2]+5]:null,145,'footsteps')
   }
   if(s.result)continue
   if(a.prime&&!b.prime||a.throwDelay>b.throwDelay&&!b.prime)cue('pin')
   if(a.throwDelay<=36&&b.throwDelay>36){cue('throw');if(a.team===me.team)play('radio',.19,null,220,'radioVolume')}
   if(a.progress&&!b.progress)cue(a.team?'defuse':'key')
   if(!a.team&&a.progress&&Math.floor(a.progress/23)>Math.floor(b.progress/23))cue('key')
   if(events)continue
   if(!a.knife&&switched)cue(bank?.draw)
   if(!b.reload&&a.reload&&!bank?.insertshell)cue(bank?.clipout||map.sounds[2*a.weapon+1])
   if(b.reload&&a.reload){
    const total=reloadTicks(code,a,a.shells),at=ticks=>b.reload>ticks&&a.reload<=ticks,crossed=t=>at(total*t)
    if(bank?.insertshell){
     const {shell,end}=tube(code,a)
     for(let i=0;i<a.shells;i++)if(at(end+shell*(i+.5)))cue(bank.insertshell)
    }else if(crossed(.46))cue(bank?.clipin)
    if(crossed(.17))cue(bank?.boltpull||bank?.slideback)
   }
  }
 }
 function mute(){
  muted=!muted
  if(master)master.gain.setTargetAtTime(muted?0:levels.masterVolume,ctx.currentTime,.01)
  track.volume=muted?0:levels.masterVolume*levels.music*.35
  return muted
 }
 function contact(id,index,p){
  const set=spatial.contacts[map.props[id][0].includes('tire')?'tire':'metal']
  play(set[index%set.length],.33,p,190)
 }
 return {play,shot,contact,join,listen,snapshot,mute,bankTask,checkSounds}
}
