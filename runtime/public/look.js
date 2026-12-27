// A player's crosshair and scope reticle, and the short text that shows them to whoever is watching.
export const shapes={cross:'Cross',circle:'Circle',ring:'Circle and dot',chevron:'Chevron ^',tee:'T shape',dot:'Dot'}
export const scopes={original:'Original',weapon:'One for each gun',chevron:'Chevron ^',circle:'Circle and dot',ring:'Small circle and dot',dot:'Dot',dots:'Mil dots',ticks:'Range ticks'}
export const defaults={shape:'cross',color:'#bfff61',length:7,gap:4,width:2,outline:1,alpha:100,dot:false,dynamic:true,response:100,scope:'original',scopeColor:'#090909',scopeWidth:1}
export const ranges={length:[1,24],gap:[0,20],width:[1,7],outline:[0,4],alpha:[15,100],response:[0,200],scopeWidth:[1,4]}
const lists={shape:Object.keys(shapes),scope:Object.keys(scopes)}
const keys=Object.keys(defaults)
export const packLook=style=>keys.map(key=>{
 const v=style[key]??defaults[key]
 if(lists[key])return Math.max(0,lists[key].indexOf(v))
 if(ranges[key]){const [low,high]=ranges[key];return Math.min(high,Math.max(low,Math.round(v)||0))}
 return typeof defaults[key]==='boolean'?+!!v:(/^#[0-9a-f]{6}$/i.test(v)?v:defaults[key]).slice(1).toLowerCase()
}).join('.')
// Nothing unless it is exactly what packLook writes. It comes from other players.
export function readLook(text){
 if(typeof text!=='string'||text.length>64)return null
 const parts=text.split('.')
 if(parts.length!==keys.length)return null
 const style=Object.fromEntries(keys.map((key,i)=>[key,lists[key]?lists[key][parts[i]]:ranges[key]?Number(parts[i]):typeof defaults[key]==='boolean'?parts[i]==='1':'#'+parts[i]]))
 return packLook(style)===text?style:null
}
// What a player chose, or for a bot one drawn for this round.
export const lookOf=a=>a.style?a.style.look:drawn(a.paint??0)
const colors=['#bfff61','#ff3b3b','#38e1ff','#ffe14a','#ff66d8','#ffffff','#ff9a2e','#5cff9d']
function drawn(seed){
 let h=Math.imul(seed^0x5f356495,0x01000193)
 const next=n=>{h=Math.imul(h^h>>>15,0x2c1b3c6d)+0x9e3779b9|0;return((h^h>>>13)>>>0)%n},pick=list=>list[next(list.length)]
 return packLook({shape:pick(lists.shape),color:pick(colors),length:4+next(8),gap:2+next(6),width:1+next(3),outline:next(3),alpha:100,dot:!next(3),dynamic:true,response:100,
  scope:pick(lists.scope),scopeColor:pick(['#090909','#090909',...colors]),scopeWidth:1+next(3)})
}
