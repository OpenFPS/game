import {preferences} from './settings.js'
// Each finger owns one action until lift or cancellation, including outside its button.
export function touchControls(action,look,enabled){
 const layer=document.createElement('div')
 layer.id='touch'
 document.getElementById('hud').append(layer)
 const pad=document.createElement('div')
 pad.id='stick';pad.hidden=true;pad.innerHTML='<i></i>';layer.append(pad)
 const lower=document.createElement('div')
 lower.id='lowerButtons';layer.append(lower)
 const fingers=new Map(),buttons={}
 const controls={f:0,r:0,active:matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0&&!matchMedia('(hover:hover)').matches}
 function show(){
  controls.active=true
  document.body.classList.add('mobile')
 }
 if(controls.active)show()
 // On hybrid devices a layout change between touchstart and click can
 // retarget a tap on Loadout to the lobby background.
 document.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch'||controls.active)return
  if(e.target.closest('#lobby,#panel'))document.addEventListener('click',show,{once:true})
  else show()
 },true)
 for(const [name,text] of Object.entries({
  buy:'Buy',scores:'Score',audio:'Audio',settings:'Menu',walk:'Walk',duck:'Duck',
  jump:'Jump',fire:'Fire',alt:'Alt',reload:'Reload',use:'Use',swap:'Swap',knife:'Knife',cycle:'Gren',toss:'Throw',drop:'Drop',bomb:'C4',radio:'Radio'
 })){
  const b=buttons[name]=document.createElement('button')
  b.dataset.action=name;b.textContent=text
  const parent=['buy','scores','audio','settings'].includes(name)?layer:lower
  parent.append(b)
 }
 const radius=document.getElementById('stickRadius'),toggle=document.getElementById('toggleCrouch')
 radius.value=preferences.getItem('dust.radius')||42
 radius.oninput=()=>preferences.setItem('dust.radius',radius.value)
 toggle.checked=preferences.getItem('dust.duck')==='true'
 toggle.onchange=()=>preferences.setItem('dust.duck',toggle.checked)
 let duck=false,selected,layout,drag
 const bar=document.createElement('div')
 bar.id='layoutTools';bar.hidden=true
 bar.innerHTML='<button aria-label="Shrink">−</button><button aria-label="Enlarge">+</button><button>Reset</button><button>Done</button>'
 document.getElementById('hud').append(bar)
 const fixed=document.getElementById('fixedStick'),left=document.getElementById('leftHand')
 const scope=document.getElementById('holdScope'),auto=document.getElementById('autoShoot')
 let touchInput=false
 function manual(){touchInput=false}
 document.addEventListener('keydown',manual,true)
 document.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')manual()},true)
 document.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&(e.movementX||e.movementY))manual()},true)
 controls.autoShoot=()=>auto.checked&&touchInput&&controls.active&&!controls.editing&&
   (held('look')||held('move'))
 const layoutKey=()=>(innerWidth>=innerHeight?'dust.landscape':'dust.portrait')+(left.checked?'.left':'')
 let homeX=0,homeY=0
 function stickHome(){
  pad.hidden=!fixed.checked
  pad.firstChild.style.transform=''
  if(!fixed.checked)return
  const x=layout.stick?.x*innerWidth||Math.min(innerWidth*.21,112)
  const y=layout.stick?.y*innerHeight||Math.min(innerHeight*.65,innerHeight-202)
  const cx=Math.max(52,Math.min(innerWidth-52,x))
  homeX=left.checked?innerWidth-cx:cx
  homeY=Math.max(52,Math.min(innerHeight-52,y))
  pad.style.left=homeX+'px'
  pad.style.top=homeY+'px'
 }
 for(const field of [fixed,left,scope,auto]){
  field.checked=preferences.getItem('dust.'+field.id)==='true'
  field.onchange=()=>{
   preferences.setItem('dust.'+field.id,field.checked)
   reset();restore()
  }
 }
 function mirrored(name){return left.checked&&buttons[name].parentElement===lower}
 function apply(name){
  const b=buttons[name],pos=layout[name]
  if(!pos){b.removeAttribute('style');return}
  const size=Math.max(44,Math.min(90,pos.size))
  Object.assign(b.style,{width:size+'px',height:size+'px',right:'auto',bottom:'auto',
   left:Math.max(0,Math.min(innerWidth-size,pos.x*innerWidth-size/2))+'px',
   top:Math.max(0,Math.min(innerHeight-size,pos.y*innerHeight-size/2))+'px'})
 }
 function restore(){
  layout={}
  try{layout=JSON.parse(preferences.getItem(layoutKey())||'{}')||{}}catch{}
  lower.classList.toggle('mirror',left.checked)
  for(const name in buttons)apply(name)
  stickHome()
 }
 restore()
 function select(name){
  if(selected)buttons[selected].classList.remove('held')
  selected=name
  buttons[name].classList.add('held')
  const box=buttons[name].getBoundingClientRect()
  const x=(box.x+box.width/2)/innerWidth
  layout[name]??={x:mirrored(name)?1-x:x,y:(box.y+box.height/2)/innerHeight,size:box.width}
 }
 document.getElementById('layoutEdit').onclick=()=>{
  document.getElementById('dismiss').click()
  controls.editing=true;bar.hidden=false
  for(const b of Object.values(buttons))b.hidden=false
  select('fire')
 }
 function finish(){
  pad.classList.remove('dragging')
  drag=null;controls.editing=false;bar.hidden=true
  if(selected)buttons[selected].classList.remove('held')
  selected=null
 }
 bar.onpointerdown=e=>e.stopPropagation()
 const [smaller,larger,defaults,done]=bar.children
 smaller.onclick=larger.onclick=e=>{
  const pos=layout[selected]
  pos.size=Math.min(90,Math.max(44,pos.size+(e.target===larger?6:-6)))
  apply(selected)
 }
 defaults.onclick=()=>{layout={};stickHome();for(const name in buttons)apply(name);select('fire')}
 done.onclick=()=>{preferences.setItem(layoutKey(),JSON.stringify(layout));finish()}
 const held=name=>[...fingers.values()].some(f=>f.name===name)
 function release(id,cancelled=false){
  if(drag===id){drag=null;pad.classList.remove('dragging')}
  const finger=fingers.get(id)
  if(!finger)return
  fingers.delete(id)
  const {name}=finger
  if(name==='move'){
   stickHome();controls.r=controls.f=0
  }else if(buttons[name]&&!held(name)){
   if(name==='duck'&&toggle.checked)return
   buttons[name].classList.remove('held');action(name,false,cancelled)
  }
 }
 function reset(){
  for(const id of fingers.keys())release(id,true)
  if(duck){duck=false;buttons.duck.classList.remove('held');action('duck',false)}
  drag=null
 }
 layer.onpointerdown=e=>{
  if(!enabled())return
  e.preventDefault();e.stopPropagation()
  const x=e.clientX,y=e.clientY
  if(controls.editing){
   if(fixed.checked&&drag==null&&Math.hypot(x-homeX,y-homeY)<48){
    drag=e.pointerId;layer.setPointerCapture(drag)
    pad.classList.add('dragging')
    return
   }
   if(e.target.dataset.action&&drag==null){
    select(e.target.dataset.action);drag=e.pointerId;layer.setPointerCapture(drag)
   }
   return
  }
  const inPad=fixed.checked?Math.hypot(x-homeX,y-homeY)<=Math.max(56,+radius.value):(left.checked?innerWidth-x:x)<innerWidth*.42
  const name=e.target.dataset.action||(inPad&&!held('move')?'move':'look')
  touchInput=e.pointerType==='touch'
  fingers.set(e.pointerId,{name,x,y})
  layer.setPointerCapture(e.pointerId)
  if(name==='move'){
   if(fixed.checked){
    fingers.set(e.pointerId,{name,x:homeX,y:homeY})
    steer(x-homeX,y-homeY)
    return
   }
   pad.hidden=false;pad.style.left=x+'px';pad.style.top=y+'px'
   pad.firstChild.style.transform=''
  }else if(buttons[name]){
   if(name==='duck'&&toggle.checked){
    duck=!duck;buttons.duck.classList.toggle('held',duck);action(name,duck)
   }else{buttons[name].classList.add('held');action(name,true)}
  }
 }
 function steer(dx,dy){
   const distance=Math.hypot(dx,dy)
   const length=distance<3?Infinity:Math.max(Number(radius.value),distance)
   controls.r=dx/length;controls.f=-dy/length
   pad.firstChild.style.transform='translate('+controls.r*34+'px,'+(-controls.f*34)+'px)'
 }
 layer.onpointermove=e=>{
  if(controls.editing&&drag===e.pointerId){
   if(pad.classList.contains('dragging')){
    layout.stick={x:(left.checked?innerWidth-e.clientX:e.clientX)/innerWidth,y:e.clientY/innerHeight}
    stickHome();return
   }
   layout[selected].x=(mirrored(selected)?innerWidth-e.clientX:e.clientX)/innerWidth
   layout[selected].y=e.clientY/innerHeight
   apply(selected);return
  }
  const finger=fingers.get(e.pointerId)
  if(!finger)return
  const dx=e.clientX-finger.x,dy=e.clientY-finger.y
  if(finger.name==='move'){
   steer(dx,dy)
  }else if(finger.name==='look'||finger.name==='fire'){
   look(dx,dy);finger.x=e.clientX;finger.y=e.clientY
  }
 }
 layer.onpointerup=e=>release(e.pointerId)
 layer.onpointercancel=layer.onlostpointercapture=e=>release(e.pointerId,true)
 addEventListener('resize',()=>{reset();finish();restore()})
 document.addEventListener('visibilitychange',reset)
 return Object.assign(controls,{reset,buttons})
}
