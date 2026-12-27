// The mod of this copy of the game, runtime/public/mod.js, for the browser workers. Without one the
// engine for mods is never downloaded.
export const present=code=>/^export\s/m.test(code)
// Safari does not tell the page when a worker fails while it starts. It does tell about a timer.
export const ownMod=()=>load().catch(error=>{
 setTimeout(()=>{throw error})
 return new Promise(()=>{})
})
async function load(){
 const get=async(name,kind)=>{
  const r=await fetch(new URL('./public/'+name,import.meta.url))
  if(!r.ok)throw Error('Missing '+name)
  return r[kind]()
 }
 const code=await get('mod.js','text')
 if(!present(code))return null
 const [{sandbox},wasm]=await Promise.all([import('./sandbox.mjs'),get('quickjs.wasm','arrayBuffer')])
 return sandbox(code,{wasm})
}
// What players are told about it.
export const told=mod=>mod?{...mod.info,hash:mod.hash}:undefined
