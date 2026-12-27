import test from 'node:test'
import assert from 'node:assert/strict'
import {Match} from '../runtime/match.mjs'
import {snapshot} from '../runtime/snapshot.mjs'
const names=['A','B']
test('the summary after dying says who and what took your health',()=>{
 const m=new Match(1,0),[a,b]=m.players
 const hold=[{yaw:0,pitch:0,f:0,r:0},{yaw:0,pitch:0,f:0,r:0}]
 a.p[2]+=60;a.p[5]=-640;a.p[6]=0 // A hard landing.
 for(let i=0;i<60&&a.hp===100;i++)m.step(hold)
 const fell=100-a.hp
 assert(fell>0&&fell<100);assert.deepEqual(a.taken,{fall:{damage:fell,hits:1,weapons:['fall']}})
 m.thrown.push({p:[a.p[0]+60,a.p[1],a.p[2]+20],v:[0,0,0],born:m.frame,fuse:1,owner:b.id,kind:'he'})
 const before=a.hp;m.step(hold)
 assert(a.hp<before);assert.deepEqual(a.taken[b.id],{damage:before-a.hp,hits:1,weapons:['he']})
 assert.equal(b.dealt[a.id].damage,a.taken[b.id].damage,'Both sides are told the same')
 const all=structuredClone(a.taken)
 const seen=()=>JSON.parse(snapshot(m,names,[true,true],[0,0],0)).players[0].taken
 assert.equal(seen(),undefined,'Only once you are dead')
 a.hp=0;assert.deepEqual(seen(),all)
 m.reset();assert.deepEqual(m.players[0].taken,{})
})
