// What crosses over from somebody else's site, and what a link to their game may say.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {asked,fetchMod,link,listing,mostBytes} from '../pages/listing.js'
import {ownGame} from '../pages/game.mjs'
const code='export const createMode=()=>({}) // \ufeffé',hash=createHash('sha256').update(code).digest('hex')
const record={public:true,kind:'mod-v1',name:'Someone/gun-game',sha:'a'.repeat(40),digest:hash,info:{name:'Gun game',version:'1.0.0',description:'',uses:['weapons']}}
test('a listing holds only checked data',()=>{
 const l=listing({...record,url:'https://example.com',info:{...record.info,extra:1}})
 assert.deepEqual(l,{name:record.name,sha:record.sha,digest:hash,kind:'mod-v1',info:record.info})
 for(const bad of [null,{},{public:false},{kind:'range-v1'},{name:'../x'},{name:'a/b.github.io'},{digest:'x'},{sha:'1'},{info:null},{info:{...record.info,name:'a\u202eb'}},{info:{...record.info,name:'x'.repeat(33)}},{info:{...record.info,uses:['files']}}])
  assert.throws(()=>listing(bad&&Object.keys(bad).length?{...record,...bad}:bad),undefined,JSON.stringify(bad))
})
test('a link names one version of one game',()=>{
 assert.equal(asked(new URLSearchParams('live=1')),null)
 assert.deepEqual(asked(new URLSearchParams(link(record))),{name:record.name,digest:hash})
 for(const bad of ['mod=a/b','v='+hash,'mod=a/b&v=1','mod=https://x.y/z&v='+hash,'mod=a/b&mod=c/d&v='+hash,'mod=a/b&v='+hash+'&v='+hash,'mod=a/..&v='+hash])
  assert.throws(()=>asked(new URLSearchParams(bad)),undefined,bad)
})
test('only the named file from the maker’s own site is taken',async t=>{
 const real=globalThis.fetch;t.after(()=>{globalThis.fetch=real})
 const urls=[],answer=body=>{globalThis.fetch=async(url,o)=>{urls.push(url);assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');return new Response(body)}}
 answer(code);assert.equal(await fetchMod(record),code)
 assert.deepEqual(urls,['https://someone.github.io/gun-game/mods/'+hash+'.js'])
 answer(code+' ');await assert.rejects(fetchMod(record),/not the one/)
 answer('x'.repeat(mostBytes+1));await assert.rejects(fetchMod(record),/taken down/)
 globalThis.fetch=async()=>new Response('',{status:404});await assert.rejects(fetchMod(record),/taken down/)
})
test('this copy’s own game starts, if it has one',async()=>{
 const own=await ownGame()
 if(own)assert.deepEqual(own.info,listing({...record,digest:own.digest,info:own.info}).info)
})
