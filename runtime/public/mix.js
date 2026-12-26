// How much of each game this one plays like: 0 is Counter-Strike: Source, 1 is CS:GO.
// Both ends are measured (test/reference). In between, every result is a weighted average.
//
// To change it for your server, edit `usual`, start it with GAME_MIX set to a number or to
// JSON such as {"recoil":0.8}, or return `mix` from a mode (docs/sdk.md).
const usual={
 damage:.5,    // damage, its loss with distance, armor piercing, rate of fire
 recoil:.5,    // spray patterns and aim kick when hit
 accuracy:.5,  // spread standing, moving and firing, and how fast it settles
 walls:.5,     // what is left of a bullet behind a wall
 slowdown:.5,  // how much a hit slows you
 falls:.5,
 timing:.5,    // drawing, reloading, silencers
 grenades:.5   // throws, bounces, blasts and flashes
}
// `game: 'csgo'` changes movement. These belong to it, so they follow unless set.
const follows=['slowdown','falls','grenades']
export function mixture(custom,game,base=stock){
 if(typeof custom==='number')custom=Object.fromEntries(Object.keys(usual).map(k=>[k,custom]))
 if(custom!==undefined&&(!custom||typeof custom!=='object'||Array.isArray(custom)))throw Error('mix must be a number from 0 to 1, or settings')
 for(const [k,x] of Object.entries(custom??{})){
  if(!Object.hasOwn(usual,k))throw Error('Unknown mix setting '+k+'. Use one of: '+Object.keys(usual).join(', '))
  if(!Number.isFinite(x)||x<0||x>1)throw Error('mix setting '+k+' must be from 0 to 1')
 }
 return Object.freeze({...base,...game==='csgo'?Object.fromEntries(follows.map(k=>[k,1])):{},...custom})
}
const env=globalThis.process?.env?.GAME_MIX
export const stock=mixture(env?JSON.parse(env):undefined,undefined,usual)
// Snapshots carry the mix only when it is not what every browser already has.
export const unusual=mix=>Object.keys(usual).some(k=>mix[k]!==usual[k])?mix:undefined
// `a` is a player or anything else that carries a `mix`.
export const share=(a,k)=>(a?.mix??stock)[k]
export const blend=(source,go,much)=>source+(go-source)*much
