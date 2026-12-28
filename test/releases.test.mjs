// Pages caches files for ten minutes, so a visitor can hold an old page when a new release goes out.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {keep,pending,seal} from '../pages/releases.mjs'
const media=k=>'engine/public/'+String(k).repeat(20)+'.bin'
function site(t,version,...files){
 const out=mkdtempSync(join(tmpdir(),'release-'));t.after(()=>rmSync(out,{recursive:true}))
 const put=(path,text)=>{mkdirSync(dirname(out+'/'+path),{recursive:true});writeFileSync(out+'/'+path,text)}
 put(pending+'/engine/public/game.js','version '+version)
 put(pending+'/engine/public/style.css','a{src:url(../../../../engine/public/logo.png)}')
 put('dust2/index.html','<script src="../'+pending+'/engine/public/game.js">')
 for(const k of files)put(media(k),'media '+k)
 return {out,id:seal(out),read:path=>readFileSync(out+'/'+path,'utf8'),load:async path=>existsSync(out+'/'+path)?readFileSync(out+'/'+path):null}
}
test('a release is named after its contents, and its pages point at it',t=>{
 const a=site(t,1),same=site(t,1),b=site(t,2)
 assert.equal(a.id,same.id);assert.notEqual(a.id,b.id)
 assert.equal(a.read('dust2/index.html'),`<script src="../r/${a.id}/engine/public/game.js">`)
 assert(!existsSync(a.out+'/'+pending))
})
test('the last three releases stay, with media only they use',async t=>{
 let last=site(t,0,1,2);const ids=[last.id]
 for(let k=1;k<6;k++){
  const next=site(t,k,2,k+2)
  const kept=await keep(next.out,last.load)
  assert.deepEqual(kept,ids.slice(0,3))
  for(const [age,id] of kept.entries())assert.equal(next.read(`r/${id}/engine/public/game.js`),'version '+(k-1-age))
  if(k===1)assert.equal(next.read(media(1)),'media 1')
  if(k===5){assert(!existsSync(next.out+'/'+media(1)));assert(!existsSync(next.out+'/r/'+ids.at(-1)))}
  ids.unshift(next.id);last=next
 }
})
test('publishing the same release again keeps the others',async t=>{
 const a=site(t,1),b=site(t,2);await keep(b.out,a.load)
 const again=site(t,2);assert.deepEqual(await keep(again.out,b.load),[a.id])
})
test('earlier versions of a game stay, until its maker stops publishing',async t=>{
 const mod=k=>'mods/'+String(k).repeat(64)+'.js',game=(k,v)=>{const s=site(t,v);mkdirSync(s.out+'/mods');writeFileSync(s.out+'/'+mod(k),'game '+k);rmSync(s.out+'/r/'+s.id,{recursive:true})
  mkdirSync(s.out+'/'+pending,{recursive:true});writeFileSync(s.out+'/'+pending+'/x.js','x'+v);s.id=seal(s.out);return s}
 const a=game(1,1),b=game(2,2);await keep(b.out,a.load)
 assert.equal(b.read(mod(1)),'game 1');assert.equal(b.read(mod(2)),'game 2')
 const none=site(t,3);await keep(none.out,b.load);assert(!existsSync(none.out+'/mods'))
})
test('a changed, missing or misplaced file stops the release',async t=>{
 const a=site(t,1),b=site(t,2),path=`r/${a.id}/engine/public/game.js`
 await assert.rejects(keep(b.out,async p=>p===path?Buffer.from('changed'):a.load(p)),/missing or changed/)
 await assert.rejects(keep(b.out,async p=>p===path?null:a.load(p)),/missing or changed/)
 for(const bad of ['index.html','r/'+a.id+'/../../index.html','r/'+'0'.repeat(12)+'/x.js'])
  await assert.rejects(keep(b.out,async()=>Buffer.from(JSON.stringify([{id:a.id,files:{[bad]:''}}]))),/Bad path/)
})
test('pages from before release folders still find their files',async t=>{
 const a=site(t,1);assert.deepEqual(await keep(a.out,async()=>null),[])
 assert.equal(a.read('engine/public/game.js'),'version 1')
 assert.equal(a.read('engine/public/style.css'),'a{src:url(logo.png)}')
})
