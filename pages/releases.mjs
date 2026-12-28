// Every release gets its own folder, r/<id>/, for all that must match: scripts, styles, map data.
// A page names one release, so a page cached before an update never mixes with newer files. Media
// named by its content stays in engine/public/, shared by all releases.
import {copyFileSync,cpSync,existsSync,mkdirSync,readFileSync,readdirSync,renameSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {dirname} from 'node:path'
export const pending='r/pending'
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const list=dir=>readdirSync(dir,{recursive:true,withFileTypes:true}).filter(f=>f.isFile())
  .map(f=>(f.parentPath+'/'+f.name).slice(dir.length+1)).sort()
const shared=/^engine\/public\/[0-9a-f]{20}\.[a-z0-9]+$/
// The file of a mod, for links and lists that still name an earlier version of a game.
const game=/^mods\/[0-9a-f]{64}\.js$/
const own=/^r\/[0-9a-f]{12}\/[-\w./]+$/

// Names the finished release after its contents and points the pages at it.
export function seal(out){
  const id=hash(list(out+'/'+pending).map(f=>f+hash(readFileSync(out+'/'+pending+'/'+f))).join('\n')).slice(0,12)
  renameSync(out+'/'+pending,out+'/r/'+id)
  for(const file of list(out).filter(f=>f.endsWith('.html'))){
    const page=readFileSync(out+'/'+file,'utf8')
    if(page.includes(pending))writeFileSync(out+'/'+file,page.replaceAll(pending,'r/'+id))
  }
  const files=Object.fromEntries(list(out).filter(f=>shared.test(f)||own.test(f)||game.test(f)).map(f=>[f,hash(readFileSync(out+'/'+f))]))
  writeFileSync(out+'/releases.json',JSON.stringify([{id,files}]))
  return id
}

// Copies the last releases from the published site into the new one, for pages still open or cached.
// `load(path)` returns the bytes, or null when the site has no such file.
export async function keep(out,load,count=3){
  const [now]=JSON.parse(readFileSync(out+'/releases.json')),listed=await load('releases.json')
  if(!listed)return legacy(out,now.id)
  const old=JSON.parse(listed).filter(r=>r.id!==now.id).slice(0,count)
  const wanted=new Map(),plays=existsSync(out+'/mods')
  for(const {id,files} of old){
    if(!/^[0-9a-f]{12}$/.test(id))throw Error('Bad release '+id)
    for(const [path,sum] of Object.entries(files)){
      // Somebody who stops publishing a game takes the earlier versions down as well.
      if(game.test(path)&&!plays)continue
      if(path.includes('..')||!shared.test(path)&&!game.test(path)&&!(own.test(path)&&path.startsWith('r/'+id+'/')))throw Error('Bad path '+path)
      if(!existsSync(out+'/'+path))wanted.set(path,sum)
    }
  }
  const queue=[...wanted]
  await Promise.all(Array.from({length:12},async()=>{
    for(let next;next=queue.pop();){
      const [path,sum]=next,bytes=await load(path)
      if(!bytes||hash(bytes)!==sum)throw Error('The published '+path+' is missing or changed')
      mkdirSync(dirname(out+'/'+path),{recursive:true});writeFileSync(out+'/'+path,bytes)
    }
  }))
  writeFileSync(out+'/releases.json',JSON.stringify([now,...old]))
  return old.map(r=>r.id)
}

// Sites from before releases had folders: their cached pages look for everything at the root.
function legacy(out,id){
  for(const file of list(out+'/r/'+id)){
    const to=out+'/'+file
    if(existsSync(to))continue
    mkdirSync(dirname(to),{recursive:true})
    if(file.endsWith('.css'))writeFileSync(to,readFileSync(out+'/r/'+id+'/'+file,'utf8').replaceAll('../../../../engine/public/',''))
    else copyFileSync(out+'/r/'+id+'/'+file,to)
  }
  return []
}
