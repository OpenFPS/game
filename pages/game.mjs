// Builds the playable games into a folder. The server browser imports this from its pinned copy of the game,
// so both sites publish the same engine. Paths are relative to this repository, not the caller's folder.
import {copyFileSync,existsSync,lstatSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {parseEnv} from 'node:util'
import {checkAssets} from './assets.mjs'
import {pin,metadata,digest} from './policy.js'
import {preset} from './preset.js'
import {shop} from '../runtime/public/catalog.js'
import {buildSolo} from './solo/build.mjs'
import {pending} from './releases.mjs'
export const root=fileURLToPath(new URL('../',import.meta.url))
export const primary=Object.keys(shop).filter(id=>shop[id].slot===0&&shop[id].cap)
export const covers=['classic-team4','classic-ak47','quickdraw']
export function read(path){
  if(!lstatSync(root+path).isFile())throw Error('Expected a regular file at '+path)
  return readFileSync(root+path)
}
// The listing in community.env, or null when this copy isn't published as a mod.
export async function readRelease(name,sha){
  if(!existsSync(root+'community.env'))return {release:null,standalone:false}
  const raw=read('community.env')
  if(raw.length>4096)throw Error('community.env must be under 4 KB')
  const data=parseEnv(raw.toString())
  if(!['true','false'].includes(data.PUBLIC))throw Error('Set PUBLIC=true or PUBLIC=false')
  if(data.PUBLIC!=='true')return {release:null,standalone:false}
  if(data.TYPE!=='range-v1')throw Error('Only range-v1 SDK presets may be published')
  const id=data.MOD||'quickdraw'
  if(!/^[a-z][a-z0-9-]{0,31}$/.test(id)||!lstatSync(root+'mods/'+id).isDirectory())throw Error('Invalid mod folder')
  const config=preset(JSON.parse(read('mods/'+id+'/config.json')),primary)
  const hash=await digest(Buffer.from(JSON.stringify(config)))
  return {standalone:data.STANDALONE==='true',
    release:{multiplayer:data.MULTIPLAYER==='true',...metadata(data),...pin({name,sha,digest:hash}),public:true,kind:data.TYPE,config}}
}
// Modules the game pages share with the site around them. Finish every build with seal() from releases.mjs.
export function buildShared(out,live){
  checkAssets()
  mkdirSync(out+'/'+pending,{recursive:true})
  for(const file of ['project.js','policy.js','live.js','preset.js'])writeFileSync(out+'/'+pending+'/'+file,read('pages/'+file))
  for(const shot of covers)copyFileSync(root+'docs/screenshots/'+shot+'.jpg',out+'/'+shot+'.jpg')
  writeFileSync(out+'/'+pending+'/deployment.js','export const live='+JSON.stringify(live)+'\n')
}
export function buildGame(out,{live='off',sha,standalone=null}={}){
  buildShared(out,live)
  buildSolo(out,{live,sha,standalone})
}
