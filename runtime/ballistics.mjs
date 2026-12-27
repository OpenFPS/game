import {steadiness} from './public/handling.js'
import {blend,share} from './public/mix.js'
import {jerk,kick,pattern} from './public/recoil.js'
import {weaponProfile,firingMode,accuracy,inaccuracy,ownSpread,classicDamage,cycleTicks} from './public/catalog.js'
// Entry distance for a unit ray against a vertical capsule with hemispherical ends.
function capsule(e,d,x,y,z0,z1,r){
 const a=x-e[0],b=y-e[1],h=1-d[2]*d[2],dot=a*d[0]+b*d[1]
 const c=a*a+b*b-r*r
 if(c<=0&&e[2]>=z0&&e[2]<=z1)return 0
 let t=Infinity
 const disc=dot*dot-c*h
 if(h>1e-8&&disc>=0){
  const near=(dot-Math.sqrt(disc))/h,z=e[2]+near*d[2]
  if(near>=0&&z>=z0&&z<=z1)t=near
 }
 for(const z of [z0,z1]){
  const dz=z-e[2],along=dot+dz*d[2],q=along*along-c-dz*dz
  if(q>=0&&along>=0)t=Math.min(t,Math.max(0,along-Math.sqrt(q)))
 }
 return t
}

export function intersectPlayer(e,d,b,melee=false){
 const [x,y,z]=b.p,height=b.p[7],co=Math.cos(b.yaw),si=Math.sin(b.yaw)
 const reach=melee?7:0
 let range=Infinity,region
 function test(name,f,r,low,high,radius){
  const t=capsule(e,d,x+co*f+si*r,y+si*f-co*r,z+low,z+high,radius+reach)
  if(t<range){range=t;region=name}
 }
 const lean=height===54?5:1.5
 test('head',lean,0,height-8,height-6,5.8)
 test('neck',lean,0,height-16,height-12,4.7)
 test('chest',lean*.5,0,height-27,height-23,9.6)
 test('waist',0,0,height-36,height-30,9)
 for(const side of [-1,1]){
  test('arm',4,side*9,height-25,height-17,3.8)
  test('hand',side===1?10:15,side*3.6,height-20,height-18,3.1)
  const knee=height===54?4:0
  test('leg',knee,side*4.6,8,height-37,4.6)
  test('foot',knee+2,side*4.6,3.5,4,3.5)
 }
 return {range,region}
}

const multipliers={head:4,neck:1,chest:1,waist:1.25,arm:1,hand:1,leg:.75,foot:.75}
// `path` is what cover.mjs found on the way: what walls left of the bullet in each game.
export function hitDamage(gun,region,range,shooter,path){
 if(gun.id==='knife')return gun.damage
 if(range>gun.range)return 0
 // The USP-S inherits the HKP2000 profile. Map our detachable M4 to the two archive items.
 const [damage,keeps]=classicDamage(shooter,gun),{falloff}=weaponProfile(shooter,gun)
 const {scales=[1,1],inside=0}=path??{}
 const source=scales[0]*damage*keeps**(range/500),go=scales[1]*gun.damage*falloff**((range-inside)/500)
 return (region==='head'&&gun.custom?.headshot!==undefined?gun.custom.headshot:multipliers[region])*blend(source,go,share(shooter,path?.holes.length?'walls':'damage'))
}

// A scope starts as inaccurate as the hip and settles like a shot does, so a
// quick scope has to wait. Bringing it back up after the bolt costs nothing.
export function raiseScope(a,gun,zoomed){
 if(zoomed&&!a.scoped&&gun?.group==='Snipers'&&a.rest>Math.round(cycleTicks(a,gun))){
  a.bloom=Math.min(250,(a.bloom||0)+accuracy(a,gun,false).stand-accuracy(a,gun,true).stand)
 }
 a.scoped=zoomed
}
// In the air the error never drops below the weapon's jump value. After landing it
// has to recover like the error from a shot, on top of the shock of the landing.
export function unsettle(a,gun,zoomed,impact){
 if(!a.p[6])a.bloom=Math.max(a.bloom||0,firingMode(a,gun,zoomed)[4])
 else if(impact>100)a.bloom=(a.bloom||0)+impact*weaponProfile(a,gun).land
}
// Independent of pellet spread. The match seed makes repeat simulations identical.
function turnSample(seed){
 let n=Math.imul(seed^(seed>>>16),0x7feb352d)
 n=Math.imul(n^(n>>>15),0x846ca68b)
 return ((n^(n>>>16))>>>0)/4294967296
}
export function recoil(a,gun,zoomed=false,seed=a.shots||0){
 const profile=weaponProfile(a,gun),mode=firingMode(a,gun,zoomed)
 if(a.patternMode!==mode){a.burst=0;a.patternMode=mode}
 const burst=a.burst++
 a.heat=(a.heat||0)+1;a.cooling=0
 let step=0
 const roll=()=>turnSample(seed^profile.seed^Math.imul(burst+1,0x9e3779b1)^Math.imul(step++,0x5bd1e995))
 const much=gun.custom?.recoil??1,go=pattern(profile,mode)[burst%64],source=jerk(a,gun.id,a.heat,roll)
 kick(a,much===1?go:go.map(x=>x*much),much===1?source:source.map((x,j)=>a.source[j]+(x-a.source[j])*much))
 a.bloom=Math.min(250,(a.bloom||0)+accuracy(a,gun,zoomed).fire)
 a.rest=0
}
// Source counts the shots of a spray. Automatic guns forget them one by one, starting
// 0.4 s after the last. A pistol forgets them at once.
export function cool(a,gun){
 if(!a.heat||a.rest<=(gun?Math.round(cycleTicks(a,gun)):0))return
 if(!gun?.fullAuto){a.heat=0;return}
 if(!a.cooling)a.heat=Math.min(15,a.heat)
 if(++a.cooling>24&&a.cooling%2)a.heat--
}
export function recoverAccuracy(a,gun){
 if(!a.bloom)return
 if(!gun){a.bloom=0;return}
 const data=weaponProfile(a,gun),stance=a.p[6]&&a.p[7]===54?1:0
 let seconds=data.recovery[stance]
 if(data.final){
  const [start,end]=data.transition
  const t=Math.max(0,Math.min(1,(a.burst-start)/(end-start)))
  seconds+=(data.final[stance]-seconds)*t
 }
 a.bloom*=Math.exp(-Math.LN10/(60*blend(steadiness[gun.id].recovery[stance],seconds,share(a,'accuracy'))))
 if(a.bloom<.01)a.bloom=0
}

export {intersectRig} from './public/target.js'

// One radial aim offset per cartridge and a separate circular dispersion
// per projectile. Pellets share an aim center, but have independent paths.
export function spreadPair(seed){
 let n=seed||1
 function sample(){
  n^=n<<13;n^=n>>>17;n^=n<<5
  return (n>>>0)/4294967296
 }
 const radius=sample(),angle=sample()*2*Math.PI
 return [radius*Math.cos(angle),radius*Math.sin(angle)]
}
export function shotOffset(a,gun,zoomed,seed,pellet){
 const [x,y]=spreadPair(seed)
 const [u,v]=spreadPair(Math.imul(seed,1664525)+Math.imul(pellet+1,1013904223))
 const aim=inaccuracy(a,gun,zoomed),spread=ownSpread(a,gun,zoomed)
 return [x*aim+u*spread,y*aim+v*spread]
}
