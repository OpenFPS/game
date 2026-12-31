// The maps that ship with the game. map.json holds Dust2 together with the weapons, players and sounds
// that every map shares. Another map has a file of its own with just what is different. `size` is how many play on
// each side unless whoever opens the match picks another number.
export const maps={
 dust2:{title:'Dust II',name:'Classic Dust2',goal:'Bomb defusal',size:5,data:'map.json',radar:'radar.json',nav:'nav.json',view:[1320,2150,202,2.05,-.17]},
 office:{title:'Office',name:'Classic Office',goal:'Hostage rescue',size:5,data:'office.json',radar:'office-radar.json',nav:'office-nav.json',view:[-1330,-1500,-250,1.05,.02]}
}
// A page says which map it is for, a worker is started for one, and a server is told with GAME_MAP.
const asked=globalThis.process?.env?.GAME_MAP||globalThis.document?.querySelector?.('meta[name=map]')?.content||
 new URLSearchParams(globalThis.location?.search??'').get('map')||'dust2'
if(!Object.hasOwn(maps,asked))throw Error('Unknown map '+asked+'. Use one of: '+Object.keys(maps).join(', '))
export const mapName=asked,mapInfo=maps[asked]
export const teamSize=n=>[1,2,3,4,5].includes(n)?n:mapInfo.size
export const mapFiles=[...new Set(['map.json',mapInfo.data])]
// Every map shares the first one's weapons, sounds and soldiers. What stands on its ground stays
// there, and so does the strength of its sun: a map only has live shadows if it says how strong its own is.
export const combine=([{drums,sunlight,solid,...shared},own])=>own?{...shared,...own}:{drums,sunlight,solid,...shared}
