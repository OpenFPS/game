import {readFileSync} from './files.js'
import manifest from './physics-index.js'
const {index,bounds,hash}=manifest
const response=await fetch(new URL('physics.bin',import.meta.url),{integrity:'sha256-'+hash})
if(!response.ok)throw Error('Failed to load physics pack')
const pack=await response.arrayBuffer()

export function read(path){
  if(!Object.hasOwn(index,path))return readFileSync(new URL(path,import.meta.url))
  const data=new Uint8Array(pack,...index[path])
  return path.endsWith('.json')?new TextDecoder().decode(data):data
}
export function gunBounds(map,code,quiet){
  return bounds[quiet&&map.silenced[code]?code+'_sil':code]
}
