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
function write(node,f,names,personal,guns){
 const weapon=(guns?.[f.weapon]??shop[f.weapon])?.name||({knife:'Knife',fall:'Fall',c4:'C4'})[f.weapon]||f.weapon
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
 const {dealt,roundShots=0}=s.players[id]
 const key=JSON.stringify([s.round,s.result,recent,fatal,s.names,dealt,roundShots])
 if(key===feedKey)return
 feedKey=key
 const rows=Object.entries(dealt||{}).sort(([,a],[,b])=>b.damage-a.damage)
 const total=rows.reduce((sum,[,r])=>sum+r.damage,0)
 const recap=document.getElementById('recap')
 recap.classList.toggle('finished',!!s.result)
 const summary=['Damage dealt  '+total+' HP',roundShots+' shot'+(roundShots===1?'':'s')+' fired']
 if(s.result)summary.splice(1,0,'Taken  '+(100-s.players[id].hp)+' HP')
 recap.textContent=s.players[id].hp&&!s.result?'':summary.join('  ·  ')
 // One line for each enemy hit.
 if(recap.textContent)for(const [i,r] of rows){
  const line=document.createElement('div')
  const notes=[r.saved?r.saved+' HP saved by armor':'',r.through?r.through+' through cover':''].filter(Boolean).join('  ·  ')
  for(const text of [s.names[i],r.damage+' HP',r.hits+' hit'+(r.hits===1?'':'s'),notes]){
   const cell=document.createElement('span')
   cell.textContent=text
   line.append(cell)
  }
  recap.append(line)
 }
 feed.replaceChildren()
 for(const f of recent){
  const row=document.createElement('div')
  write(row,f,s.names,false,s.guns)
  feed.append(row)
 }
 if(fatal)write(death,fatal,s.names,true,s.guns)
 else death.textContent=''
}
let feedKey=''
