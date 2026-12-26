// What changed between two snapshots, and the later one again from the earlier and the changes.
// Snapshots are plain JSON values: a change must be too, and must not share anything with them
// that is altered later.
const plain=v=>v!==null&&typeof v==='object'
export function same(a,b){
 if(a===b)return true
 if(!plain(a)||!plain(b)||Array.isArray(a)!==Array.isArray(b))return false
 if(Array.isArray(a))return a.length===b.length&&a.every((v,j)=>same(v,b[j]))
 const keys=Object.keys(a)
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]))
}
// Positions come from 32-bit floats. Up to nine digits give back the same one, instead of seventeen.
const float=v=>typeof v==='number'&&Math.fround(v)===v
let brief=new Map()
function shorten(v){
 if(Number.isInteger(v))return v
 let s=brief.get(v)
 if(s==null){
  for(let k=6;Math.fround(s=Number(v.toPrecision(k)))!==v;)k++
  if(brief.size>4096)brief=new Map()
  brief.set(v,s)
 }
 return s
}
// [new values, changes further in, names that are gone, entries dropped from the front, new lists of 32-bit floats]
export function diff(a,b){
 const set={},inner={},gone=[],floats={},list=Array.isArray(b)
 let drop=0,lists=0
 if(list){
  // Lists of recent events lose their oldest and gain at the end.
  if(b.length&&a.length)while(drop<a.length&&drop<8&&!same(a[drop],b[0]))drop++
  if(drop===8||drop===a.length||a.length-drop>b.length)drop=0
  if(a.length-drop>b.length)return null
 }else for(const k in a)if(!Object.hasOwn(b,k))gone.push(k)
 let sets=0,inners=0
 for(const k of list?b.keys():Object.keys(b)){
  const from=list?+k+drop:k,known=list?from<a.length:Object.hasOwn(a,from),next=b[k]
  if(!known){set[k]=next;sets++;continue}
  const old=a[from]
  if(same(old,next))continue
  const deep=plain(old)&&plain(next)&&Array.isArray(old)===Array.isArray(next)&&(!Array.isArray(next)||next.some(plain))?diff(old,next):null
  if(deep){inner[k]=deep;inners++}
  else if(Array.isArray(next)&&next.every(float)&&!next.every(Number.isInteger)){floats[k]=next.map(shorten);lists++}
  else{set[k]=next;sets++}
 }
 const out=[sets?set:0,inners?inner:0,gone.length?gone:0,drop,lists?floats:0]
 while(out.length&&!out.at(-1))out.pop()
 return out
}
export function patch(a,[set,inner,gone,drop,floats]){
 const out=Array.isArray(a)?a.slice(drop||0):{...a}
 for(const k of gone||[])delete out[k]
 for(const k in inner||{})out[k]=patch(out[k],inner[k])
 for(const k in floats||{})out[k]=floats[k].map(Math.fround)
 return Object.assign(out,set||{})
}
export const copy=v=>{
 if(!plain(v))return v
 if(Array.isArray(v))return v.map(copy)
 const out={}
 for(const k in v)out[k]=copy(v[k])
 return out
}
// Updates travel numbered. Each is told as changes to one the receiver has confirmed, so a lost
// one never matters. Whoever has confirmed nothing recent gets all of it.
const kept=64
export function sender(){
 const sent=[new Map(),new Map()]
 let n=0,wires
 return {
  // The newest number so far, to check confirmations against.
  get latest(){return n},
  // Once per update, before the wires of it.
  next(){n++;wires=[new Map(),new Map()]},
  wire(side,text,confirmed){
   const mine=sent[side],ready=wires[side]
   if(!mine.has(n)){
    mine.set(n,JSON.parse(text))
    for(const old of mine.keys()){if(old>n-kept)break;mine.delete(old)}
   }
   const base=confirmed<n&&mine.has(confirmed)?confirmed:0
   let wire=ready.get(base)
   if(!wire)ready.set(base,wire=base?JSON.stringify({n,b:base,d:diff(mine.get(base),mine.get(n))}):'{"n":'+n+',"f":'+text+'}')
   return wire
  }
 }
}
export function receiver(){
 const have=new Map()
 let newest=0
 return {
  get newest(){return newest},
  clear(){have.clear();newest=0},
  // The snapshot, or nothing if it is an old one or builds on one that never came.
  read({n,b,d,f}){
   if(!(n>newest)||b&&!have.has(b))return
   const full=b?patch(have.get(b),d):f
   have.set(newest=n,full)
   for(const old of have.keys()){if(old>n-kept-1)break;have.delete(old)}
   // The game may write on what it gets.
   return copy(full)
  }
 }
}
