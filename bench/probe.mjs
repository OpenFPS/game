// Loaded into the match host: what it costs, and how late its ticks are.
import {performance} from 'node:perf_hooks'
const {Match}=await import(new URL('../runtime/match.mjs',import.meta.url))
const step=Match.prototype.step,took=[],late=[],last=new WeakMap()
Match.prototype.step=function(i){
 const t=performance.now(),before=last.get(this)
 step.call(this,i)
 took.push(performance.now()-t)
 // A tick is late by what it runs over its sixtieth of a second.
 if(before)late.push(Math.max(0,t-before-1000/60))
 last.set(this,t)
}
let gc=0
new PerformanceObserver(l=>{for(const e of l.getEntries())gc+=e.duration}).observe({entryTypes:['gc']})
process.on('message',m=>{
 if(m==='start'){took.length=late.length=0;gc=0;process.cpu=process.cpuUsage();process.began=performance.now()}
 if(m==='stop'){
  const {user,system}=process.cpuUsage(process.cpu),ms=performance.now()-process.began
  process.send({bench:{cpu:(user+system)/10/ms,gc:100*gc/ms,took,late,heap:process.memoryUsage().heapUsed/1048576,rss:process.memoryUsage().rss/1048576}})
 }
})
