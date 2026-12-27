import {preferences} from './settings.js'
import * as T from './three.module.min.js'
import {icons} from './panels.js'
import {shop} from './catalog.js'
import {weapons,models,finishes,gloveKills,gloveNeed,partNames,hasSilencer,finishOrder,requiredKills,packParts,unpackParts,sizes,turns,kindOf,kinds,textured,bodyNeed,partNeed,milestones,needed} from './collection.js'
import {advanceFinish} from './living.js'
import {paint} from './paint.js'
import {makeActors} from './actors.js'
import {inspectPose} from './inspection-grip.js'

const $=id=>document.getElementById(id)
// Weapons by type, in the order of the tabs.
const typeOf=code=>shop[code]?.group||'Knife'
const types=['Pistols','SMGs','Rifles','Snipers','Shotguns','Heavy','Knife']
const rack=types.flatMap(type=>weapons.filter(code=>typeOf(code)===type))
const gripWeapons=rack.filter(c=>shop[c]?.cap)
function viewer(guns,tex){
 const canvas=$('inspect')
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,400)
 camera.up.set(0,0,1)
 const sun=new T.DirectionalLight(0xffedd6,2.65),edge=new T.DirectionalLight(0xb3deff,2.5)
 sun.position.set(4,-3,7);edge.position.set(-4,2,3)
 scene.add(sun,edge,new T.AmbientLight(0xffffff,1.84))
 const actors=makeActors(scene,tex,new T.SpriteMaterial(),2)
 const stand=new T.Group()
 scene.add(stand)
 const copies={}
 let angle=0,pitch=0,zoom=1,panX=0,panY=0,panMode=false
 let extent=1,height=1,person=false,gloveView=false,selection,queued=false
 const pointers=new Map()
 const clamp=(a,min,max)=>Math.min(max,Math.max(min,a))
 function reset(){
  angle=gloveView ? -1.35 : person ? -.52 : .12
  pitch=gloveView ? .3 : person ? .05 : .15
  zoom=1;panX=panY=0;panMode=false
  $('panView').setAttribute('aria-pressed','false')
  pointers.clear()
 }
 function render(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const scale=Math.min(2,devicePixelRatio,1120/w)
  const width=Math.round(w*scale),heightPx=Math.round(h*scale)
  if(canvas.width!==width||canvas.height!==heightPx)renderer.setSize(width,heightPx,false)
  const rise=person?0:extent*Math.abs(Math.sin(angle)*Math.sin(pitch))
  const half=Math.max(height+rise,extent*h/w)*.58/zoom
  const wide=half*w/h
  panX=clamp(panX,-.43,.43);panY=clamp(panY,-.43,.43)
  camera.left=-wide*(1+2*panX);camera.right=camera.left+2*wide
  camera.top=half*(1-2*panY);camera.bottom=camera.top-2*half
  const radius=145*Math.cos(pitch)
  camera.position.set(radius*Math.cos(angle),radius*Math.sin(angle),145*Math.sin(pitch))
  // Keep the boots out of the close-up when orbiting below the hands.
  camera.near=gloveView?105:.1
  camera.lookAt(0,0,0);camera.updateProjectionMatrix()
  renderer.render(scene,camera)
 }
 function requestRender(){
  if(queued)return
  queued=true
  requestAnimationFrame(()=>{queued=false;render()})
 }
 function magnify(ratio){
  zoom=clamp(zoom*ratio,1,3)
  if(zoom===1)panX=panY=0
  requestRender()
 }
 function pan(dx,dy){
  panX+=dx/canvas.clientWidth;panY-=dy/canvas.clientHeight
 }
 function flip(){angle+=Math.PI;panX=panY=0;requestRender()}
 $('flipView').onclick=flip
 $('panView').onclick=()=>{
  panMode=!panMode
  $('panView').setAttribute('aria-pressed',String(panMode))
 }
 $('zoomIn').onclick=()=>magnify(1.3)
 $('zoomOut').onclick=()=>magnify(1/1.3)
 $('homeView').onclick=()=>{reset();requestRender()}
 canvas.ondblclick=flip
 canvas.onpointerdown=e=>{
  if(pointers.size>=2)return
  pointers.set(e.pointerId,[e.clientX,e.clientY])
  canvas.setPointerCapture(e.pointerId)
 }
 canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>pointers.delete(e.pointerId)
 canvas.onpointermove=e=>{
  const last=pointers.get(e.pointerId)
  if(!last)return
  const dx=e.clientX-last[0],dy=e.clientY-last[1]
  if(pointers.size===2){
   const other=[...pointers.values()].find(v=>v!==last)
   const distance=(x,y)=>Math.max(8,Math.hypot(other[0]-x,other[1]-y))
   magnify(distance(e.clientX,e.clientY)/distance(...last))
   pan(dx/2,dy/2)
  }else if(panMode||e.shiftKey)pan(dx,dy)
  else{
   angle-=dx*.014
   pitch=clamp(pitch+dy*.011,-1.25,1.25)
  }
  last[0]=e.clientX;last[1]=e.clientY
  requestRender()
 }
 canvas.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey)return
  e.preventDefault()
  magnify(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-150,150)*.002))
 },{passive:false})
 canvas.onkeydown=e=>{
  if(e.key==='Home')reset()
  else if(e.key==='Enter')flip()
  else if(e.key==='+'||e.key==='=')magnify(1.3)
  else if(e.key==='-')magnify(1/1.3)
  else{
   const dx=+(e.key==='ArrowRight')-(e.key==='ArrowLeft')
   const dy=+(e.key==='ArrowDown')-(e.key==='ArrowUp')
   if(!dx&&!dy)return
   if(panMode||e.shiftKey)pan(24*dx,24*dy)
   else{angle-=dx*.25;pitch=clamp(pitch+dy*.18,-1.25,1.25)}
  }
  e.preventDefault();render()
 }
 addEventListener('resize',render)
 let subject,frame=0
 const center=new T.Vector3(),other=new T.Vector3()
 function animate(t){
  frame=t
  if(!subject)return
  const {actor,state}=subject
  actor.body.position.set(0,0,-37)
  inspectPose(actor,state,guns,t)
  if(gloveView){
   actor.bones[31].getWorldPosition(center)
   center.lerp(actor.bones[18].getWorldPosition(other),.5)
   actor.body.position.sub(center)
  }
 }
 function select(team,code,index,glove,skins,outfit){
  const key=team+'/'+code
  person=team>=0;gloveView=team===2
  if(key!==selection)reset()
  selection=key
  stand.clear()
  subject=null
  for(const actor of actors)actor.body.visible=false
  if(person){
   const side=gloveView?outfit%2:team,model=gloveView?outfit>>1:index
   const actor=actors[side],weapon=gloveView?code:side?'m4a1':'ak47'
   const state={team:side,model,glove:gloveView?index:glove,finish:skins[weapon]||0,
    loadout:[weapon],weapon:0,shots:0,pitch:0,ammo:30,p:[0,0,0,0,0,0,1,72]}
   actor.body.visible=true;actor.marker.visible=false
   subject={actor,state}
   height=gloveView?12:79;extent=gloveView?27:64
   animate(frame)
  }else{
   const gun=copies[code]??=guns[code].clone()
   paint(gun,index,true)
   gun.position.set(0,0,0)
   if(code==='knife')gun.rotation.x=.78
   const box=new T.Box3().setFromObject(gun,code==='knife'),size=box.getSize(new T.Vector3())
   box.getCenter(gun.position).negate()
   extent=size.y;height=size.z+size.x*.2
   stand.add(gun)
  }
  render()
 }
 return {select,render,animate}
}

export function armory(guns,tex,send){
 let active={},activeGlove=0,inMatch=false
 const note=$('armory').querySelector('.profileNote'),lobbyNote=note.textContent
 let outfit=0,gloveGun
 let data,team=-1,pick=0,preview,code='ak47'
 const weapon=$('skinWeapon'),grid=$('variants'),apply=$('equipStyle')
 const rail=$('weaponRail')
 const tiles=[]
 function centerWeapon(){
  const tile=tiles[weapon.selectedIndex]
  if(!rail.clientWidth||!tile)return
  rail.scrollLeft+=tile.getBoundingClientRect().left-rail.getBoundingClientRect().left+(tile.offsetWidth-rail.clientWidth)/2
 }
 function browse(index,focus=false){
  const n=(index+rack.length)%rack.length
  weapon.value=rack[n]
  weapon.onchange()
  if(focus)tiles[n].focus({preventScroll:true})
 }
 function step(dir){browse(weapon.selectedIndex+dir)}
 $('armory').addEventListener('keydown',e=>{
  if(team>=0||e.ctrlKey||e.metaKey||e.altKey)return
  if(e.key!=='PageDown'&&e.key!=='PageUp')return
  e.preventDefault()
  browse(weapon.selectedIndex+(e.key==='PageDown'?1:-1),true)
 })
 $('prevWeapon').onclick=()=>step(-1)
 $('nextWeapon').onclick=()=>step(1)
 rail.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))return
  e.preventDefault()
  rail.scrollLeft+=e.deltaY*(e.deltaMode?24:1)
 },{passive:false})
 addEventListener('resize',centerWeapon)
 const typeTabs=types.map(type=>{
  const b=document.createElement('button')
  b.type='button';b.textContent=type
  b.onclick=()=>{if(typeOf(code)!==type)browse(rack.findIndex(key=>typeOf(key)===type))}
  $('weaponTypes').append(b)
  return b
 })
 for(const [i,key] of rack.entries()){
  const title=shop[key]?.name||'Knife'
  weapon.add(new Option(title,key))
  const b=document.createElement('button'),icon=document.createElement('i')
  icon.textContent=icons[key]
  icon.setAttribute('aria-hidden','true')
  b.type='button';b.dataset.weapon=key;b.title=title
  b.append(icon,title)
  b.onclick=()=>browse(i)
  b.onkeydown=e=>{
   const next={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:rack.length-1}[e.key]
   if(next==null)return
   e.preventDefault();browse(next,true)
  }
  rail.append(b);tiles.push(b)
 }
 weapon.value=code
 const keys=['base','primary','trim','barrel','silencer','handguard']
 const tabs=keys.map(key=>$(key+'Tab'))
 const row=$('partSwatches')
 const none={id:0,size:0,turn:0}
 let selected=0,colors=keys.map(()=>none),kind=0
 const suppressor=$('previewSilencer')
 let silenced=false
 suppressor.onclick=()=>{silenced=!silenced;draw()}
 const partOptions=$('partOptions')
 function revealPick(){
  const tile=grid.querySelector('[aria-pressed=true]')
  if(!tile||grid.scrollHeight<=grid.clientHeight)return
  const top=tile.getBoundingClientRect().top-grid.getBoundingClientRect().top
  if(top<0||top+tile.offsetHeight>grid.clientHeight)
   grid.scrollTop+=top-(grid.clientHeight-tile.offsetHeight)/2
 }
 partOptions.ontoggle=()=>{revealPick();preview?.render()}
 tabs.forEach((tab,i)=>tab.onclick=()=>{
  selected=i
  kind=kindOf(finishes[colors[i].id])
  if(keys[i]==='silencer'&&hasSilencer(code))silenced=true
  draw()
 })
 const kindTabs=kinds.map((name,i)=>{
  const b=document.createElement('button')
  b.type='button';b.textContent=name
  b.onclick=()=>{kind=i;draw()}
  $('finishKinds').append(b)
  return b
 })
 for(const i of finishOrder){
  const tile=document.createElement('button'),finish=finishes[i]
  tile.type='button';tile.dataset.color=i
  tile.style.setProperty('--tone',finish.paint)
  tile.dataset.kind=finish.effect?'motion':finish.print?'print':finish.metal?'gold':'solid'
  // The size and rotation stay when trying other textures.
  tile.onclick=()=>{colors[selected]={...colors[selected],id:i};draw()}
  tile.onkeydown=e=>{
   const cols=getComputedStyle(row).gridTemplateColumns.split(' ').length
   const dir={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols}[e.key]
   if(!dir)return
   e.preventDefault()
   const shown=[...row.children].filter(b=>!b.hidden)
   const next=shown[(shown.indexOf(tile)+dir+shown.length)%shown.length]
   next.click();next.focus({preventScroll:true})
  }
  row.append(tile)
 }
 // The slider runs from small to large. Style 0 is the original size, in the middle.
 const size=$('finishSize'),turn=$('finishTurn'),smallest=sizes.indexOf(Math.min(...sizes))
 size.max=sizes.length-1;turn.max=turns-1
 size.oninput=()=>{colors[selected]={...colors[selected],size:(+size.value+smallest)%sizes.length};draw()}
 turn.oninput=()=>{colors[selected]={...colors[selected],turn:+turn.value};draw()}
 $('matchMetal').onclick=()=>{
  const source=colors[selected]
  colors=tabs.map(tab=>tab.hidden?none:source)
  draw()
 }
 $('resetParts').onclick=()=>{colors.fill(none);kind=0;draw()}
 const selection=()=>team<0?packParts(colors):pick
 const motion=$('skinMotion')
 const saved=preferences.getItem('dust.skinMotion')
 motion.checked=saved===null?!matchMedia('(prefers-reduced-motion: reduce)').matches:saved==='on'
 motion.onchange=()=>{
  preferences.setItem('dust.skinMotion',motion.checked?'on':'off')
  advanceFinish(performance.now(),motion.checked)
  preview?.render()
 }
 let lastPreview=0,idleFrame=0
 function tick(now){
  advanceFinish(now,motion.checked)
  if(!preview||!motion.checked||now-lastPreview<33)return
  if(team<0&&!colors.some(p=>finishes[p.id].effect))return
  if(!$('panel').open||$('armory').hidden)return
  if(team>=0){
   idleFrame+=Math.min(60,now-lastPreview)*.06
   preview.animate(idleFrame)
  }
  lastPreview=now
  preview.render()
 }
 const isModel=()=>team===0||team===1
 function current(){
  if(team===2)return data.glove||0
  if(team>=0)return data.models[team]
  const style=data.skins[code]||0
  if(code!=='usp')return style
  const [slide,frame,grip,barrel,silencer]=unpackParts(style)
  return packParts([slide,frame.id?frame:grip,none,barrel,silencer])
 }
 function draw(){
  const hands=team===2
  const count=hands?gloveKills(data):data.kills[code]||0,style=selection()
  const prior=data.legacyKills?.[code]
  const queued=inMatch&&!isModel()&&(hands?current():data.skins[code]||0)!==(hands?activeGlove:active[code]||0)
  const status=queued?'Queued':'Equipped'
  const required=hands?gloveNeed(data,pick):team<0?requiredKills(style,prior):0
  const locked=required>count,partLock=team<0&&required>bodyNeed(colors[0].id,prior)&&locked
  const next=milestones.find(m=>(hands?gloveNeed(data,m.id):needed(m,prior))>count)
  $('skinName').textContent=isModel()?models[team][pick]:finishes[hands?pick:colors[selected].id].name
  const group=rack.filter(key=>typeOf(key)===typeOf(code))
  $('weaponNumber').textContent=typeOf(code)+'   '+(group.indexOf(code)+1)+' / '+group.length
  const goal=locked?required:next?.kills
  const label=locked?(partLock?'Parts preview':'Finish preview'):next?.name
  $('skinProgress').textContent=isModel()?'All four models available':goal?
   label+' · '+count+' / '+goal+' kills':count+' kills · All unlocked'
  $('skinMeter').hidden=isModel()
  $('skinMeter').max=goal||1
  $('skinMeter').value=goal?count:1
  for(const b of grid.children){
   const i=+b.dataset.id
   b.setAttribute('aria-pressed',String(pick===i))
   const need=hands?gloveNeed(data,i):0
   b.lastChild.textContent=current()===i?status:need>count?need+(need===1?' kill':' kills'):'Available'
  }
  if(team<0){
   const {id}=colors[selected]
   row.setAttribute('aria-labelledby',keys[selected]+'Name')
   tabs.forEach((tab,i)=>{
    tab.setAttribute('aria-pressed',String(selected===i))
    if(tab.hidden)return
    const color=colors[i].id,need=partNeed(color,prior)
    $(keys[i]+'Value').textContent=finishes[color].name+(need>count?' · '+need:'')
   })
   for(const tile of row.children){
    const color=+tile.dataset.color,goal=partNeed(color,prior)
    tile.hidden=kindOf(finishes[color])!==kind
    tile.tabIndex=color===id||kindOf(finishes[id])!==kind?0:-1
    tile.setAttribute('aria-pressed',String(color===id))
    tile.dataset.locked=String(goal>count)
    tile.title=finishes[color].name+(finishes[color].effect?' · Animated':'')+(goal>count?' · '+goal+' kills':'')
    tile.setAttribute('aria-label',tile.title)
   }
   $('matchMetal').title='Apply '+finishes[id].name+' to every part'
   $('matchMetal').disabled=packParts(colors)===packParts(colors.map((c,i)=>tabs[i].hidden?none:colors[selected]))
   $('resetParts').disabled=!colors.some(p=>p.id)
   kindTabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===kind)))
   // Plain colors look the same at any size.
   const part=colors[selected],place=textured(id)
   for(const [slider,value,label] of [[size,(part.size-smallest+sizes.length)%sizes.length,sizes[part.size]+'×'],[turn,part.turn,part.turn*360/turns+'°']]){
    slider.disabled=!place;slider.value=place?value:slider===size?sizes.length-smallest:0
    slider.nextElementSibling.textContent=place?label:'–'
    slider.setAttribute('aria-valuetext',label)
   }
  }
  apply.disabled=locked||style===current()
  apply.textContent=locked?(partLock?'Parts locked':'Locked')+' · '+(required-count)+' more '+(required-count===1?'kill':'kills'):style===current()?status:inMatch&&!isModel()?'Next round':'Equip'
  note.textContent=inMatch?(queued?'Saved for next round.':'Weapon changes apply next round.')+' Picked-up weapons keep their finish.':lobbyNote
  if(hands)note.textContent='Unlock a finish on any weapon to wear it on both teams.'+(inMatch?' Changes apply next round.':'')
  preview??=viewer(guns,tex)
  if(isModel())outfit=pick*2+team
  $('gloveModel').hidden=!hands
  if(hands)$('gloveModelName').textContent=(outfit%2?'CT · ':'T · ')+models[outfit%2][outfit>>1]
  $('motionLabel').textContent=team<0?'Animate finishes':'Animate preview'
  if(hands){
   gloveGun??=gripWeapons.includes(code)?code:outfit%2?'m4a1':'ak47'
   $('gloveGunName').textContent=shop[gloveGun].name
  }
  suppressor.setAttribute('aria-pressed',String(silenced))
  suppressor.textContent=silenced?'Hide silencer':'Show silencer'
  preview.select(team,hands?gloveGun:team<0&&silenced?code+'_sil':code,style,data.glove||0,data.skins,outfit)
 }
 function show(){
  if(!data)return
  if(team<0){
   $('weaponTitle').textContent=shop[code]?.name||'Knife'
   typeTabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(types[i]===typeOf(code))))
   tiles.forEach((tile,i)=>{
    tile.hidden=typeOf(rack[i])!==typeOf(code)
    tile.tabIndex=i===weapon.selectedIndex?0:-1
    tile.setAttribute('aria-pressed',String(i===weapon.selectedIndex))
   })
  }
  pick=team<0?0:current()
  const ids=unpackParts(current())
  const base=code==='knife'?'Blade':shop[code]?.slot===1?'Slide':code==='m4a1'?'Receiver & grip':'Base'
  const labels=[base,...partNames(code)]
  $('partsEditor').dataset.count=labels.filter(Boolean).length
  selected=0
  colors=tabs.map((tab,i)=>{
   tab.hidden=!labels[i]
   $(keys[i]+'Name').textContent=labels[i]||''
   return labels[i]?ids[i]:none
  })
  kind=kindOf(finishes[colors[0].id])
  suppressor.hidden=team>=0||!hasSilencer(code)
  silenced=!suppressor.hidden&&!!ids[4].id
  grid.hidden=team<0
  partOptions.hidden=team>=0
  $('armory').querySelector('.profileNote').hidden=isModel()
  $('weaponChoice').hidden=team>=0
  $('motionChoice').hidden=false
  for(const b of $('styleTabs').children)b.setAttribute('aria-pressed',String(+b.dataset.side===team))
  grid.replaceChildren()
  const names=!isModel()?finishes.map(f=>f.name):models[team]
  const order=team<0?[]:!isModel()?finishOrder.toSorted((a,b)=>kindOf(finishes[a])-kindOf(finishes[b])):names.map((_,i)=>i)
  order.forEach(i=>{
   const title=names[i]
   const button=document.createElement('button'),status=document.createElement('span')
   button.dataset.id=i
   button.textContent=title
   if(!isModel()&&finishes[i].effect)button.className='animatedFinish'
   if(!isModel()&&finishes[i].metal)button.className="goldFinish"
   button.style.setProperty('--paint',!isModel()?finishes[i].paint:team?'#8ec5f7':'#ffb976')
   button.append(status)
   button.onclick=()=>{
    pick=i
    draw()
   }
   grid.append(button)
  })
  draw()
  // Keep the equipped tile visible when returning from another weapon.
  if(team<0){centerWeapon();requestAnimationFrame(centerWeapon)}
  grid.scrollTop=0
  revealPick()
 }
 $('prevGloveModel').onclick=()=>{outfit=(outfit+7)%8;draw()}
 $('nextGloveModel').onclick=()=>{outfit=(outfit+1)%8;draw()}
 for(const b of $('styleTabs').children)b.onclick=()=>{team=+b.dataset.side;show()}
 function cycleGrip(step){
  gloveGun=gripWeapons[(gripWeapons.indexOf(gloveGun)+gripWeapons.length+step)%gripWeapons.length]
  draw()
 }
 $('prevGloveGun').onclick=()=>cycleGrip(-1)
 $('nextGloveGun').onclick=()=>cycleGrip(1)
 weapon.onchange=()=>{code=weapon.value;gloveGun=null;show()}
 apply.onclick=()=>{
  if(team===2)send({glove:pick})
  else if(team>=0)send({team,model:pick})
  else if(requiredKills(selection(),data.legacyKills?.[code])<=(data.kills[code]||0))send({code,skin:selection()})
 }
 return {open(player){
  inMatch=!!player
  const side=player?.team??outfit%2
  outfit=2*(player?.model??data.models[side])+side
  if(player){
   team=-1
   const held=player.knife?'knife':player.loadout[player.weapon]
   code=weapons.includes(held)?held:player.loadout.find(id=>weapons.includes(id))||'knife'
   weapon.value=code
   gloveGun=null
  }
  show()
 },tick,startRound(skins,glove=0){
  activeGlove=glove
  active=skins
  if(inMatch&&$('panel').open&&!$('armory').hidden)draw()
 },receive(profile){
  data=profile
  $('openArmory').disabled=false
  if($('panel').open&&!$('armory').hidden)draw()
 }}
}
