import {writeFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {read,gunBounds} from '../../runtime/physics-data.mjs'

// Pack the open physics inputs: map, OPH hulls and terrain meshes. Never copy
// the server's private directory or any retired third-party solver.
export function packPhysics(dest){
  const map=JSON.parse(read('public/map.json'))
  const paths=new Set(['public/map.json'])
  // OPH index + hulls built from map meshes by runtime/oph-build.mjs.
  const ophDir=new URL('../../runtime/private/oph/',import.meta.url)
  const hulls=readdirSync(ophDir).filter(f=>f.endsWith('.oph')||f==='index.json')
  for(const f of hulls){
    if(!/^[a-f0-9]{20}\.oph$/.test(f)&&f!=='index.json')throw Error('Unexpected OPH shape '+f)
    paths.add('private/oph/'+f)
  }
  for(const [name,parts] of Object.entries(map.scenery)){
    if(!name.includes('rockcliff'))continue
    for(const [,file] of parts){
      if(!/^[-\w.]+\.bin$/.test(file))throw Error('Unexpected terrain mesh')
      paths.add('public/'+file)
    }
  }
  const bounds={}
  for(const code of ['ak47','deagle',...Object.keys(map.arsenal)])bounds[code]=gunBounds(map,code,false)
  for(const code of Object.keys(map.silenced))bounds[code+'_sil']=gunBounds(map,code,true)
  const index={},chunks=[]
  let offset=0
  for(const path of paths){
    const data=read(path),pad=(4-data.length%4)%4
    index[path]=[offset,data.length]
    chunks.push(data,Buffer.alloc(pad))
    offset+=data.length+pad
  }
  const pack=Buffer.concat(chunks)
  const hash=createHash('sha256').update(pack).digest('base64')
  writeFileSync(dest+'/physics.bin',pack)
  writeFileSync(dest+'/physics-index.js','export default '+JSON.stringify({index,bounds,hash})+'\n')
}
