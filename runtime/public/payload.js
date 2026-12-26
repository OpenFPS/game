import {unpack} from './unpack.js'
// Share manifests across modules and reject HTTP errors before parsing. They describe this version
// of the game, so they are found next to its scripts. Media is found next to the page.
const manifests=new Map()
async function request(name){
 const response=await fetch(name)
 if(!response.ok)throw Error(String(name).split('/').pop()+' · HTTP '+response.status)
 return response
}
export function manifest(name){
 if(!manifests.has(name))manifests.set(name,request(new URL(name,import.meta.url)).then(r=>r.json()))
 return manifests.get(name)
}
export async function binary(name){
 const bytes=await unpack(await (await request(name)).arrayBuffer())
 if(!bytes.byteLength)throw Error('Empty asset '+name)
 return bytes
}
export async function prepare(tasks,progress){
 let next=0,done=0,failed=false
 async function worker(){
  while(!failed&&next<tasks.length){
   const task=tasks[next++]
   try{await task()}catch(e){failed=true;throw e}
   if(!failed)progress(++done,tasks.length)
  }
 }
 await Promise.all(Array.from({length:4},worker))
}
// Optional work after the lobby opens. One failure must not stop the rest.
export async function background(tasks,workers){
 let next=0,complete=true
 async function worker(){
  while(next<tasks.length){
   const task=tasks[next++]
   try{await task()}catch(error){complete=false;console.warn('Will retry when needed · '+error.message)}
  }
 }
 await Promise.all(Array.from({length:workers},worker))
 return complete
}
