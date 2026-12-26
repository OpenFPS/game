import {newQuickJSWASMModuleFromVariant,newVariant,DefaultIntrinsics} from 'quickjs-emscripten-core'
import {QuickJSFFI} from '@jitl/quickjs-wasmfile-release-sync/ffi'
import load from 'glue'
const base={type:'sync',importFFI:async()=>QuickJSFFI,importModuleLoader:async()=>load}
// A fresh engine from the metered program, with at most 32 MB of its own. See runtime/sandbox.mjs.
export async function start(program){
 let fuel
 const wasmMemory=new WebAssembly.Memory({initial:256,maximum:512})
 const quick=await newQuickJSWASMModuleFromVariant(newVariant(base,{wasmMemory,emscriptenModule:{instantiateWasm(imports,done){
  WebAssembly.instantiate(program,imports).then(instance=>{fuel=instance.exports.fuel;done(instance,program)})
  return {}
 }}}))
 return {quick,fuel,intrinsics:DefaultIntrinsics}
}
