// Builds the playable games into a folder. The server browser imports this from its pinned copy of the game,
// so both sites publish the same engine. Paths are relative to this repository, not the caller's folder.
import {copyFileSync,existsSync,lstatSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {parseEnv} from 'node:util'
import {checkAssets} from './assets.mjs'
import {pin} from './policy.js'
import {shop} from '../runtime/public/catalog.js'
import {kind,mostBytes} from './listing.js'
import {present} from '../runtime/own-mod.mjs'
import {sandbox} from '../runtime/sandbox.mjs'
import {buildSolo} from './solo/build.mjs'
import {pending} from './releases.mjs'
import {covers as modCovers} from '../runtime/public/mod-info.js'
export const root=fileURLToPath(new URL('../',import.meta.url))
export const primary=Object.keys(shop).filter(id=>shop[id].slot===0&&shop[id].cap)
export const covers=['classic-team4','classic-ak47','classic-office']
export function read(path){
  if(!lstatSync(root+path).isFile())throw Error('Expected a regular file at '+path)
  return readFileSync(root+path)
}
// This copy's own mod, started once in the sandbox so that a broken one never gets published.
export async function ownGame(){
  const code=read('runtime/public/mod.js')
  if(!present(code.toString()))return null
  if(code.length>mostBytes)throw Error('runtime/public/mod.js must be under 256 KB')
  const {info,hash}=await sandbox(code.toString(),{wasm:read('runtime/public/quickjs.wasm')})
  return {info,digest:hash,code}
}
// The listing in community.env, or null when this copy isn't published as a mod.
export async function readRelease(name,sha){
  if(!existsSync(root+'community.env'))return null
  const raw=read('community.env')
  if(raw.length>4096)throw Error('community.env must be under 4 KB')
  const data=parseEnv(raw.toString())
  if(!['true','false'].includes(data.PUBLIC))throw Error('Set PUBLIC=true or PUBLIC=false')
  if(data.PUBLIC!=='true')return null
  if(data.TYPE!==kind)throw Error('Set TYPE='+kind)
  const own=await ownGame()
  if(!own)throw Error('Put your game in runtime/public/mod.js before you publish it')
  // The long description stays in the game's own file.
  return {public:true,kind,...pin({name,sha,digest:own.digest}),info:(({about,...short})=>short)(own.info)}
}
// Modules the game pages share with the site around them. Finish every build with seal() from releases.mjs.
export function buildShared(out,live){
  checkAssets()
  mkdirSync(out+'/'+pending,{recursive:true})
  for(const file of ['project.js','policy.js','live.js','listing.js'])writeFileSync(out+'/'+pending+'/'+file,read('pages/'+file).toString().replace('../runtime/public/mod-info.js','./mod-info.js'))
  copyFileSync(root+'runtime/public/mod-info.js',out+'/'+pending+'/mod-info.js')
  for(const name of modCovers)copyFileSync(root+'runtime/public/cover-'+name+'.jpg',out+'/cover-'+name+'.jpg')
  for(const name of ['logo.png','icon.png'])copyFileSync(root+'runtime/public/'+name,out+'/'+name)
  for(const shot of covers)copyFileSync(root+'docs/screenshots/'+shot+'.jpg',out+'/'+shot+'.jpg')
  writeFileSync(out+'/'+pending+'/deployment.js','export const live='+JSON.stringify(live)+'\n')
}
export function buildGame(out,{live='off',sha}={}){
  buildShared(out,live)
  buildSolo(out,{live,sha})
}
