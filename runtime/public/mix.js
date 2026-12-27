// How much of each game this one plays like: 0 is Counter-Strike: Source, 1 is CS:GO.
// Both ends are measured (test/reference). In between, every result is a weighted average.
// Classic is three quarters Source.
//
// To change it for your server, edit `usual`, start it with GAME_MIX set to a number or to
// JSON such as {"recoil":0.8}, or return `mix` from a mode (docs/sdk.md).
const usual={
 damage:.25,   // damage, its loss with distance, armor piercing, rate of fire
 recoil:.25,   // spray patterns and aim kick when hit
 accuracy:.25, // spread standing, moving and firing, and how fast it settles
 walls:.25,    // what is left of a bullet behind a wall
 slowdown:.25, // how much a hit slows you
 falls:.25,
 timing:.25,   // drawing, reloading, silencers
 grenades:.25, // throws, bounces, blasts and flashes
 // The AWP alone leans on CS:GO, where it is slower to handle: drawing it, walking with it and
 // through its scope, and how much a step costs its aim.
 awp:.75,
 // These two are not shares but sizes, from 0 to 2. 1 is what the original games do.
 kick:.85,     // how far recoil and hits move the aim
 pin:.8        // how long pulling the pin of a grenade takes
}
const sizes=['kick','pin']
// `game: 'csgo'` changes movement. These belong to it, so they follow unless set.
const follows=['slowdown','falls','grenades','awp']
export function mixture(custom,game,base=stock){
 if(typeof custom==='number')custom=Object.fromEntries(Object.keys(usual).map(k=>[k,sizes.includes(k)?1:custom]))
 if(custom!==undefined&&(!custom||typeof custom!=='object'||Array.isArray(custom)))throw Error('mix must be a number from 0 to 1, or settings')
 for(const [k,x] of Object.entries(custom??{})){
  if(!Object.hasOwn(usual,k))throw Error('Unknown mix setting '+k+'. Use one of: '+Object.keys(usual).join(', '))
  const most=sizes.includes(k)?2:1
  if(!Number.isFinite(x)||x<0||x>most)throw Error('mix setting '+k+' must be from 0 to '+most)
 }
 return Object.freeze({...base,...game==='csgo'?Object.fromEntries(follows.map(k=>[k,1])):{},...custom})
}
const env=globalThis.process?.env?.GAME_MIX
export const stock=mixture(env?JSON.parse(env):undefined,undefined,usual)
// What a host says it plays. Hosts from before December 26, 2026 only said so when it was not half and half.
const before={...Object.fromEntries(Object.keys(usual).map(k=>[k,.5])),kick:1,pin:1,awp:undefined}
export const told=mix=>({...before,...mix})
// `a` is a player or anything else that carries a `mix`.
export const share=(a,k)=>(a?.mix??stock)[k]
// The same for what a gun handles like. Older hosts do not send `awp`: there the AWP
// follows the other guns, and moves as in Source.
export const handling=(a,k,code)=>code==='awp'?share(a,'awp')??share(a,k):share(a,k)
export const awpSpeed=a=>share(a,'awp')??0
export const blend=(source,go,much)=>source+(go-source)*much
