// The mod for the browser workers: this copy's own, runtime/public/mod.js, or one from another site that
// the page hands over after the player agreed. Without one the engine for mods is never downloaded.
export const present=code=>/^export\s/m.test(code)
// Safari does not tell the page when a worker fails while it starts. It does tell about a timer.
export const ownMod=(given=false)=>load(given).catch(error=>{
 setTimeout(()=>{throw error})
 return new Promise(()=>{})
})
// The page may answer only when asked, or the message comes before anybody listens.
const handed=()=>new Promise(resolve=>{
 addEventListener('message',function take({data}){
  if(typeof data?.mod!=='string')return
  removeEventListener('message',take);resolve(data.mod)
 })
 postMessage({wants:'mod'})
})
async function load(given){
 const get=async(name,kind)=>{
  const r=await fetch(new URL('./public/'+name,import.meta.url))
  if(!r.ok)throw Error('Missing '+name)
  return r[kind]()
 }
 const code=await (given?handed():get('mod.js','text'))
 if(!present(code)){if(given)throw Error('The mod exports nothing');return null}
 const [{sandbox},wasm]=await Promise.all([import('./sandbox.mjs'),get('quickjs.wasm','arrayBuffer')])
 return sandbox(code,{wasm})
}
// What players are told about it.
export const told=mod=>mod?{...mod.info,hash:mod.hash}:undefined
