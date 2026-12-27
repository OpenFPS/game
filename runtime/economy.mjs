import {calm} from './public/recoil.js'
import {shop,gunOf,price,unavailable,drawTicks} from './public/catalog.js'
export const credit=(a,n)=>{a.cash=Math.min(16000,a.cash+n)}
export function loadout(a,prev){
 const alive=!!prev?.hp
 const carry=k=>alive?prev[k]:false
 a.suppressed=alive?{...prev.suppressed}:{m4a1:true,usp:true}
 a.modes=alive?{...prev.modes}:{};a.burstLeft=0
 a.attach=0;Object.assign(a,calm());a.burst=a.heat=0;a.rest=90
 a.cash=prev?.cash??800
 // A gun you picked up keeps its last owner's skin for that round only. From here on it wears yours.
 a.picked=[]
 a.loadout=carry('loadout')||[null,a.team?'usp':'glock18']
 a.loadout[1]??=a.team?'usp':'glock18'
 a.weapon=a.loadout[0]?0:1
 const item=gunOf(a,a.loadout[a.weapon]),sidearm=gunOf(a,a.loadout[1])
 a.ammo=item.cap;a.reserve=item.reserve
 a.spare=a.weapon?[0,0]:[sidearm.cap,sidearm.reserve]
 a.grenades=carry('grenades')||{he:0,flash:0,smoke:0}
 a.nv=carry('nv')
 a.rebuy=prev?.bought?.length?prev.bought:prev?.rebuy||[]
 a.bought=[]
 a.kit=carry('kit');a.helmet=carry('helmet');a.armor=carry('armor')||0
 a.bloom=0;a.blind=0;a.tag=1;a.slow=[1,1];a.shaken=1;a.throwDelay=0
}
export function buyTime(m,a,zones){
 if(!a.hp||m.result||m.bomb)return 0
 const z=zones[a.team?'*3':'*4']
 if(![0,1,2].every(i=>a.p[i]>=z[i]-1&&a.p[i]<=z[i+3]+1))return 0
 return Math.max(0,Math.ceil((m.freeze+25*60-m.frame)/60))
}
export function purchase(a,id){
 if(!Object.hasOwn(shop,id))return 'Unknown item'
 const item=gunOf(a,id),reason=unavailable(a,item)
 if(reason)return reason
 a.cash-=price(a,item)
 if(item.cap)a.bought=a.bought.filter(k=>shop[k].slot!==item.slot)
 if(id==='helmet')a.bought=a.bought.filter(k=>k!=='vest')
 if(!['primary','secondary'].includes(id))a.bought.push(id)
 if(item.cap){
  a.c4=a.knife=false;a.attach=0;a.burstLeft=0
  if(a.picked)a.picked[item.slot]=null
  a.loadout[item.slot]=id
  if(item.slot!==a.weapon)a.spare=[a.ammo,a.reserve]
  a.weapon=item.slot;a.ammo=item.cap;a.reserve=item.reserve;a.reload=0;a.delay=Math.max(0,a.throwDelay-24)+drawTicks(id,a)
 }else if(id==='nv')a.nv=true
 else if(id==='kit')a.kit=true
 else if(id==='helmet'||id==='vest'){a.armor=100;if(id==='helmet')a.helmet=true}
 else if(item.group==='Grenades')a.grenades[id]++
 else{
  const slot=Number(id==='secondary'),max=gunOf(a,a.loadout[slot]).reserve
  if(slot===a.weapon)a.reserve=max
  else a.spare[1]=max
 }
 return ''
}
export function damage(victim,amount,region,armorRatio,carry){
 if(!(amount>0))return
 const protectedHit=region!=='leg'&&region!=='foot'&&(region!=='head'||victim.helmet)
 if(victim.armor&&protectedHit){
  // One point of Kevlar can absorb at most two points of incoming damage.
  const saved=Math.min(2*victim.armor,amount*(1-.5*armorRatio))
  // Decimal armor ratios can overshoot an exact integer by a few ulps.
  victim.armor-=Math.ceil(saved*.5-1e-10)
  if(!victim.armor)victim.helmet=false
  amount-=saved
 }
 // Pellets share fractional HP only within one shell against one victim.
 if(carry)amount+=carry.hp
 const whole=Math.floor(amount+1e-10)
 if(carry)carry.hp=amount-whole
 victim.hp=Math.max(0,victim.hp-Math.max(1,whole))
}
