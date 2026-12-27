import {shop} from './catalog.js'

// Community scripts/mod_textures.txt, CSTypeDeath. Use CSS content so
// copied and spoken notices keep their readable weapon and cause labels.
const glyphs={ak47:'b',aug:'e',awp:'r',deagle:'f',elite:'s',famas:'t',fiveseven:'u',
 g3sg1:'i',galil:'v',glock18:'c',he:'h',knife:'j',m249para:'z',m3super90:'k',
 m4a1:'w',mac10:'l',mp5:'x',p228:'y',p90:'m',scout:'n',sg552:'A',sg550:'o',
 tmp:'d',ump45:'q',usp:'a',xm1014:'B',fall:'C'}
function icon(node,glyph,label){
 const mark=document.createElement('i')
 mark.className=glyph?'killIcon':'penetrated'
 if(glyph)mark.dataset.glyph=glyph
 mark.title=label
 mark.setAttribute('role','img')
 mark.setAttribute('aria-label',label)
 if(node.id!=='death'){
  const text=document.createElement('span')
  text.textContent=' '+label+' '
  mark.append(text)
 }
 node.append(mark)
}
const gunName=(code,guns)=>(guns?.[code]??shop[code])?.name||({knife:'Knife',fall:'Fall',c4:'C4'})[code]||code
// A heading with the total, then one line for each opponent.
function table(box,title,rows,note=''){
 const part=document.createElement('section'),head=document.createElement('b')
 head.textContent=[title+'  '+rows.reduce((sum,r)=>sum+parseInt(r[1]),0)+' HP',note].filter(Boolean).join('  ·  ')
 part.append(head)
 for(const row of rows){
  const line=document.createElement('div')
  for(const text of row){
   const cell=document.createElement('span')
   cell.textContent=Array.isArray(text)?text.filter(Boolean).join('  ·  '):text
   line.append(cell)
  }
  part.append(line)
 }
 box.append(part)
}
function write(node,f,names,personal,guns){
 const weapon=gunName(f.weapon,guns)
 const self=f.from===f.to||f.weapon==='fall'
 if(personal){
  node.textContent=f.weapon==='fall'?'You fell to your death':f.weapon==='c4'?'Killed by the bomb':self?'Killed by your own '+weapon:'Killed by '+names[f.from]+'  ·  '+weapon
 }else if(!self)node.append(names[f.from])

 if(glyphs[f.weapon])icon(node,glyphs[f.weapon],weapon)
 else if(!personal)node.append(weapon)
 if(f.through)icon(node,null,'Through cover')
 if(f.head){
  icon(node,'D','Headshot')
  if(personal){
   const badge=document.createElement('strong')
   badge.textContent='Headshot'
   node.append(badge)
  }
 }
 if(!personal)node.append(names[f.to])
}
export function updateDeaths(s,id){
 const feed=document.getElementById('feed'),death=document.getElementById('death')
 // Packets are self-contained. A dropped packet must not lose the fatal event.
 const recent=s.feed.filter(f=>s.frame-f.frame<320)
 const fatal=!s.players[id].hp&&s.feed.findLast(f=>f.to===id)
 const {dealt,taken,roundShots=0}=s.players[id],names=[...s.names]
 for(const h of s.hostages||[])names[h.id]='Hostage'
 const key=JSON.stringify([s.round,s.result,recent,fatal,s.names,dealt,taken,roundShots])
 if(key===feedKey)return
 feedKey=key
 const recap=document.getElementById('recap')
 recap.classList.toggle('finished',!!s.result)
 recap.replaceChildren()
 if(!s.players[id].hp||s.result){
  // Who and what cost you your health, the killer first. Then what you did to them.
  const last=fatal&&(fatal.weapon==='c4'||fatal.weapon==='fall'?fatal.weapon:String(fatal.from))
  const who=source=>source==='c4'?'Bomb':source==='fall'?'Fall':+source===id?'Yourself':s.names[source]
  const count=(n,word)=>n+' '+word+(n===1?'':'s')
  table(recap,'Damage taken',Object.entries(taken||{}).sort(([i,a],[j,b])=>(j===last)-(i===last)||b.damage-a.damage)
   .map(([source,r])=>[who(source),r.damage+' HP',isNaN(source)?'':count(r.hits,'hit'),
    [isNaN(source)?'':r.weapons.map(k=>gunName(k,s.guns)).join(', '),r.head?count(r.head,'headshot'):'',r.through?r.through+' through cover':'']]))
  table(recap,'Damage dealt',Object.entries(dealt||{}).sort(([,a],[,b])=>b.damage-a.damage)
   .map(([i,r])=>[s.names[i],r.damage+' HP',count(r.hits,'hit'),
    [r.saved?r.saved+' HP saved by armor':'',r.through?r.through+' through cover':'']]),count(roundShots,'shot')+' fired')
 }
 feed.replaceChildren()
 for(const f of recent){
  const row=document.createElement('div')
  write(row,f,names,false,s.guns)
  feed.append(row)
 }
 if(fatal)write(death,fatal,s.names,true,s.guns)
 else death.textContent=''
}
let feedKey=''
