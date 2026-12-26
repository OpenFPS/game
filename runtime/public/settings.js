// Embedded browsers and private windows can deny access or exhaust quota.
// Keep the current tab usable even when a preference cannot be persisted.
const temporary=new Map()
export const preferences={
 getItem(key){
  if(temporary.has(key))return temporary.get(key)
  try{return localStorage.getItem(key)}catch{return null}
 },
 setItem(key,value){
  try{
   localStorage.setItem(key,value)
   temporary.delete(key)
  }catch{temporary.set(key,String(value))}
 }
}
