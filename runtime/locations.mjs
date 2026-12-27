import {mapName} from './arena.mjs'
// The NAV files have no place names. Use nearby landmarks in map units.
const places={dust2:[
 ['CT Spawn',200,2200,-115],['CT Spawn',-360,2200,-115],['T Spawn',-750,-800,120],
 ['T Spawn',400,-800,120],['B Ramp',-830,2210,-65],['B Doors',-1290,2170,0],
 ['B Window',-1290,2530,64],['Bombsite B',-1590,2600,0],['Bombsite B',-1810,2240,0],
 ['B Tunnels',-2000,1480,0],['Upper Tunnels',-1950,650,32],['Lower Tunnels',-900,900,-100],
 ['Outside Tunnels',-1710,-190,64],['Mid Doors',-450,1720,-120],['Middle',-430,890,-110],
 ['Top of Mid',-420,150,0],['Catwalk',-60,1200,0],['Short A',370,1740,96],
 ['A Ramp',800,2220,-20],['Bombsite A',1160,2510,96],['Bombsite A',925,2560,96],
 ['Long A',1450,1660,0],['Long A',1400,860,0],['Pit',1510,240,-110],
 ['Long Doors',650,510,0],['Outside Long',600,0,0],['Suicide',-500,-380,0]
],office:[
 ['CT Spawn',-1170,-1700,-332],['CT Spawn',-900,-1900,-332],['Underpass',-250,-1950,-332],['Underpass',150,-1700,-332],
 ['Loading Dock',900,-1800,-320],['Loading Dock',1050,-1450,-320],['Dock Stairs',430,-1200,-280],['Dock Stairs',500,-900,-200],
 ['Front Yard',-1200,-900,-320],['Front Yard',-1150,-300,-320],['Front Yard',-750,-750,-300],['Side Stairs',-100,-900,-250],
 ['Side Stairs',100,-850,-200],['Back Yard',-1200,800,-320],['Back Yard',-1200,150,-310],['Lobby',-550,200,-156],
 ['Lobby',-550,-150,-156],['Corner Office',-600,600,-156],['Side Office',-800,-200,-156],['Main Hall',-250,100,-156],
 ['Main Hall',350,100,-156],['Crossing',90,-100,-156],['Long Hall',-100,-500,-156],['Long Hall',500,-500,-156],
 ['Back Hall',650,600,-156],['Back Hall',1100,960,-156],['Cubicles',1230,180,-156],['Cubicles',960,-50,-156],
 ['Front Hall',960,-550,-156],['Front Hall',960,-900,-156],['Break Room',1440,620,-156],['Lounge',1720,650,-156],
 ['Reception',1820,100,-156],['Storage',1440,-500,-156],['Conference Room',2000,-150,-156],['Reception',1820,-430,-156]
]}
export const landmarks=places[mapName]
export function location([x,y,z]){
 let best=Infinity,label
 for(const [name,a,b,c] of landmarks){
  const d=(x-a)**2+(y-b)**2+4*(z-c)**2
  if(d<best){best=d;label=name}
 }
 return label
}
