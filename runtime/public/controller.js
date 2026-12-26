import {preferences} from './settings.js'
const $=id=>document.getElementById(id)
// Indices follow the standard browser mapping. Keep Start and menu
// navigation independent of the gameplay layout so settings stay reachable.
const buttons=['A / ✕','B / ○','X / □','Y / △','LB / L1','RB / R1','LT / L2','RT / R2','View / Share',null,'L3','R3','D-pad ↑','D-pad ↓','D-pad ←','D-pad →']
const defaults=['Space','KeyV','KeyR','KeyQ','walk','Digit4','Mouse2','Mouse0','Tab',null,'Digit3','KeyE','KeyB','Digit5','KeyG','KeyN']
const titles={
 Mouse0:'Fire / hold to prime',Mouse2:'Scope / alternate fire',walk:'Hold to walk',KeyV:'Hold to crouch',
 Space:'Jump',KeyE:'Use / hold to defuse',KeyR:'Reload',KeyQ:'Last item / spectate next',
 Digit3:'Knife',Digit4:'Cycle grenades',Digit5:'Equip bomb',KeyG:'Drop',
 KeyB:'Buy',Tab:'Scoreboard',KeyN:'Night vision'
}
function layout(reset){
 const storage='dust.pad.layout.v1',fields=new Map()
 let codes=defaults.slice()
 try{
  const saved=JSON.parse(preferences.getItem(storage))
  if(Array.isArray(saved)&&saved.length===defaults.length&&saved[9]===null&&
     defaults.every(code=>saved.includes(code)))codes=saved
 }catch{}
 const sticks=$('padSticks'),vertical=$('padY')
 function refresh(message){
  for(const [code,field] of fields)field.value=codes.indexOf(code)
  reset()
  try{
   preferences.setItem(storage,JSON.stringify(codes))
   preferences.setItem('dust.padSticks',sticks.value)
   preferences.setItem('dust.padY',vertical.value)
   $('padFeedback').textContent=message
  }catch{$('padFeedback').textContent='Changes apply to this session only.'}
 }
 for(const field of [sticks,vertical]){
  const saved=preferences.getItem('dust.'+field.id)
  if([...field.options].some(o=>o.value===saved))field.value=saved
  field.onchange=()=>refresh('Stick settings saved.')
 }
 for(const [code,title] of Object.entries(titles)){
  const label=document.createElement('label'),field=document.createElement('select')
  label.textContent=title
  field.id='padBind-'+code
  buttons.forEach((name,i)=>{
   if(!name)return
   const option=document.createElement('option')
   option.value=i;option.textContent=name;field.append(option)
  })
  field.value=codes.indexOf(code)
  field.onchange=()=>{
   const from=codes.indexOf(code),to=Number(field.value)
   if(from===to||!buttons[to])return
   const other=codes[to]
   codes[from]=other;codes[to]=code
   refresh(title+' → '+buttons[to]+' · '+titles[other]+' → '+buttons[from])
  }
  fields.set(code,field)
  label.append(field);$('padGuide').append(label)
 }
 $('padReset').onclick=()=>{
  codes=defaults.slice()
  sticks.value=vertical.value='normal'
  refresh('Default buttons and stick layout restored.')
 }
 return {
  code:i=>codes[i],
  hint:code=>buttons[codes.indexOf(code)],
  get swapped(){return sticks.value==='swap'},
  get inverted(){return vertical.value==='invert'}
 }
}
function stick(axes,i,dead,curve){
 const x=axes[i]||0,y=axes[i+1]||0,r=Math.hypot(x,y)
 if(r<=dead)return [0,0]
 const factor=((Math.min(1,r)-dead)/(1-dead))**curve/r
 return [x*factor,y*factor]
}
function navigate(index){
 const scope=document.querySelector('#admission[open]')||($('panel').open?$('panel'):$('lobby'))
 const items=[...scope.querySelectorAll('a[href],button:enabled,select:enabled,input:enabled,summary')].filter(el=>el.getClientRects().length)
 if(!items.length)return
 const at=items.indexOf(document.activeElement),el=items[at]
 if(index===0&&el){if(el.tagName!=='SELECT')el.click();return}
 const dir=index===12||index===14?-1:1
 if(el&&(index===14||index===15)){
  if(el.tagName==='SELECT'){
   el.selectedIndex=Math.min(el.length-1,Math.max(0,el.selectedIndex+dir))
   el.dispatchEvent(new Event('change'));return
  }
  if(el.type==='range'){
   el.stepUp(dir);el.dispatchEvent(new Event('input'));return
  }
 }
 const target=items[at<0?0:(at+dir+items.length)%items.length]
 target.focus();target.scrollIntoView({block:'nearest'})
}
export function controller({action,look,clear,context,menu}){
 const mode=$('padMode'),speed=$('padSpeed'),zone=$('padZone')
 let previous=0,last=0,device=null,blocked=false,scene='',using=false
 const bindings=layout(reset)
 const input={f:0,r:0,walk:false,poll,reset,hint:bindings.hint,get active(){return using}}
 function active(value){
  using=value
  document.body.classList.toggle('usingPad',value)
 }
 function reset(){
  input.f=input.r=previous=0;input.walk=false
  blocked=true
 }
 for(const field of [mode,speed,zone]){
  field.value=preferences.getItem('dust.'+field.id)||field.value
  field.oninput=()=>preferences.setItem('dust.'+field.id,field.value)
  field.onchange=()=>{
   field.oninput()
   if(field===mode){if(using)clear();active(false);reset()}
  }
 }
 function manual(){
  if(using&&mode.value==='auto'){clear();active(false)}
 }
 addEventListener('keydown',manual,true)
 addEventListener('pointerdown',manual,true)
 addEventListener('mousemove',e=>{if(document.pointerLockElement&&(e.movementX||e.movementY))manual()})
 function poll(now){
  const dt=Math.min(.05,(now-last)/1000);last=now
  let pads=[],status=''
  if(mode.value==='off')status='Controller disabled'
  else if(!navigator.getGamepads)status=isSecureContext?'Controller access unavailable':'Controller access unavailable here. Try HTTPS or localhost.'
  else try{pads=Array.from(navigator.getGamepads()).filter(p=>p?.connected)}catch{status='Controller access blocked by browser'}
  const pad=pads.find(p=>p.mapping==='standard'&&p.axes.length>=4)
  if(device!==(pad?.index??null)){
   if(using)clear()
   active(false);reset();device=pad?.index??null
  }
  status||=pad?'Connected · '+pad.id:pads.length?'Standard controller mapping required':'Press a controller button to connect'
  if($('padStatus').textContent!==status)$('padStatus').textContent=status
  if(!pad||document.hidden||!document.hasFocus()){reset();return}
  const current=context()
  if(scene!==current){reset();scene=current}
  let bits=0
  for(let i=0;i<16;i++)if(pad.buttons[i]?.pressed||pad.buttons[i]?.value>.45)bits|=1<<i
  if(blocked){blocked=!!bits;return}
  if(!current)return
  const dead=zone.value/100
  const moveAxis=bindings.swapped?2:0
  const [x,y]=stick(pad.axes,moveAxis,dead,1),[a,b]=stick(pad.axes,2-moveAxis,dead,1.7)
  const down=bits&~previous,up=previous&~bits
  previous=bits
  if(!using&&(down||mode.value==='pad'||current==='play'&&(x||y||a||b)))active(true)
  if(!using)return
  if((down&514)&&$('admission')?.open){$('admission').requestClose();return}
  if(down&512){menu();return}
  if(current!=='play'){
   if((down&2)&&current==='dialog')menu()
   else for(const i of [0,12,13,14,15])if(down&(1<<i)){navigate(i);break}
   return
  }
  input.walk=false
  input.f=-y;input.r=x
  if(a||b)look(a*dt*speed.value*.04,b*dt*speed.value*(bindings.inverted?-.032:.032))
  for(let i=0;i<buttons.length;i++){
   const code=bindings.code(i)
   if(!code)continue
   if(code==='walk'){input.walk=!!(bits&(1<<i));continue}
   if(up&(1<<i))action(code,false)
   if(down&(1<<i))action(code,true)
   if(blocked)return
  }
 }
 return input
}
