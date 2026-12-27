// What a mod may put on the screen: a few lines of text and bars, drawn by the game. Never markup,
// links, pictures or anything to click. Hosts clean the list, and browsers do it again, because in
// a friends room the host is somebody else's browser.
const most=16,all=64,within=(v,low,high,or)=>Number.isFinite(v)?Math.min(high,Math.max(low,v)):or
export function cleanHud(list){
 if(!Array.isArray(list))return []
 const out=[]
 for(const item of list.slice(0,all)){
  if(!item||typeof item!=='object')continue
  const {text,bar,at,x,y,size,color,align,team,player}=item,o={}
  if(typeof text==='string')o.text=text.slice(0,80).replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g,' ')
  if(Number.isFinite(bar))o.bar=within(bar,0,1)
  if(o.text===undefined&&o.bar===undefined)continue
  // On a spot in the map, or in percent of the screen.
  if(Array.isArray(at)&&at.length===3&&at.every(v=>Number.isFinite(v)&&Math.abs(v)<=16000))o.at=[...at]
  else{o.x=within(x,2,98,50);o.y=within(y,4,96,12)}
  if(['small','large'].includes(size))o.size=size
  if(typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color))o.color=color
  if(['left','right'].includes(align))o.align=align
  if(team===0||team===1)o.team=team
  if(Number.isInteger(player)&&player>=0&&player<64)o.player=player
  out.push(o)
 }
 return out
}
// Mods never learn names. They write {3} for player 3, and the browser fills it in.
export const named=(text,names)=>text?.replace(/\{(\d{1,2})\}/g,(all,n)=>names?.[n]??all)
// `project` turns a spot in the map into percent of the screen, or null when it is not in view.
export function hudLayer(root,project){
 const layer=document.createElement('div'),rows=[]
 layer.id='modHud';layer.setAttribute('aria-hidden','true')
 root.append(layer)
 let last
 return (list,team,id,names)=>{
  if(!list&&!last)return
  last=list
  const items=cleanHud(list).filter(o=>(o.team===undefined||o.team===team)&&(o.player===undefined||o.player===id)).slice(0,most)
  for(const o of items)if(o.text)o.text=named(o.text,names)
  while(rows.length<items.length){
   const row=document.createElement('div'),text=document.createElement('span'),bar=document.createElement('i'),fill=document.createElement('b')
   bar.append(fill);row.append(text,bar);layer.append(row);rows.push({row,text,bar,fill})
  }
  for(const [k,{row,text,bar,fill}] of rows.entries()){
   const o=items[k],spot=o&&(o.at?project(o.at):[o.x,o.y])
   row.hidden=!spot
   if(!spot)continue
   if(text.textContent!==(o.text??''))text.textContent=o.text??''
   bar.hidden=o.bar===undefined
   fill.style.width=100*(o.bar??0)+'%'
   row.className=(o.size??'')+' '+(o.align??'')
   row.style.left=spot[0]+'%';row.style.top=spot[1]+'%';row.style.color=o.color??''
  }
 }
}
