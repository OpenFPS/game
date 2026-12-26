// This inventory pins the reviewed pack. No directory from a fork is mounted.
import {createHash} from 'node:crypto'
import {lstatSync,readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

export function inventory(root='.',expected){
  const files=Object.create(null)
  function regular(path,dir=false){
    const stat=lstatSync(join(root,path))
    if(dir?!stat.isDirectory():!stat.isFile())throw Error('Unexpected link or special file '+path)
    return stat.size
  }
  function add(path){
    const size=regular(path)
    const record=expected?.[path]
    if(expected&&(!Object.hasOwn(expected,path)||record?.size!==size))throw Error('Unapproved asset '+path)
    const sha256=createHash('sha256').update(readFileSync(join(root,path))).digest('hex')
    if(expected&&record.sha256!==sha256)throw Error('Changed asset '+path)
    files[path]={size,sha256}
  }
  for(const dir of ['runtime','runtime/public','docs','docs/screenshots','mods'])regular(dir,true)
  for(const name of readdirSync(join(root,'runtime/public')).sort()){
    const path='runtime/public/'+name
    regular(path)
    if(/^[\w-][\w.-]*\.(js|html|css)$/.test(name)){
      if(expected&&expected[path]!=='source')throw Error('Unapproved source '+path)
      files[path]='source'
    }else add(path)
  }
  for(const name of ['hitboxes','nav','wood'])add('runtime/'+name+'.json')
  for(const name of ['classic-team4','classic-ak47','quickdraw'])add('docs/screenshots/'+name+'.jpg')
  for(const id of readdirSync(join(root,'mods'))){
    const dir='mods/'+id
    regular(dir,true)
    for(const name of readdirSync(join(root,dir))){
      if(!['config.json','rules.mjs','view.js','README.md','engine.patch'].includes(name))
        throw Error('Unsupported mod file '+dir+'/'+name)
      const size=regular(dir+'/'+name)
      if(name==='config.json'&&size>4096)throw Error('Oversized mod config '+dir)
    }
  }
  if(expected)for(const key of Object.keys(expected))if(!files[key])throw Error('Missing asset '+key)
  return files
}
export function checkAssets(){
  const root=fileURLToPath(new URL('../',import.meta.url))
  return inventory(root,JSON.parse(readFileSync(join(root,'pages/assets.lock.json'),'utf8')))
}
