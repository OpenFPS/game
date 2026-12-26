import {test} from 'node:test'
import assert from 'node:assert/strict'
import {endpoints,localOrigin,parseRooms} from '../pages/live.js'
test('live launch routes are fixed and isolated by deployment',()=>{
  const origin='https://counter-strike.community'
  assert.equal(endpoints('off',origin),undefined)
  assert.equal(endpoints('public',localOrigin),undefined)
  for(const other of ['https://other.github.io','https://counter-strike-community.github.io'])assert.equal(endpoints('public',other),undefined)
  assert.equal(endpoints('local',origin),undefined)
  assert.equal(endpoints('public',origin).api,'https://api.counter-strike.community/v1/rooms')
  assert.equal(endpoints('public',origin).socket('classic'),'wss://api.counter-strike.community/v1/play/classic')
  assert.equal(endpoints('local',localOrigin).socket('quickdraw'),'ws://127.0.0.1:8912/v1/play/quickdraw')
  assert.equal(endpoints('public',origin).socket('https://example.com'),null)
})
test('discovery only accepts consistent occupancy and discards launch data',()=>{
  const r={id:'classic',capacity:10,players:2,active:true,url:'https://example.com'}
  const parse=(...rooms)=>parseRooms({version:1,rooms})
  assert.deepEqual(parse(r).get('classic'),{capacity:10,players:2,active:true})
  assert.throws(()=>parse(r,r))
  for(const bad of [{players:-1},{capacity:11},{capacity:3},{players:11},{active:false},{id:'other'}])
    assert.throws(()=>parse({...r,...bad}))
})
test('community sockets use only bounded release keys on the range host',()=>{
  const origin='https://counter-strike.community'
  const service=endpoints('public',origin)
  const id='range-'+'c'.repeat(64)
  assert.equal(service.socket(id),'wss://api.counter-strike.community/v1/play/quickdraw?room='+id)
  assert.equal(service.socket(id+'&url=bad'),null)
  const match={players:0,active:false,capacity:10}
  const parse=(...ids)=>parseRooms({version:1,rooms:ids.map(id=>({...match,id}))})
  assert.deepEqual(parse(id).get(id),match)
  assert.throws(()=>parse(id,id))
  assert.throws(()=>parse(id,id.replaceAll('c','b'),id.replaceAll('c','d')))
})
test('named sessions keep the correct transport, name and fixed origins',()=>{
  const key='classic-'+'1'.repeat(32)
  const service=endpoints('public','https://counter-strike.community')
  assert.equal(service.socket(key),'wss://api.counter-strike.community/v1/play/classic?session='+key)
  assert.equal(service.socket(key+'?host=1'),null)
  assert.equal(endpoints('public','https://other.counter-strike.community'),undefined)
  const read=name=>parseRooms({version:1,rooms:[{id:key,name,players:1,capacity:4,active:true}]})
  assert.equal(read('Arena').get(key).name,'Arena')
  for(const bad of ['','a'.repeat(33),'\u202efoo',null])assert.throws(()=>read(bad))
})
test('room admission rejects mixed or invalid links before prompting for credentials',async()=>{
  const {launch}=await import('../pages/live.js')
  const site='https://counter-strike.community'
  const id='classic-'+'b'.repeat(32)
  const check=(query,origin=site)=>launch('public',origin,'classic',new URLSearchParams(query))
  assert.equal(check(''),null)
  assert.equal(check('host=1'),'wss://api.counter-strike.community/v1/play/classic?session=new')
  assert.equal(check('private=1&session='+id),'wss://api.counter-strike.community/v1/play/classic?session='+id)
  assert.throws(()=>check('host=1','http://counter-strike.community'))
  for(const bad of ['private=1','host=1&session='+id,'host=1&host=1','session=','room=other','live=1&preset={}'])
    assert.throws(()=>check(bad))
})

test('match commands stay flat across both network transports',async()=>{
  const {validCommand}=await import('../runtime/input.mjs')
  assert(validCommand({team:1,name:'Player',size:5}))
  assert(validCommand({customize:{skin:0,code:'scout'}}))
  assert(validCommand({round:2,seq:1,pitch:0,fire:true}))
  for(const invalid of [null,[],{pitch:{}},{customize:{skin:[]}},{name:['player']},{seq:Infinity}])
    assert.equal(validCommand(invalid),false)
})
