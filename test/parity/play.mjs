// Runs run.mjs in its own process, as each path needs a clock of its own.
import {spawn} from 'node:child_process'
import {availableParallelism,tmpdir} from 'node:os'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
const script=fileURLToPath(new URL('run.mjs',import.meta.url))
let free=Math.max(1,availableParallelism()-1);const line=[]
// The same match is asked for by several tests, and is always the same.
const played=new Map()
export function play(path,players,env={},file){
 const key=JSON.stringify([path,players,env])
 if(file)return start(path,players,env,file)
 if(!played.has(key))played.set(key,start(path,players,env))
 return played.get(key)
}
async function start(path,players,env,file){
 if(!free)await new Promise(r=>line.push(r));else free--
 try{
  return await new Promise((ok,no)=>{
   const child=spawn(process.execPath,[script,path,players,...file?[file]:[]],{env:{...process.env,GAME_MIX:'',...env},stdio:['ignore','pipe','pipe'],timeout:120000})
   let out='',err=''
   child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>err+=d)
   child.on('close',code=>code===0?ok(JSON.parse(out.trim().split('\n').at(-1))):no(Error(`${path} stopped (${code}): ${err.slice(-1500)}`)))
  })
 }finally{line.length?line.shift()():free++}
}
const fields=(a,b,at='')=>JSON.stringify(a)===JSON.stringify(b)?[]:a&&b&&typeof a==='object'&&typeof b==='object'?
 [...new Set([...Object.keys(a),...Object.keys(b)])].flatMap(k=>fields(a[k],b[k],at?at+'.'+k:k)):[`${at}: ${JSON.stringify(a)} became ${JSON.stringify(b)}`]
// The first tick on which two matches part, and in what. Empty if they never do. `one` and `two` are arguments for play().
export async function parting(one,two){
 const [a,b]=await Promise.all([play(...one),play(...two)])
 const n=Math.max(a.hashes.length,b.hashes.length),tick=Array.from({length:n},(_,k)=>k).find(k=>a.hashes[k]!==b.hashes[k])
 if(tick===undefined)return ''
 const dir=mkdtempSync(tmpdir()+'/parity-')
 try{
  const states=await Promise.all([one,two].map(async([path,players,env],k)=>{
   await play(path,players,env,dir+'/'+k)
   return JSON.parse(gunzipSync(readFileSync(dir+'/'+k)).toString().split('\n')[tick]??'{}')
  }))
  return `tick ${tick}: `+fields(...states).slice(0,12).join('; ')
 }finally{rmSync(dir,{recursive:true})}
}
