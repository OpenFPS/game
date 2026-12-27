import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {partNames,weapons} from '../runtime/public/collection.js'
const read=f=>JSON.parse(readFileSync(new URL('../runtime/public/'+f,import.meta.url)))
const masks=read('parts.json'),views=read('views.json'),map=read('map.json')
// Which of the six slots each value of a selector belongs to: 0 is the base.
const slots={1:[0],2:[1],3:[0,1],4:[2],5:[0,2],6:[1,2],8:[3],9:[4],10:[5]}
const values=([,packed],count)=>{const b=Buffer.from(packed,'base64');return new Set(Array.from({length:count},(_,i)=>b[i>>1]>>4*(i&1)&15))}
test('every selector states exactly the parts it holds',()=>{
 for(const [key,entry] of Object.entries(masks)){
  let flags=0
  for(const v of values(entry,+key.split('/')[2])){
   assert.ok(!v||slots[v],key+' '+v)
   if(v)flags|=v<8?v:1<<v-5
  }
  assert.equal(entry[0],flags,key)
 }
})
test('every named part of a gun can be painted, in the hands and in the world, and none lacks a name',()=>{
 const world=code=>[...code==='knife'?map.knifeParts:map.arsenal[code]?.parts||map.actors[code==='ak47'?2:3],...map.silenced[code]||[]].filter(p=>p[0]).map(p=>'0/'+p[0]+'/')
 const hands=code=>views[code].parts.filter(p=>p[0]).map(p=>'1/'+p[0]+'/')
 for(const code of weapons)for(const list of [world(code),hands(code)]){
  const found=new Set()
  for(const [key,entry] of Object.entries(masks))if(list.some(start=>key.startsWith(start)))for(const v of values(entry,+key.split('/')[2]))for(const s of slots[v]||[])found.add(s)
  const names=partNames(code)
  // The USP frame and grip are one part, stored in both slots.
  for(let s=1;s<=5;s++)assert.equal(found.has(s),!!names[s-1]||code==='usp'&&s===2,`${code} ${list[0][0]==='0'?'world':'hands'} part ${s} ${names[s-1]||''}`)
 }
})
