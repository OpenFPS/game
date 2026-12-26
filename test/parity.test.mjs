// The same commands give the same match, whichever way they arrive.
import {describe,test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {play,parting} from './parity/play.mjs'
import {length} from './parity/script.mjs'
const installed=existsSync(new URL('../runtime/node_modules/@roamhq/wrtc',import.meta.url))
const skip=!installed&&!process.env.CI&&'Run npm ci --prefix runtime for the WebRTC paths'
const same=async(path,players,mix)=>assert.equal(await parting(['direct',players,{GAME_MIX:mix}],[path,players,{GAME_MIX:mix}]),'')
describe('parity',{concurrency:true,timeout:300000},()=>{
test('the recorded match has everything in it',async()=>{
 const {did,hashes}=await play('direct',2)
 assert.equal(hashes.length,length)
 for(const id of [0,1])for(const what of ['awp','xm1014','deagle','knife'])assert.ok(did[id+' '+what]>1,id+' used '+what)
 for(const what of ['0 ak47','1 m4a1','1 famas','0 threw he','1 threw flash','0 threw smoke','dropped ak47','planted','CT  /  Bomb defused','T  /  Elimination','died 1'])assert.ok(did[what],what)
 for(const what of ['hurt 0','hurt 1','blinded 0','blinded 1','props moved','through a wall','reloaded','fell 0'])assert.ok(did[what],what)
 assert.ok(!did['fell 1'],'a fall just short of hurting')
})
test('a command that is off by a millionth is noticed',async()=>{
 assert.match(await parting(['direct',1],['direct',1,{PARITY_SLIP:'700'}]),/^tick 700: .*yaw/)
})
test('solo practice',()=>same('solo',1,''))
for(const mix of ['','0','1'])test('public match, mix '+(mix||'as usual'),{skip},()=>same('public',2,mix))
for(const mix of ['','0','1'])test('LAN over WebRTC, mix '+(mix||'as usual'),{skip},()=>same('lan',2,mix))
for(const mix of ['','0','1'])test('public match over WebRTC, mix '+(mix||'as usual'),{skip},()=>same('public-rtc',2,mix))
test('LAN over WebSocket',{skip},()=>same('lan-ws',2,''))
test('friends room, direct',{skip},()=>same('friends',2,''))
test('friends room, relayed',{skip},()=>same('relay',2,''))
test('friends room without a server',{skip},()=>same('codes',2,''))
test('friends room, the host alone',{skip},()=>same('friends',1,''))
test('Source, CS:GO and the mix between them are three different games',async()=>{
 const last=await Promise.all(['','0','1'].map(async GAME_MIX=>(await play('direct',2,{GAME_MIX})).hashes.at(-1)))
 assert.equal(new Set(last).size,3)
})
})
