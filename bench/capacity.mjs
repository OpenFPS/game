// How many full 5v5 matches does one host process carry before its ticks run late?
import host from './host.mjs'
export default async()=>{
 const out={}
 for(let rooms=2;rooms<=16;rooms+=2){
  const r=await host({seconds:8,rooms}),late=r['host: ticks over 4 ms late (%)']
  out[`capacity: ${rooms} matches, one core (%)`]=r['host: one core (%)'];out[`capacity: ${rooms} matches, late ticks (%)`]=late
  if(late>1)break
 }
 return out
}
