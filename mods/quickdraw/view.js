// Thin browser extension. The engine owns the scene, camera, hands and input.
import * as T from './three.module.min.js'
const $=id=>document.getElementById(id)
export function createRange(scene,join,{title,goal,distances=[]}){
  document.title=title+' · Dust II'
  const css=document.createElement('style')
  css.textContent=`
    #teamChoices,#openArmory,#lobby #size,#lobby #helpKeys,#hud :is(#objective,#radar,#status,#gear,#task,#recap){display:none!important}
    #lobby main h1{font:bold clamp(34px,8vw,58px)/1 Arial;letter-spacing:-.07em;color:white}
    #rangeJoin{display:flex;align-items:center;justify-content:space-between;background:#f4c374;border-radius:5px}
    #kind{color:#f4c374}
    #rangeHud{position:absolute;top:4%;left:50%;transform:translateX(-50%);text-align:center;white-space:nowrap;color:white;padding:9px 22px;border-radius:4px;font:700 15px Arial}
    #rangeHud b{color:#f4c374;font-size:19px}
    #rangeHud div{font-size:11px;letter-spacing:1.2px;margin-top:5px;color:#e2eaf0}
    #rangeBoard{position:absolute;top:17%;left:50%;transform:translateX(-50%);background:#242d23ec;width:min(390px,90%);padding:18px;color:white}
    #rangeBoard div{padding:6px 4px;border-bottom:1px solid #ffffff22;display:flex;justify-content:space-between}
    #rangeBoard .mine{color:#f4c374}
    #rangeBoard.finished{top:16%;width:min(550px,94%);border-radius:8px;max-height:65vh;overflow:auto;pointer-events:auto}
    #rangeBoard .summary{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:12px 0}
    #rangeBoard .summary span{background:#394436;padding:10px;border-radius:4px;color:#d9dfcc;font:12px Arial}
    #rangeBoard .summary b{display:block;color:#f4c374;font-size:21px;margin-bottom:4px}
    #rangeBoard small{font:12px Arial;color:#c8d7da;letter-spacing:0}
    @media(max-height:500px),(max-width:480px){#rangeBoard .summary span{padding:5px;font-size:10px}#rangeBoard .summary b{font-size:15px}}
    @media(max-height:500px){#rangeHud{top:2%;padding:3px 10px}#rangeHud div{font-size:9px}#rangeBoard{font-size:12px;padding:6px}#rangeBoard div{padding:3px}}
  `
  document.head.append(css)
  $('size').parentElement.style.display='none'
  document.querySelector('#lobby h1').textContent=title.toUpperCase()
  const play=$('rangeJoin')||document.createElement('button')
  play.id='rangeJoin'
  play.onclick=join
  $('teamChoices').after(play)
  const hud=document.createElement('div'),board=document.createElement('div')
  hud.id='rangeHud';board.id='rangeBoard'
  hud.append(title.toUpperCase()+'　',document.createElement('b'),document.createElement('div'))
  board.hidden=true
  $('hud').append(hud,board)
  const plate=new T.Group()
  scene.add(plate)
  // Rings all lie in the same XZ plane tested on the server.
  for(const [inner,outer,color] of [[0,.24,0xff4e21],[.24,.48,0xfff7e7],[.48,.67,0x172129],[.67,.9,0xd3ff55],[.9,1,0x172129]]){
    const band=new T.Mesh(new T.RingGeometry(inner,outer,64),new T.MeshBasicMaterial({color,side:T.DoubleSide}))
    band.rotation.x=Math.PI/2
    plate.add(band)
  }
  const pulse=new T.Mesh(new T.RingGeometry(.95,1,48),new T.MeshBasicMaterial({color:0xdaff64,transparent:true,depthWrite:false,side:T.DoubleSide}))
  pulse.rotation.x=Math.PI/2
  scene.add(pulse)
  let signature=''
  return {
    lobby(s,locked){
      const solo=!!s.solo
      const count=s.roster.filter(Boolean).length
      $('kind').textContent='DUST II　 /　 LONG A　 /　 TARGET RACE'
      $('roster').textContent='Hold your lane. First to '+goal+' targets wins. Everyone gets the same gun and a Desert Eagle. Lane depths in map units · '+distances.join(' / ')
      if(!locked)$('load').textContent=solo?'Solo practice · Beat your best time.':'Connected · Play solo or race up to nine other players.'
      play.disabled=locked||count>=10
      play.textContent=solo?'Start solo range':(count===10?'Range full':count?'Join range':'Start range')+'　 ·　 '+count+' / 10'
    },
    draw(s,id,tab){
      const {target,goal,last,radius,winner}=s.range
      const age=last?s.frame-last.frame:Infinity
      plate.visible=!!target&&age>=12
      if(target){plate.position.set(...target);plate.scale.setScalar(radius)}
      pulse.visible=age<20
      if(pulse.visible){
        pulse.position.set(...last.p)
        pulse.scale.setScalar(radius*(1+age*.09))
        pulse.material.opacity=1-age/20
      }
      const me=s.players[id]
      const sig=[s.round,s.range.serial,s.frame<90,age<60,tab,s.result,s.names,s.human,s.players.map(a=>a.hits)].join('|')
      if(signature!==sig){
        signature=sig
        const ranking=s.players.filter(a=>s.human[a.id]).sort((a,b)=>b.hits-a.hits)
        hud.firstElementChild.textContent=me.hits+' / '+goal+(target?'　·　'+(target[1]-1000)+' u':'')
        hud.lastElementChild.textContent=age<60?(last.id===id?'TARGET HIT  +1':s.names[last.id]+'  +1'):
          ranking.length>1?'LEADER  ·  '+s.names[ranking[0].id]+'  '+ranking[0].hits:'LONG A  /  ROUND '+s.round
        board.hidden=!(tab||s.result)
        if(!board.hidden){
          board.replaceChildren()
          board.classList.toggle('finished',!!s.result)
          const stats=s.range.results?.find(r=>r.id===id)
          if(stats){
            const heading=document.createElement('strong')
            heading.textContent=winner==null?'DRAW':winner===id?'YOU WON':winner===-1?'ROUND OVER':s.names[winner]+' wins'
            const grid=document.createElement('div')
            grid.className='summary'
            const pct=v=>v==null?'—':v+'%'
            const seconds=v=>v==null?'—':(v/1000).toFixed(2)+' s'
            for(const [label,value] of [['Hits / shots',stats.hits+' / '+stats.shots],['Hit rate',pct(stats.accuracy)],['Bullseyes',stats.bulls],
              ['Avg. hit interval',seconds(stats.interval)],['Avg. response',seconds(stats.reaction)],['Center precision',pct(stats.center)]]){
              const tile=document.createElement('span'),number=document.createElement('b')
              number.textContent=value
              tile.append(number,label)
              grid.append(tile)
            }
            const hint=document.createElement('small')
            hint.textContent='Center precision averages 100% at the center and 0% at the edge.'
            board.append(heading,grid,hint)
          }
          for(const a of ranking){
            const row=document.createElement('div'),score=document.createElement('span')
            if(a.id===id)row.className='mine'
            row.textContent=s.names[a.id]
            score.textContent=a.hits+' / '+goal
            row.append(score);board.append(row)
          }
        }
      }
      if(s.result)$('message').textContent=''
    }
  }
}
