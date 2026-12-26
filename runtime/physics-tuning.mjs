import {flight} from './grenade.mjs'
// How props, weapons, grenades and bodies behave. Change any value for a map
// with "physics" in map.json, or for one world with createPhysics(map,{tuning}).
// Units: map units, seconds, radians. "Kept" values are per 1/60 s tick.

export const defaults={
 // world
 gravity:-800,
 step:1/60,
 substeps:2,         // props and weapons move in smaller steps than the game
 mapBounds:[-2600,3400,-2600,3400,-600,1200], // xmin,xmax,ymin,ymax,zmin,zmax
 outOfBounds:'recover', // a prop that leaves goes back to where it started
 maxHorizSpeed:1773,
 maxVertSpeed:900,
 groundNormal:.65,    // flattest normal that counts as floor
 linearDamp:.99767,   // speed kept in flight
 spinDamp:.997,       // spin kept in flight

 // props: barrels, tyres, the axle and small junk
 propMass:{min:.35,barrel:18,tire:15,axel:100,perRadius:.1},
 propGrip:.5,         // friction of barrels and the axle
 tyreGrip:.4,
 smallGrip:.26,
 propBounce:.36,       // bounce of a corner on the floor
 propBounceSpeed:30,  // slower impacts do not bounce
 propRestitution:.25, // bounce between two props
 pairGrip:.44,        // friction between two moving things
 wakeSpeed:12,        // a resting thing hit slower than this stays put
 propRollLoss:.991,   // spin kept while touching the floor
 smallRollLoss:.99,   // the same for cans, bottles and other junk
 rollPivot:0,         // how far from its middle a lying round thing rubs: 0 middle, 1 whole length
 pushOut:2,           // most units per tick an overlap is pushed clear
 restitution:.65,     // default bounce when wallRestitution is unset
 wallRestitution:.2,
 wallFriction:.5,     // sliding speed lost against a wall
 friction:.11,
 settleSpeed:2,       // slower than this, and turning slower than the next
 sleepAngular:.12,    // value, for sleepTicks in a row: the prop rests
 sleepTicks:20,
 wedgedTicks:90,      // going nowhere this long while touching the floor: rest
 barrelTurn:[215,215,110], // resistance to tipping and rolling, per unit of mass

 // hits and explosions
 impulseScale:1,
 blastScale:1,
 blastLift:.55,       // upward bias

 // dropped weapons
 dropFriction:.3,
 dropRestitution:.12,
 dropAirDrag:.999,   // speed kept
 dropRollLoss:.987,   // spin kept while touching the floor
 dropSettleSpeed:8,
 dropWedgedTicks:45,
 dropSettleSpin:.5,
 dropMass:{long:6,short:1.4}, // how weapons leave the hands: see toss.mjs

 // bodies: weights are in body-parts.mjs
 ragdollGravity:-600, // bodies fall a little slower than everything else
 ragdollStiff:.3,     // how firmly a pose is held to what the hinges allow
 ragdollEase:15,      // ticks it may take to get there from the last living pose
 ragdollLoose:.83,    // movement of the limbs against the body kept per tick
 ragdollGrip:.75,     // friction
 ragdollArmGrip:.3,  // share of it for arms, so they slide out from under a chest
 ragdollDamp:.993,    // speed kept
 ragdollCrowd:false,  // whether bodies pile up on each other. The original lets them overlap
 ragdollBounce:.05,   // bounce off props and weapons
 ragdollPasses:8,     // solver passes per tick
 ragdollLifetime:150, // ticks simulated

 // grenades: see grenade.mjs
 ...flight,
 grenadeRadius:2,
}

// A physics.json next to the map (or map.physics) can tune the feel without
// code changes. Unknown keys are ignored so old maps stay loadable.
export function makeTuning(overrides={}){
 const out={...defaults}
 for(const [k,v] of Object.entries(overrides||{}))if(k in defaults)
  out[k]=v&&typeof v==='object'&&!Array.isArray(v)?{...defaults[k],...v}:v
 return out
}
export function tuningFor(map,extra){
 const fromMap=map&&map.physics&&typeof map.physics==='object'?map.physics:{}
 return makeTuning({...fromMap,...extra})
}
