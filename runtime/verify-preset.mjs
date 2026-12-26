// Run with node runtime/verify-preset.mjs after npm ci --prefix runtime.
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {resolve} from 'node:path'
import {WebSocket} from 'ws'
import map from './public/map.json' with {type:'json'}
import config from '../mods/quickdraw/config.json' with {type:'json'}
const origin='http://127.0.0.1:8091'
const room='range-'+'a'.repeat(64)
const preset={...config,title:'Integration drill',goal:6}
const url='ws://127.0.0.1:18912/v1/play/quickdraw'
const host=fork(resolve('runtime/server.mjs'),[],{cwd:resolve('runtime'),env:{
  PORT:'18912',LIVE_MODE:'quickdraw',LIVE_ORIGIN:origin,RANGE_DIR:resolve('mods/quickdraw')
}})
const signal=AbortSignal.timeout(20000)
async function until(check){
  while(true){
    const [report]=await once(host,'message',{signal})
    if(check(report))return
  }
}
async function play(path,title){
  const ws=new WebSocket(url+path,{origin})
  await once(ws,'open',{signal})
  ws.send(JSON.stringify({geo:map.geo}))
  const [raw]=await once(ws,'message',{signal})
  assert.equal(JSON.parse(raw).range.title,title)
  ws.send(JSON.stringify({direct:true}))
  await once(ws,'message',{signal})
  ws.send(JSON.stringify({name:'Test',team:0}))
  return ws
}
try{
  await until(r=>r.ready)
  host.send({presets:[{room,preset}]})
  await until(r=>r.room===room)
  const stock=await play('',config.title)
  const extra=await play('?room='+room,preset.title)
  await until(r=>r.room===room&&r.players===1)
  host.send({presets:[]})
  await until(r=>r.room===room&&r.players===1)
  assert.equal(stock.readyState,WebSocket.OPEN)
  const removed=new WebSocket(url+'?room='+room,{origin})
  const [err]=await once(removed,'error',{signal})
  assert.match(err.message,/401/)
  const [frame]=await once(extra,'message',{signal})
  assert.equal(JSON.parse(frame).human.filter(Boolean).length,1)
  extra.close()
  stock.close()
  console.log('Independent preset join, active match drain, stale socket denial and stock room isolation passed')
}finally{host.kill()}
