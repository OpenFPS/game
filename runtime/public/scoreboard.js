const teams=['Terrorists','Counter-Terrorists']
const node=(tag,text,cls)=>{
 const el=document.createElement(tag)
 if(text!=null)el.textContent=text
 if(cls)el.className=cls
 return el
}
let last=''
export function scoreboard(board,s,id){
 const signature=JSON.stringify([s.round,s.score,s.names,s.human,id,s.players.map(a=>[a.hp,a.kills,a.deaths,a.cash])])
 if(last===signature)return
 last=signature
 const header=node('header')
 header.append(node('strong','DUST II'),node('span','BOMB DEFUSAL   /   ROUND '+s.round))
 board.replaceChildren(header)
 for(const side of [1,0]){
  const section=node('section',null,side?'blue':'gold')
  const roster=s.players.filter(a=>a.team===side).sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths||a.id-b.id)
  const line=node('div',null,'teamline'),badge=node('img')
  badge.src=side?'ct-logo.png':'tr-logo.png';badge.alt=''
  line.append(badge,node('strong',teams[side]),node('span',roster.filter(a=>a.hp).length+' / '+roster.length+' alive'),node('b',s.score[side]))
  const labels=node('div',null,'statline labels')
  for(const title of ['Player','Status','Cash','Kills','Deaths'])labels.append(node('span',title))
  section.append(line,labels)
  for(const a of roster){
   const row=node('div',null,'statline'+(a.id===id?' mine':'')+(a.hp?'':' dead'))
   const name=node('strong',s.names[a.id])
   if(!s.human[a.id])name.append(node('small','BOT'))
   else if(a.id===id)name.append(node('small','YOU'))
   const ally=s.players[id].team===side
   row.append(name,node('span',!a.hp?'Dead':ally?a.hp+' HP':'Alive'),node('span',ally?'$'+a.cash:'—'),node('b',a.kills),node('b',a.deaths))
   section.append(row)
  }
  board.append(section)
 }
}
