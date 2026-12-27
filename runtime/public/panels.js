import {preferences} from './settings.js'
import {shop,gunOf,price,unavailable,shotSpread} from './catalog.js'
const $=id=>document.getElementById(id)
const defaults={color:'#bfff61',length:7,gap:4,width:2,outline:1,alpha:100,dot:false,dynamic:true,response:100}
let style={...defaults}
try{Object.assign(style,JSON.parse(preferences.getItem('dust.reticle.v1')))}catch{}
function paint(canvas,spread,hit=false,scoped=false){
 const ctx=canvas.getContext('2d'),c=style
 ctx.clearRect(0,0,160,160)
 const gap=Math.min(68-c.length,Math.round(c.gap+(c.dynamic?spread*c.response/100:0)))
 const w=c.width,l=c.length
 function line(x,y,width,height){
  const o=c.outline
  if(o){ctx.fillStyle='#101419';ctx.fillRect(x-o,y-o,width+2*o,height+2*o)}
  ctx.fillStyle=c.color;ctx.fillRect(x,y,width,height)
 }
 ctx.save();ctx.translate(80,80);ctx.globalAlpha=c.alpha/100
 if(!scoped)for(let j=0;j<4;j++){line(-Math.floor(w/2),gap,w,l);ctx.rotate(Math.PI/2)}
 if(c.dot&&!scoped)line(-Math.floor(w/2),-Math.floor(w/2),w,w)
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
const fields={color:['Color'],dynamic:['Dynamic'],length:['Length',1,24],gap:['Gap',0,20],width:['Thickness',1,7],outline:['Outline',0,4],alpha:['Opacity',15,100],response:['Spread response',0,200],dot:['Center dot']}
function controls(){
 $('fields').replaceChildren()
 for(const [key,[name,min,max]] of Object.entries(fields)){
  const label=document.createElement('label'),input=document.createElement('input'),value=document.createElement('span')
  label.textContent=name
  input.type=key==='color'?'color':typeof style[key]==='boolean'?'checkbox':'range'
  input.id='s-'+key
  if(min!=null){input.min=min;input.max=max;value.textContent=style[key]}
  input.value=style[key];input.checked=!!style[key]
  input.oninput=()=>{
   style[key]=input.type==='checkbox'?input.checked:input.type==='color'?input.value:Number(input.value)
   if(min!=null)value.textContent=style[key]
   save()
  }
  label.append(input,value);$('fields').append(label)
 }
}
function save(){try{preferences.setItem('dust.reticle.v1',JSON.stringify(style))}catch{}}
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
 let mode='',lastAim=''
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
  dialog.scrollTop=0
  last='';feedback=''
  release()
  if(!dialog.open)dialog.showModal()
  if(mode==='armory')loadout.open(get())
  update()
 }
 dialog.oncancel=e=>{e.preventDefault();close()}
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
   return
  }
  command({buy:key,tx:++tx});close()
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
   if(key){buy(key);sub=false;last='';update()}
  }
  return true
 }
 function update(){
  if(mode==='custom'){
   paint($('preview'),$('tryMove').checked?5+4*Math.sin(performance.now()/260):0)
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
  for(const b of tabs)b.classList.toggle('selected',b.textContent===categories[category])
  $('items').replaceChildren()
  $('hint').textContent=sub?'Choose item   /   Backspace returns to categories':'Choose category   /   0 cancels'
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
   b.title=reason;b.disabled=!a.buy||!!reason
   b.onclick=()=>buy(item.id)
   const glyph=document.createElement('i')
   glyph.textContent=icons[key];glyph.setAttribute('aria-hidden','true')
   b.dataset.key=index+1
   b.append(glyph,info,cost);$('items').append(b)
  }
 }
 return {
  toggle,hotkey,section:()=>mode,close,active:()=>dialog.open,
  receipt(s){
   sfx(s.error?"click":"confirm");feedback=s.error||(shop[s.key]?'Purchased '+shop[s.key].name:'Loadout updated');expires=performance.now()+2200;last=''
  },
  // With a sniper rifle in hand there are no lines, only the mark of a hit.
  draw(a,hit,fov,scoped){
   const gun=gunOf(a,a.loadout[a.weapon])
   const radians=!gun||a.knife||a.c4||a.selected||a.throwDelay>24?0:shotSpread(a,gun,fov<74)
   const spread=Math.tan(radians)*innerHeight/(2*Math.tan(fov*Math.PI/360))
   const next=Math.round(style.gap+(style.dynamic?spread*style.response/100:0))+'-'+hit+scoped
   if(next===lastAim)return
   lastAim=next;paint($('aim'),spread,hit,scoped)
  },update
 }
}
