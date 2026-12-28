import {preferences} from './settings.js'
import {shop,gunOf,price,unavailable,shotSpread} from './catalog.js'
import {shapes,scopes,ranges,defaults} from './look.js'
const $=id=>document.getElementById(id)
let style={...defaults}
try{Object.assign(style,JSON.parse(preferences.getItem('dust.reticle.v1')))}catch{}
// What the scope should show. See scope.js.
export const scopeStyle=()=>style
function paint(canvas,spread,hit=false,scoped=false,c=style){
 const ctx=canvas.getContext('2d')
 ctx.clearRect(0,0,160,160)
 const gap=Math.min(68-c.length,Math.round(c.gap+(c.dynamic?spread*c.response/100:0)))
 const w=c.width,l=c.length
 function line(x,y,width,height){
  const o=c.outline
  if(o){ctx.fillStyle='#101419';ctx.fillRect(x-o,y-o,width+2*o,height+2*o)}
  ctx.fillStyle=c.color;ctx.fillRect(x,y,width,height)
 }
 ctx.save();ctx.translate(80,80);ctx.globalAlpha=c.alpha/100
 // The outline first, then the color, along the same path.
 function trace(path){
  ctx.lineJoin='miter';ctx.beginPath();path()
  if(c.outline){ctx.strokeStyle='#101419';ctx.lineWidth=w+2*c.outline;ctx.stroke()}
  ctx.strokeStyle=c.color;ctx.lineWidth=w;ctx.stroke()
 }
 const shape=c.shape,ring=shape==='circle'||shape==='ring'
 if(!scoped){
  if(ring)trace(()=>ctx.arc(0,0,gap+l,0,2*Math.PI))
  if(shape==='chevron'){
   // The tip is the aim. The arms part as the spread grows.
   const apart=Math.max(0,gap-c.gap)*.7,end=apart+l*1.3
   if(apart<1)trace(()=>{ctx.moveTo(-end,end);ctx.lineTo(0,0);ctx.lineTo(end,end)})
   else trace(()=>{ctx.moveTo(-end,end);ctx.lineTo(-apart,apart);ctx.moveTo(apart,apart);ctx.lineTo(end,end)})
  }else if(!ring&&shape!=='dot')for(let j=0;j<4;j++){
   if(!(shape==='tee'&&j===2))line(-Math.floor(w/2),gap,w,l)
   ctx.rotate(Math.PI/2)
  }
  const d=shape==='dot'?w+2:w
  if(c.dot||shape==='dot'||shape==='ring')line(-Math.floor(d/2),-Math.floor(d/2),d,d)
 }
 if(hit){
  ctx.rotate(Math.PI/4);ctx.globalAlpha=1
  for(let j=0;j<4;j++){
   ctx.fillStyle='#07121dea';ctx.fillRect(-2,7,4,12)
   ctx.fillStyle='white';ctx.fillRect(-1,8,2,10)
   ctx.rotate(Math.PI/2)
  }
 }
 ctx.restore()
}
// The same marks as in scope.js, small, for the settings.
function sampleScope(canvas){
 const ctx=canvas.getContext('2d'),{scope,scopeColor,scopeWidth}=style,own=scope==='weapon',R=70
 ctx.clearRect(0,0,160,160);ctx.save();ctx.translate(80,80)
 ctx.fillStyle='#b9a888';ctx.beginPath();ctx.arc(0,0,R,0,7);ctx.fill();ctx.clip()
 ctx.strokeStyle=ctx.fillStyle=own?'#090909':scopeColor;ctx.lineWidth=own?1:scopeWidth
 const go=(...points)=>{ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke()}
 const ring=r=>{ctx.beginPath();ctx.arc(0,0,r,0,7);ctx.stroke()},dot=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill()}
 if(['original','weapon','dots','ticks'].includes(scope)){go([-R,0],[R,0]);go([0,-R],[0,R])}
 if(own){ctx.lineWidth=3;go([-R,0],[-.42*R,0]);go([R,0],[.42*R,0]);go([0,-R],[0,-.42*R]);go([0,R],[0,.42*R])}
 if(scope==='dots')for(let k=1;k<6;k++)for(const s of [-k,k]){dot(s*.1*R,0,1.4);dot(0,s*.1*R,1.4)}
 if(scope==='ticks')for(let k=1;k<8;k++)for(const s of [-k,k]){const h=k%5?2:4;go([s*.08*R,-h],[s*.08*R,h]);go([-h,s*.08*R],[h,s*.08*R])}
 if(scope==='circle'){ring(.17*R);dot(0,0,1.6+scopeWidth/2)}
 if(scope==='ring'){ring(.12*R);dot(0,0,1.6+scopeWidth/2)}
 if(scope==='dot')dot(0,0,1.5+scopeWidth/2)
 if(scope==='chevron')go([-.1*R,.1*R],[0,0],[.1*R,.1*R])
 ctx.restore();ctx.strokeStyle='#14181b';ctx.lineWidth=7;ctx.beginPath();ctx.arc(80,80,R+3,0,7);ctx.stroke()
}
const scopeFields=['scope','scopeColor','scopeWidth']
const fields={shape:['Shape',shapes],color:['Color'],dynamic:['Dynamic'],length:['Length'],gap:['Gap'],width:['Thickness'],outline:['Outline'],alpha:['Opacity'],response:['Spread response'],dot:['Center dot'],scope:['Reticle',scopes],scopeColor:['Color'],scopeWidth:['Thickness']}
function controls(){
 $('fields').replaceChildren();$('scopeFields').replaceChildren()
 if(!Object.hasOwn(shapes,style.shape))style.shape=defaults.shape
 if(!Object.hasOwn(scopes,style.scope))style.scope=defaults.scope
 for(const [key,[name,choices]] of Object.entries(fields)){
  const [min,max]=ranges[key]||[],label=document.createElement('label'),input=document.createElement(choices?'select':'input'),value=document.createElement('span')
  label.textContent=name
  if(choices)for(const [id,title] of Object.entries(choices))input.add(new Option(title,id))
  else input.type=/color/i.test(key)?'color':typeof style[key]==='boolean'?'checkbox':'range'
  input.id='s-'+key
  if(max){input.min=min;input.max=max;value.textContent=style[key]}
  input.value=style[key];input.checked=!!style[key]
  input.oninput=()=>{
   style[key]=input.type==='checkbox'?input.checked:input.type==='color'?input.value:choices?input.value:Number(input.value)
   if(max)value.textContent=style[key]
   save()
  }
  label.append(input,value);$(scopeFields.includes(key)?'scopeFields':'fields').append(label)
 }
}
let told=()=>{}
export const onLook=listen=>told=listen
function save(){
 try{preferences.setItem('dust.reticle.v1',JSON.stringify(style))}catch{}
 told()
}
controls()
$('defaults').onclick=()=>{style={...defaults};controls();save()}
// Accelerator order from the pack's cstrike_english.txt and Buy*.res.
const categories=['Pistols','Shotguns','SMGs','Rifles','Machine guns','Equipment','Primary ammo','Pistol ammo','Grenades']
export const icons={knife:'J',c4:'\\',glock18:'C',usp:'A',p228:'Y',deagle:'F',fiveseven:'U',elite:'S',m3super90:'K',xm1014:']',tmp:'D',mac10:'L',mp5:'X',ump45:'Q',p90:'M',galil:'V',ak47:'B',scout:'N',sg552:'[',awp:'R',g3sg1:'I',famas:'T',m4a1:'W',aug:'E',sg550:'O',m249para:'Z',vest:'t',helmet:'u',kit:'v',nv:'s',flash:'G',he:'H',smoke:'P'}
export function slots(team){
 return [
  ['glock18','usp','p228','deagle',team?'fiveseven':'elite'],
  ['m3super90','xm1014'],[team?'tmp':'mac10','mp5','ump45','p90'],
  team?['famas','scout','m4a1','aug','sg550','awp']:['galil','ak47','scout','sg552','awp','g3sg1'],
  ['m249para'],['vest','helmet','flash','he','smoke',...(team?['kit']:[]),'nv'],
  ['primary'],['secondary'],['flash','he','smoke']
 ]
}
let category=3,sub=false,last='',tx=0,feedback='',expires=0
export function panels(get,command,release,resume,sfx,loadout){
 const dialog=$('panel')
 $('lobbyPad').disabled=$('controls').disabled=$('mix').disabled=$('customize').disabled=false
 let mode='',lastAim='',lastLook
 function close(){
  if(!dialog.open)return
  dialog.close();mode='';lastAim='';resume()
 }
 function toggle(section){
  if(dialog.open&&mode===section)return close()
  if(section==='buy'&&!get())return
  category=3;sub=false;mode=section;sfx('click')
  $('armory').hidden=mode!=='armory'
  $('padPanel').hidden=mode!=='pad'
  $('store').hidden=mode!=='buy';$('reticle').hidden=mode!=='custom'
  $('soundpanel').hidden=mode!=='audio'
  $('keypanel').hidden=mode!=='keys';$('pauseMenu').hidden=mode!=='pause'
  $('caption').dataset.mode=mode
  $('caption').textContent={armory:'Loadout',pad:'Controller',buy:'Buy menu',custom:'Aim & display',audio:'Audio',keys:'Controls',pause:'Match menu'}[mode]
  last='';feedback=''
  release()
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0 // Only an open dialog can scroll.
  if(mode==='armory')loadout.open(get())
  update()
 }
 dialog.oncancel=e=>{e.preventDefault();close()}
 // Clicking beside the menu closes it. The press has to start there too, so that dragging a slider
 // past the edge, or the tap that opened the menu, does not.
 let pressed=false
 const beside=e=>{
  const r=dialog.getBoundingClientRect()
  return e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)
 }
 window.addEventListener('pointerdown',e=>{pressed=dialog.open&&beside(e)},true)
 dialog.addEventListener('click',e=>{if(pressed&&beside(e))close();pressed=false})
 for(const id of ['auto','rebuy'])$(id).onclick=()=>buy(id)
 $('dismiss').onclick=close
 $('controls').onclick=()=>toggle('keys')
 for(const b of document.querySelectorAll('[data-open]'))b.onclick=()=>toggle(b.dataset.open)
 $('resume').onclick=close
 $('leave').onclick=()=>location.reload()
 $('mix').onclick=()=>toggle('audio')
 $('customize').onclick=()=>toggle('custom')
 function choose(index){
  if(index===6||index===7){buy(index===6?'primary':'secondary');return}
  category=index;sub=true;last='';sfx('select');update()
 }
 function buy(key){
  const a=get()
  if(!a?.buy||shop[key]&&unavailable(a,gunOf(a,key))){
   feedback=a?.buy?unavailable(a,gunOf(a,key)):'Buying unavailable'
   expires=performance.now()+1200
   return false
  }
  command({buy:key,tx:++tx});close()
  return true
 }
 categories.forEach((group,i)=>{
  const b=document.createElement('button')
  b.dataset.icon=[icons.usp,icons.m3super90,icons.mp5,icons.ak47,icons.m249para,icons.helmet,'','',icons.he][i]
  b.textContent=group;b.dataset.key=i+1;b.onclick=()=>choose(i)
  $('categories').append(b)
 })
 function hotkey(e){
  if(!get()||dialog.open&&mode!=='buy')return false
  const k=e.code
  const quick={F1:'auto',F2:'rebuy',Comma:'primary',Period:'secondary'}[k]
  if(quick){if(!e.repeat)buy(quick);return true}
  if(k==='KeyO'){
   if(!e.repeat){if(!dialog.open)toggle('buy');choose(5)}
   return true
  }
  if(!dialog.open||mode!=='buy')return false
  if(e.repeat)return true
  if(k==='KeyA'||k==='KeyR'){buy(k==='KeyA'?'auto':'rebuy');return true}
  if(k==='Backspace'){sub=false;last='';update();return true}
  const n=/^(Digit|Numpad)([0-9])$/.exec(k)
  if(!n)return false
  const i=Number(n[2])-1
  if(i<0)close()
  else if(!sub)choose(i)
  else{
   const key=slots(get().team)[category][i]
   // One that is refused leaves the list open, so that the next number still means what it says there.
   if(key&&buy(key))sub=false
   last='';update()
  }
  return true
 }
 function update(){
  if(mode==='custom'){
   paint($('preview'),$('tryMove').checked?5+4*Math.sin(performance.now()/260):0)
   sampleScope($('scopePreview'))
   return
  }
  const a=get()
  if(!a||mode!=='buy')return
  const receipt=performance.now()<expires?feedback:''
  if($('receipt').textContent!==receipt)$('receipt').textContent=receipt
  const remaining=!a.hp?'Eliminated':a.buy?'Buy time · '+a.buy+'s':'Purchases require spawn and active buy time'
  if($('remaining').textContent!==remaining)$('remaining').textContent=remaining
  const signature=JSON.stringify([sub,category,a.cash,a.team,!!a.hp,!!a.buy,a.loadout,a.armor,a.helmet,a.nv,a.grenades,a.kit,a.reserve,a.spare,a.weapon,a.rebuy])
  if(last===signature)return
  last=signature
  $('auto').disabled=!a.buy
  $('rebuy').disabled=!a.buy||!a.rebuy.length
  $('money').textContent='$'+a.cash.toLocaleString('en-US')
  $('equipped').textContent=[gunOf(a,a.loadout[0])?.name||'No primary',gunOf(a,a.loadout[1])?.name||'No sidearm',a.armor+' armor',a.helmet?'Helmet':'',a.kit?'Kit':'',a.nv?'NV':''].filter(Boolean).join('   /   ')
  const tabs=$('categories').children
  tabs[3].dataset.icon=a.team?icons.m4a1:icons.ak47
  tabs[6].dataset.icon=icons[a.loadout[0]]||tabs[3].dataset.icon
  tabs[7].dataset.icon=icons[a.loadout[1]]||icons.usp
  // Numbers stand only beside what they choose now: a category first, then one of its items.
  for(const [i,b] of [...tabs].entries()){
   b.classList.toggle('selected',sub&&i===category)
   if(sub)delete b.dataset.key
   else b.dataset.key=i+1
  }
  $('items').replaceChildren()
  $('hint').textContent=sub?'Press a number to buy. Backspace goes back to the categories.':'Press a number to choose a category. 0 closes the menu.'
  const list=slots(a.team)[category]
  for(const [index,key] of list.entries()){
   const item=gunOf(a,key)
   const b=document.createElement('button'),info=document.createElement('span'),cost=document.createElement('strong'),desc=document.createElement('em')
   const reason=unavailable(a,item)
   b.dataset.item=item.id
   info.textContent=item.name
   desc.textContent=item.description||item.cap+' rounds  ·  '+item.damage+(item.pellets>1?' × '+item.pellets:'')+' damage'
   if(item.group==='Grenades')desc.textContent+='  ·  '+a.grenades[item.id]+' held'
   info.append(desc)
   cost.textContent=reason&&reason!=='Not enough cash'?reason:'$'+price(a,item)
   b.classList.toggle('costly',reason==='Not enough cash')
   b.title=reason;b.disabled=!a.buy||!!reason
   b.onclick=()=>buy(item.id)
   const glyph=document.createElement('i')
   glyph.textContent=icons[key];glyph.setAttribute('aria-hidden','true')
   if(sub)b.dataset.key=index+1
   b.append(glyph,info,cost);$('items').append(b)
  }
 }
 return {
  toggle,hotkey,section:()=>mode,close,active:()=>dialog.open,
  receipt(s){
   sfx(s.error?"click":"confirm");feedback=s.error||(shop[s.key]?'Purchased '+shop[s.key].name:'Loadout updated');expires=performance.now()+2200;last=''
  },
  // With a sniper rifle in hand there are no lines, only the mark of a hit.
  draw(a,hit,fov,scoped,look){
   const gun=gunOf(a,a.loadout[a.weapon])
   const radians=!gun||a.knife||a.c4||a.selected||a.throwDelay>24?0:shotSpread(a,gun,fov<74)
   const spread=Math.tan(radians)*innerHeight/(2*Math.tan(fov*Math.PI/360))
   const next=Math.round(look.gap+(look.dynamic?spread*look.response/100:0))+'-'+hit+scoped
   if(next===lastAim&&look===lastLook)return
   lastAim=next;lastLook=look;paint($('aim'),spread,hit,scoped,look)
  },update
 }
}
