// The site puts the browser modules in one folder (pages/solo/build.mjs). Find them where they are.
// Older commits, to compare with, also have mods/quickdraw, config.js and preset.js.
import {existsSync} from 'node:fs'
const root=new URL(process.env.PARITY_ROOT??'../../',import.meta.url)
const places=[['pages/solo/',''],['runtime/public/',''],['runtime/','.mjs'],['mods/quickdraw/','.mjs']]
export async function resolve(name,context,next){
 if(context.parentURL?.startsWith(new URL('pages/solo/',root).href)&&/^\.\.?\//.test(name)){
  if(name==='./config.js')return {url:'data:text/javascript,export default {}',shortCircuit:true}
  if(/^(\.\.\/)+(policy|preset)\.js$/.test(name))return next(new URL('pages/'+name.split('/').pop(),root).href,context)
  const file=name.split('/').pop().replace(/\.js$/,'')
  const [dir,ext]=places.find(([dir,ext])=>existsSync(new URL(dir+file+(ext||'.js'),root)))
  return next(new URL(dir+file+(ext||'.js'),root).href,context)
 }
 return next(name,context)
}
// The build writes the release into this file. Rooms only admit browsers of the same one.
export async function load(url,context,next){
 const out=await next(url,context)
 return url.endsWith('/pages/solo/peers.js')?{...out,source:String(out.source).replace('__RELEASE__','0'.repeat(40))}:out
}
