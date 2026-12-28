import {mapInfo} from './maps.js'
import {preferences} from './settings.js'
// Logical codes are the original default actions. Touch sends logical codes
// directly, so a desktop remap cannot change a touch button's meaning.
const groups={
 Movement:{
  KeyW:'Forward',KeyS:'Back',KeyA:'Strafe left',KeyD:'Strafe right',
  Space:'Jump',KeyY:'Crouch jump',ShiftLeft:'Walk',ControlLeft:'Crouch',KeyV:'Alternate crouch',
  ShiftRight:'Alternate walk',ControlRight:'Alternate Ctrl crouch',
  ArrowLeft:'Look left',ArrowRight:'Look right',ArrowUp:'Look up',ArrowDown:'Look down'
 },
 Combat:{
  Mouse0:'Fire',Mouse2:'Secondary fire',KeyR:'Reload',KeyE:'Use / pick up',
  Digit1:'Primary',Digit2:'Sidearm',Digit3:'Knife',Digit4:'Equip / cycle grenades',Digit5:'C4',
  KeyQ:'Last item / spectate',KeyG:'Drop',KeyH:'Throw',KeyN:'Night vision',
  WheelUp:'Previous slot',WheelDown:'Next slot'
 },
 Match:{
  Enter:'Chat',KeyU:'Team chat',KeyB:'Buy menu',KeyO:'Equipment',F1:'Auto-buy',F2:'Rebuy',Comma:'Primary ammo',Period:'Sidearm ammo',
  KeyZ:'Radio commands',KeyX:'Group orders',KeyC:'Radio reports',KeyT:'Quick radio',Tab:'Scores',Backquote:'Menu',KeyF:'Fullscreen',KeyM:'Mute',KeyJ:'Audio',KeyK:'Aim settings',KeyL:'Leave when unlocked'
 }
}
const actions=Object.assign({},...Object.values(groups))
const defaults=Object.fromEntries(Object.keys(actions).map(k=>[k,k]))
const names={Mouse0:'Left click',Mouse1:'Middle click',Mouse2:'Right click',Mouse3:'Mouse 4',Mouse4:'Mouse 5',
 WheelUp:'Wheel up',WheelDown:'Wheel down',ShiftLeft:'Shift',ControlLeft:'Ctrl',ShiftRight:'Right Shift',ControlRight:'Right Ctrl',
 Comma:',',Period:'.',Backquote:'`',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'}
const pretty=code=>names[code]||code.replace(/^(Key|Digit)/,'')
const valid=code=>typeof code==='string'&&/^[a-zA-Z][a-zA-Z0-9]{0,25}$/.test(code)&&!/^($|Unidentified|Escape|Meta|CapsLock|F1[12]$)/.test(code)
const $=id=>document.getElementById(id)
export function bindings(){
 const storage='dust.bindings.v1'
 let map={...defaults},reverse,waiting=null,tab='Movement'
 try{
  const saved=JSON.parse(preferences.getItem(storage))
  if(saved&&!saved.KeyK){
   saved.KeyK=saved.KeyC
   delete saved.KeyC
   const used=new Set(Object.values(saved))
   for(const action of ['KeyC','KeyX','KeyT']){
    saved[action]=[action,'KeyK','KeyX','KeyT','KeyC','KeyU','KeyY','KeyI','KeyP'].find(k=>!used.has(k))
    used.add(saved[action])
   }
  }
  if(saved&&!saved.KeyY){
   const used=new Set(Object.values(saved))
   saved.KeyY=['KeyY',...Object.keys(defaults)].find(k=>!used.has(k))
  }
  if(saved)for(const key of ['Enter','KeyU']){
   if(!saved[key])saved[key]=[key,'KeyI','KeyP','KeyJ',...Object.keys(defaults)].find(k=>!Object.values(saved).includes(k))
  }
  // Added later: whoever uses that key for something else gets a free one.
  if(saved&&!saved.Backquote){
   const used=new Set(Object.values(saved))
   saved.Backquote=['Backquote','KeyP','KeyI',...Object.keys(defaults)].find(k=>!used.has(k))
  }
  if(saved&&Object.keys(defaults).every(k=>valid(saved[k]))&&
     new Set(Object.keys(defaults).map(k=>saved[k])).size===Object.keys(defaults).length){
   for(const k in defaults)map[k]=saved[k]
  }else if(preferences.getItem('dust.legacyThrow')==='true'){
   map.KeyG='KeyH';map.KeyH='KeyG'
  }
 }catch{}
 const label=k=>pretty(map[k])
 // Each key and its action stay on one line together.
 const keycaps=(box,list)=>box.replaceChildren(...list.map(([codes,title])=>{
  const pair=document.createElement('span')
  for(const code of codes){const cap=document.createElement('kbd');cap.textContent=label(code);pair.append(cap)}
  pair.append(' '+title)
  return pair
 }))
 function refresh(){
  reverse=new Map(Object.entries(map).map(([k,v])=>[v,k]))
  const key=label
  keycaps($('helpKeys'),[[['KeyW','KeyA','KeyS','KeyD'],'Move'],[['Space'],'Jump'],[['KeyY'],'Crouch jump'],[['ShiftLeft'],'Walk'],[['ControlLeft','KeyV'],'Crouch'],[['KeyR'],'Reload'],[['KeyB'],'Buy'],[['Backquote'],'Menu'],[['KeyQ'],'Last item'],[['KeyE'],mapInfo.goal==='Hostage rescue'?'Lead a hostage':'Hold to plant or defuse'],[['Tab'],'Scores'],[['KeyZ','KeyX','KeyC'],'Radio'],[['Enter'],'Chat'],[['KeyU'],'Team chat'],[['KeyK'],'Aim settings'],[['KeyF'],'Fullscreen']])
  keycaps($('shopKeys'),['Digit1','Digit2','Digit3','Digit4','Digit5','KeyG','KeyH','KeyN'].map(k=>[[k],actions[k]]))
  $('auto').firstElementChild.textContent='A / '+key('F1')+'　'
  $('rebuy').firstElementChild.textContent='R / '+key('F2')+'　'
  $('audioKeys').textContent=key('KeyM')+' mutes audio during play. Press '+key('KeyJ')+' to reopen these controls.'
 }
 const prompt='Select an action, then press a key or mouse button. Conflicting bindings swap.'
 function render(note=prompt){
  $('bindStatus').textContent=note
  for(const b of $('bindTabs').children)b.classList.toggle('selected',b.textContent===tab)
  $('bindRows').replaceChildren()
  for(const [id,title] of Object.entries(groups[tab])){
   const b=document.createElement('button'),key=document.createElement('kbd')
   b.dataset.bind=id;b.classList.toggle('listening',id===waiting)
   key.textContent=id===waiting?'Press key…':label(id)
   b.append(title,key)
   b.onclick=()=>{
    waiting=id
    render('Binding '+title+'  ·  Press a key, click or scroll. Escape cancels.')
   }
   $('bindRows').append(b)
  }
 }
 function cancel(){
  if(waiting){waiting=null;render()}
 }
 function assign(code){
  if(!waiting)return false
  if(code==='Escape'){cancel();return true}
  if(!valid(code)){render('That key is reserved. Choose another key or press Escape.');return true}
  const previous=reverse.get(code),action=waiting
  if(previous)map[previous]=map[action]
  map[action]=code;waiting=null
  preferences.setItem(storage,JSON.stringify(map))
  refresh()
  render(actions[action]+'  ·  '+label(action)+(previous&&previous!==action?'     /     '+actions[previous]+'  ·  '+label(previous):''))
  return true
 }
 for(const name in groups){
  const b=document.createElement('button')
  b.textContent=name;b.onclick=()=>{waiting=null;tab=name;render()}
  $('bindTabs').append(b)
 }
 $('bindReset').onclick=()=>{
  map={...defaults};waiting=null
  preferences.setItem(storage,JSON.stringify(map))
  refresh();render('Default bindings restored.')
 }
 window.addEventListener('blur',cancel)
 refresh();render()
 return {label,resolve:physical=>reverse.get(physical),assign,cancel,
  listening:()=>!!waiting,keyboard:()=>[...reverse.keys()].filter(k=>!/^Mouse|^Wheel/.test(k))}
}
