// This NAV has an empty place directory. Use nearby landmarks in map units.
export const landmarks=[
 ['CT Spawn',200,2200,-115],['CT Spawn',-360,2200,-115],['T Spawn',-750,-800,120],
 ['T Spawn',400,-800,120],['B Ramp',-830,2210,-65],['B Doors',-1290,2170,0],
 ['B Window',-1290,2530,64],['Bombsite B',-1590,2600,0],['Bombsite B',-1810,2240,0],
 ['B Tunnels',-2000,1480,0],['Upper Tunnels',-1950,650,32],['Lower Tunnels',-900,900,-100],
 ['Outside Tunnels',-1710,-190,64],['Mid Doors',-450,1720,-120],['Middle',-430,890,-110],
 ['Top of Mid',-420,150,0],['Catwalk',-60,1200,0],['Short A',370,1740,96],
 ['A Ramp',800,2220,-20],['Bombsite A',1160,2510,96],['Bombsite A',925,2560,96],
 ['Long A',1450,1660,0],['Long A',1400,860,0],['Pit',1510,240,-110],
 ['Long Doors',650,510,0],['Outside Long',600,0,0],['Suicide',-500,-380,0]
]
export function location([x,y,z]){
 let best=Infinity,label
 for(const [name,a,b,c] of landmarks){
  const d=(x-a)**2+(y-b)**2+4*(z-c)**2
  if(d<best){best=d;label=name}
 }
 return label
}
