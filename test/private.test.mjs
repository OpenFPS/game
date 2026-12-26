import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter,once} from 'node:events'
import {sessions} from '../runtime/sessions.mjs'

test('private room handles simultaneous admissions and rejects incorrect passwords',{timeout:10000},async()=>{
  let key
  const service=sessions('classic','map',async session=>{
    key='/v1/play/classic?session='+session.id
    return {accept(ws){ws.emit('admitted',true)}}
  })
  function connect(url,password){
    const ws=new EventEmitter()
    ws.readyState=1
    ws.terminate=()=>ws.close(1006)
    ws.close=code=>{ws.readyState=3;ws.emit('close');ws.emit('admitted',code)}
    const result=once(ws,'admitted').then(([status])=>status)
    service.accept(ws,{url})
    ws.emit('message',JSON.stringify({geo:'map',roomName:'Fixture',password}))
    return result
  }
  const password='test-only-password'
  assert.equal(await connect('/v1/play/classic?session=new',password),true)
  assert.deepEqual(await Promise.all([password,'bad-password',password,password].map(p=>connect(key,p))),[true,4003,true,true])
})
