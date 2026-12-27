// Weapon stats a mod may change with its `weapons` setting: [least, most], or a check. What is left
// out stays as it is, so a match without the setting plays exactly by the recorded numbers.
import {shop} from './catalog.js'
const stats={
 damage:[0,1000],falloff:[0,1],armorPiercing:[0,1],headshot:[0,100],range:[100,16000],penetration:[0,10],
 rate:[10,1800],magazine:[1,500],reserve:[0,1000],pellets:[1,24],price:[0,16000],
 spread:[0,10],recoil:[0,5],reloadSpeed:[.1,10],drawSpeed:[.1,10],runSpeed:[50,1000],bulletSpeed:[0,20000]
}
const whole=new Set(['magazine','reserve','pellets','price'])
// Where a stat has the same place as in the catalog.
const field={magazine:'cap',reserve:'reserve',pellets:'pellets',price:'cost',range:'range',damage:'damage',name:'name',auto:'fullAuto'}
const guns=Object.keys(shop).filter(k=>shop[k].cap)
function checked(code,custom){
 if(!custom||typeof custom!=='object'||Array.isArray(custom))throw Error('weapons.'+code+' must be a set of stats')
 for(const [k,v] of Object.entries(custom)){
  const what='weapons.'+code+'.'+k
  if(k==='name'){if(typeof v!=='string'||!v.trim()||v.length>24||/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/.test(v))throw Error(what+': 1 to 24 plain characters')}
  else if(k==='auto'){if(typeof v!=='boolean')throw Error(what+' must be true or false')}
  else if(!Object.hasOwn(stats,k))throw Error('Unknown stat '+what+'. Use one of: name, auto, '+Object.keys(stats).join(', '))
  else{
   const [least,most]=stats[k]
   if(!Number.isFinite(v)||v<least||v>most||whole.has(k)&&!Number.isInteger(v))throw Error(what+' must be '+(whole.has(k)?'a whole number ':'')+'from '+least+' to '+most)
   if(k==='bulletSpeed'&&v&&v<100)throw Error(what+' must be 0, for bullets that hit at once, or 100 to '+most)
  }
 }
 return custom
}
// Every gun with its own stats, by code. `all` goes for each gun, and a gun's own come on top.
export function tune(custom){
 if(custom===undefined)return
 if(!custom||typeof custom!=='object'||Array.isArray(custom))throw Error('weapons must hold stats by weapon')
 const {all={},...each}=custom,out={}
 checked('all',all)
 for(const code of Object.keys(each)){if(!guns.includes(code))throw Error('Unknown weapon '+code+' in weapons');checked(code,each[code])}
 for(const code of guns){
  const own={...all,...each[code]}
  if(!Object.keys(own).length)continue
  const gun={...shop[code],custom:Object.freeze(own)}
  for(const [k,to] of Object.entries(field))if(own[k]!==undefined)gun[to]=own[k]
  out[code]=Object.freeze(gun)
 }
 return Object.freeze(out)
}
// The same for a browser, which hears the setting from its host. It keeps the result while the
// setting stays the same, and plays by the usual stats if a host sends nonsense.
let last,made
export function told(custom){
 const text=custom&&JSON.stringify(custom)
 if(text!==last){last=text;try{made=tune(custom)}catch{made=undefined}}
 return made
}
