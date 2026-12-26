// The Counter-Strike: Source half of how guns behave. The other half is CS:GO, in weapon-data.js.
// Measured by running the game's own dedicated server library: test/reference/recoil and weapons.
// How much of each half is played is set in mix.js.

// Damage and the share of it left every 500 units. `alt` is silenced or burst fire. Seconds
// between shots. Bullets get through `walls` walls that need less than `power` in all, no
// farther than `reach` units from the gun: test/reference/penetration.
export const bullets={
 glock18:{damage:[25,.75],alt:[18,.9],armorRatio:1.05,cycle:.15,power:21,reach:800,walls:1},
 usp:{damage:[34,.79],alt:[30,.79],armorRatio:1,cycle:.15,power:15,reach:500,walls:1},
 p228:{damage:[40,.8],armorRatio:1.25,cycle:.15,power:25,reach:800,walls:1},
 deagle:{damage:[54,.81],armorRatio:1.5,cycle:.225,power:30,reach:1000,walls:2},
 elite:{damage:[45,.75],armorRatio:1.05,cycle:.12,power:21,reach:800,walls:1},
 fiveseven:{damage:[25,.885],armorRatio:1.5,cycle:.15,power:30,reach:2000,walls:1},
 m3super90:{damage:[26,.7],armorRatio:1,cycle:.88,power:0,reach:0,walls:1},
 xm1014:{damage:[22,.7],armorRatio:1,cycle:.25,power:0,reach:0,walls:1},
 tmp:{damage:[26,.84],armorRatio:1,cycle:.07,power:21,reach:800,walls:1},
 mac10:{damage:[29,.82],armorRatio:.95,cycle:.075,power:15,reach:500,walls:1},
 mp5:{damage:[26,.84],armorRatio:1,cycle:.08,power:21,reach:800,walls:1},
 ump45:{damage:[30,.82],armorRatio:1,cycle:.105,power:15,reach:500,walls:1},
 p90:{damage:[26,.84],armorRatio:1.5,cycle:.07,power:30,reach:2000,walls:1},
 galil:{damage:[30,.98],armorRatio:1.55,cycle:.09,power:35,reach:4000,walls:2},
 famas:{damage:[30,.96],armorRatio:1.4,cycle:.09,power:35,reach:4000,walls:2},
 ak47:{damage:[36,.98],armorRatio:1.55,cycle:.1,power:39,reach:5000,walls:2},
 m4a1:{damage:[33,.97],alt:[33,.95],armorRatio:1.4,cycle:.09,power:35,reach:4000,walls:2},
 sg552:{damage:[33,.955],armorRatio:1.4,cycle:.09,power:35,reach:4000,walls:2},
 aug:{damage:[32,.96],armorRatio:1.4,cycle:.09,power:39,reach:5000,walls:2},
 scout:{damage:[75,.98],armorRatio:1.7,cycle:1.25,power:39,reach:5000,walls:3},
 awp:{damage:[115,.99],armorRatio:1.95,cycle:1.5,power:45,reach:8000,walls:3},
 g3sg1:{damage:[80,.98],armorRatio:1.65,cycle:.25,power:39,reach:5000,walls:3},
 sg550:{damage:[70,.98],armorRatio:1.45,cycle:.25,power:35,reach:4000,walls:2},
 m249para:{damage:[35,.97],armorRatio:1.6,cycle:.08,power:35,reach:4000,walls:2}
}

// How each shot kicks the view, in degrees. Bullets go twice as far off.
// Automatic guns: up, sideways, how much each further shot adds to both, the most both reach,
// and how rarely the sideways direction turns around (once in this many shots, plus one).
// Other guns: least and most up, and sideways.
export const kicks={
 glock18:{up:[0,0]},
 usp:{up:[2,2]},
 p228:{up:[2,2]},
 deagle:{up:[2,2]},
 elite:{up:[2,2]},
 fiveseven:{up:[2,2]},
 m3super90:{up:[4,6],air:[8,11]},
 xm1014:{up:[3,5],air:[7,10]},
 tmp:{airFirst:true,stand:[.725,.375,.15,.025,2.75,2.25,9],run:[.8,.4,.2,.03,3,2.5,7],air:[1.1,.5,.35,.045,4.5,3.5,6],duck:[.7,.35,.125,.025,2.5,2,10]},
 mac10:{airFirst:true,stand:[.775,.425,.2,.03,3,2.75,9],run:[.9,.45,.25,.035,3.5,2.75,7],air:[1.3,.55,.4,.05,4.75,3.75,5],duck:[.75,.4,.175,.03,2.75,2.5,10]},
 mp5:{airFirst:true,stand:[.25,.175,.125,.02,2.25,1.25,10],run:[.5,.275,.2,.03,3,2,10],air:[.9,.475,.35,.0425,5,3,6],duck:[.225,.15,.1,.015,2,1,10]},
 ump45:{airFirst:true,stand:[.275,.2,.15,.0225,2.5,1.5,10],run:[.55,.3,.225,.03,3.5,2.5,10],air:[.125,.65,.55,.0475,5.5,4,10],duck:[.25,.175,.125,.02,2.25,1.25,10]},
 p90:{airFirst:true,stand:[.3,.225,.125,.02,3.25,1.25,8],run:[.45,.3,.2,.0275,4,2.25,7],air:[.9,.45,.35,.04,5.25,3.5,4],duck:[.275,.2,.125,.02,3,1,9]},
 galil:{stand:[.65,.35,.25,.015,3.5,2.25,7],run:[1,.45,.28,.045,3.75,3,7],air:[1.2,.5,.23,.15,5.5,3.5,6],duck:[.6,.3,.2,.0125,3.25,2,7]},
 famas:{stand:[.625,.375,.25,.0125,3.5,2.25,8],run:[1,.45,.275,.05,4,2.5,7],air:[1.25,.45,.22,.18,5.5,4,5],duck:[.575,.325,.2,.011,3.25,2,8]},
 ak47:{stand:[1,.375,.175,.0375,5.75,1.75,8],run:[1.5,.45,.225,.05,6.5,2.5,7],air:[2,1,.5,.35,9,6,5],duck:[.9,.35,.15,.025,5.5,1.5,9]},
 m4a1:{stand:[.65,.35,.25,.015,3.5,2.25,7],run:[1,.45,.28,.045,3.75,3,7],air:[1.2,.5,.23,.15,5.5,3.5,6],duck:[.6,.3,.2,.0125,3.25,2,7]},
 sg552:{stand:[.625,.375,.25,.0125,4,2.25,9],run:[1,.45,.28,.04,4.25,2.5,7],air:[1.25,.45,.22,.18,6,4,5],duck:[.6,.35,.2,.0125,3.7,2,10]},
 aug:{stand:[.625,.375,.25,.0125,3.5,2.25,8],run:[1,.45,.275,.05,4,2.5,7],air:[1.25,.45,.22,.18,5.5,4,5],duck:[.575,.325,.2,.011,3.25,2,8]},
 scout:{up:[2,2]},
 awp:{up:[2,2]},
 g3sg1:{up:[.75,1.75],side:.75},
 sg550:{up:[.75,1.25],side:.75},
 m249para:{airFirst:true,stand:[.8,.35,.3,.03,3.75,3,9],run:[1.1,.5,.3,.06,4,3,8],air:[1.8,.65,.45,.125,5,3.5,8],duck:[.75,.325,.25,.025,3.5,2.5,9]}
}
// Thousandths of a radian: spread, then the error standing, crouched, added by moving and by
// each shot. `alt` is scoped, silenced or burst fire. Recovery is the time in seconds until a
// tenth of the error is left, standing and crouched.
export const steadiness={
 glock18:{recovery:[.26249,.21875],primary:[4,10,7.5,16.65,31.67],alt:[4,10,7.5,16.65,22.17]},
 usp:{recovery:[.28045,.23371],primary:[4,8,6,17.24,34.95],alt:[3,8,6,17.78,25.04]},
 p228:{recovery:[.27631,.23026],primary:[4,11,8.25,17.1,33.18]},
 deagle:{recovery:[.38683,.32236],primary:[4,13,9.75,20.7,55]},
 elite:{recovery:[.29703,.24753],primary:[4,8,6,17.78,31.62]},
 fiveseven:{recovery:[.22353,.18628],primary:[4,10,6,15.38,58.83]},
 m3super90:{recovery:[.41447,.29605],primary:[40,10,7.5,43.2,41.64]},
 xm1014:{recovery:[.46052,.32894],primary:[40,10,7.5,35.44,36.44]},
 tmp:{recovery:[.21184,.15131],primary:[1,20,15,3.89,15.94]},
 mac10:{recovery:[.35368,.25263],primary:[1,19,14.25,6.2,8.45]},
 mp5:{recovery:[.39144,.2796],primary:[1,17.18,12.89,17.85,6.38]},
 ump45:{recovery:[.30394,.2171],primary:[1,19.19,14.39,13.66,11.29]},
 p90:{recovery:[.32605,.23289],primary:[1,19.51,14.63,10.62,7.32]},
 galil:{recovery:[.49275,.35197],primary:[.6,12.53,9.39,105.61,9.84]},
 famas:{recovery:[.4246,.30328],primary:[.6,5.49,4.12,69.8,11.86],alt:[.6,5.49,4.12,69.8,5.93]},
 ak47:{recovery:[.48815,.34868],primary:[.6,9.16,6.87,92.22,11.58]},
 m4a1:{recovery:[.37762,.26973],primary:[.6,7,5.25,68.72,12.66],alt:[.54,7,5.25,70.39,11.65]},
 sg552:{recovery:[.38683,.27631],primary:[.6,5.4,4.05,61.32,12.27],alt:[.6,3.78,2.84,61.32,8.59]},
 aug:{recovery:[.42368,.30263],primary:[.6,5.49,4.12,72.68,10.9],alt:[.6,3.85,2.88,72.68,10.9]},
 scout:{recovery:[.24753,.17681],primary:[.3,31.7,23.78,190.97,66.67],alt:[.3,4,3,190.97,66.67]},
 awp:{recovery:[.34539,.24671],primary:[.2,80.8,60.6,273,140],alt:[.2,2,1.5,273,140]},
 g3sg1:{recovery:[.31142,.22245],primary:[.3,25.8,19.35,232.79,49.89],alt:[.3,2,1.5,232.79,49.89]},
 sg550:{recovery:[.29358,.2097],primary:[.3,25.7,19.28,218.64,38.29],alt:[.3,2,1.5,218.64,38.29]},
 m249para:{recovery:[.78288,.5592],primary:[2,10.17,7.63,106.18,4.27]}
}
// Ticks without a shot until the CS:GO half of a spray starts over.
export const reset={
 glock18:12,usp:13,p228:14,deagle:19,elite:11,fiveseven:12,m3super90:18,xm1014:17,
 tmp:11,mac10:13,mp5:12,ump45:14,p90:12,galil:15,famas:14,ak47:16,m4a1:14,sg552:15,aug:15,
 scout:13,awp:20,g3sg1:18,sg550:17,m249para:19
}
// Seconds each action keeps a weapon busy, in Source and in CS:GO, measured from both games
// (test/reference/timing). `draw`: until it can fire. `reload`: until it can fire again, and when
// CS:GO fills the magazine. Source fills it at the end. Shotguns: start, each shell, end.
export const busy={
 glock18:{draw:[1.0667,1.1],reload:[2.1429,2.2667,.933]},
 usp:{draw:[1,1],reload:[2.6757,2.1667,.967],silencer:[3,4.8333]},
 p228:{draw:[1,1],reload:[2.7143,2.2667,.933]},
 deagle:{draw:[1,1],reload:[2.1667,2.2,.867]},
 elite:{draw:[1.3333,1],reload:[3.76,3.7667,2.9]},
 fiveseven:{draw:[1,1],reload:[3.2,2.2667,.933]},
 m3super90:{draw:[1,1],start:[.5,.3667],shell:[.5,.4333],end:[.875,.8]},
 xm1014:{draw:[1,1],start:[.5,.6667],shell:[.5,.6],end:[.4,.4]},
 tmp:{draw:[.8333,1.2],reload:[2.12,2.1333,.867]},
 mac10:{draw:[1,1],reload:[3.1429,2.5667,1.267]},
 mp5:{draw:[.8571,1],reload:[3.0526,3.1333,1.433]},
 ump45:{draw:[1,1],reload:[3.4545,3.4333,1.5]},
 p90:{draw:[1,1],reload:[3.375,3.3667,1.967]},
 galil:{draw:[.7812,1.1],reload:[2.9524,3.0333,1.167]},
 famas:{draw:[1,1],reload:[3.3333,3.2963,1.63]},
 ak47:{draw:[1,1],reload:[2.4324,2.4333,1.167]},
 m4a1:{draw:[.975,1.1333],reload:[3.0541,3.0667,1.367],silencer:[2,4.8333]},
 sg552:{draw:[.8108,1],reload:[2.7568,2.7667,1.033]},
 aug:{draw:[1,1.1667],reload:[3.7714,3.7667,1.533]},
 scout:{draw:[1,1],reload:[2.9,3.7,1.967]},
 awp:{draw:[1,1.25],reload:[3.6667,3.6667,2]},
 g3sg1:{draw:[1,1],reload:[4.6667,4.6667,2.6]},
 sg550:{draw:[1,1],reload:[3.75,3.0667,1.4]},
 m249para:{draw:[.96,1.1],reload:[5.7,5.7,3.733]},
 knife:{draw:[1,1]},he:{draw:[.6667,1]},flash:{draw:[.6667,1]},smoke:{draw:[.6667,1]}
}
