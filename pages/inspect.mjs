// Looks inside every game asset. assets.mjs proves a file is the one that was reviewed; this proves a new or changed
// file is a real texture, sound, font or model before anyone reviews it. Files are parsed as data and never run.
//   node pages/inspect.mjs [folder] [--base trusted-folder]
// With --base, files that differ from the trusted copy get the stricter rules for new submissions.
import {createHash} from 'node:crypto'
import {appendFileSync,existsSync,lstatSync,readFileSync,readdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {crc32,inflateSync} from 'node:zlib'
import {findHidden} from './hidden.mjs'
import {suspectText} from './suspect.mjs'
import {maps} from '../runtime/public/maps.js'

const MB=2**20
const LIMIT={bin:48*MB,wav:16*MB,mp3:16*MB,jpg:8*MB,png:8*MB,ttf:2*MB,otf:2*MB,json:2*MB,wasm:2*MB}
// Compiled code a maintainer has approved, by path and exact contents. Everything else compiled is refused.
const COMPILED={
  // The engine for mods. sdk/quickjs/build.mjs makes the same bytes from the published packages.
  'runtime/public/quickjs.wasm':'69a7202ff14b12f954b152846ee61c876e298681b025210bcc49169169a6808a',
  // Movement and collision. Built from runtime/motion.cpp with the flags in docs/development.md.
  'runtime/public/motion.wasm':'4b20413293bf3c778d9c365ad0281cf89236a85eae7a6a96d6f622eb7a51cb8d'
}
const HASHED=/^[0-9a-f]{20}\.(bin|jpg|png|wav|mp3|ttf|otf)$/
const fail=why=>{throw Error(why)}
const need=(ok,why)=>{if(!ok)fail(why)}
const name20=bytes=>createHash('sha256').update(bytes).digest('hex').slice(0,20)
const text=(b,at,n)=>b.toString('latin1',at,at+n)

// ---------------------------------------------------------------- pictures, sounds and fonts, parsed to the last byte
function dimensions(w,h){need(w>0&&h>0&&w<=8192&&h<=8192,'picture is '+w+'×'+h+', the limit is 8192')}
export function png(b){
  need(text(b,0,8)==='\x89PNG\r\n\x1a\n','not a PNG')
  const data=[]
  let at=8,head,extra=0
  for(;;){
    need(at+12<=b.length,'PNG is cut short')
    const n=b.readUInt32BE(at),type=text(b,at+4,4)
    need(at+12+n<=b.length,'PNG is cut short')
    need(crc32(b.subarray(at+4,at+8+n))===b.readUInt32BE(at+8+n),'PNG has a damaged '+type+' block')
    const body=b.subarray(at+8,at+8+n)
    at+=12+n
    if(type==='IHDR'){need(!head&&n===13,'PNG header is wrong');head=body}
    else if(type==='IDAT')data.push(body)
    else if(type==='IEND')break
    else extra+=n
  }
  need(head&&data.length,'PNG has no picture')
  need(at===b.length,(b.length-at)+' extra bytes after the picture')
  need(extra<=65536,'PNG carries '+extra+' bytes that are not picture')
  const w=head.readUInt32BE(0),h=head.readUInt32BE(4),depth=head[8],channels={0:1,2:3,3:1,4:2,6:4}[head[9]]
  dimensions(w,h)
  need(channels&&[1,2,4,8,16].includes(depth)&&head[12]===0,'unsupported kind of PNG')
  const size=h*(1+Math.ceil(w*channels*depth/8)),packed=Buffer.concat(data)
  let out
  try{out=inflateSync(packed,{maxOutputLength:size+1,info:true})}catch{fail('PNG picture data is damaged or too large')}
  need(out.buffer.length===size,'PNG picture data is the wrong size')
  need(out.engine.bytesWritten===packed.length,'extra bytes hidden in the PNG picture data')
}
export function jpg(b){
  need(b[0]===0xff&&b[1]===0xd8,'not a JPEG')
  let at=2,extra=0,seen=false
  for(;;){
    need(at+4<=b.length&&b[at]===0xff,'JPEG structure is broken at byte '+at)
    const kind=b[at+1]
    if(kind===0xff){at++;continue}
    if(kind===0xd9){at+=2;break}
    const n=b.readUInt16BE(at+2)
    need(n>=2&&at+2+n<=b.length,'JPEG is cut short')
    if(kind>=0xe0&&kind<=0xef||kind===0xfe)extra+=n
    else if([0xc0,0xc1,0xc2].includes(kind)){dimensions(b.readUInt16BE(at+7),b.readUInt16BE(at+5));seen=true}
    else need([0xc4,0xda,0xdb,0xdd].includes(kind),'unexpected JPEG block '+kind.toString(16))
    at+=2+n
    if(kind===0xda)while(at<b.length&&!(b[at]===0xff&&b[at+1]!==0&&!(b[at+1]>=0xd0&&b[at+1]<=0xd7)))at++
    if(at+2===b.length&&b[at]===0xff&&b[at+1]===0xd9){at+=2;break}
  }
  need(seen,'JPEG has no picture')
  need(at===b.length,(b.length-at)+' extra bytes after the picture')
  need(extra<=65536,'JPEG carries '+extra+' bytes that are not picture')
}
export function wav(b){
  need(text(b,0,4)==='RIFF'&&text(b,8,4)==='WAVE','not a WAV')
  need(Math.abs(b.readUInt32LE(4)+8-b.length)<=8,'WAV length does not match the file')
  let at=12,format,sound=0,extra=0
  while(at+8<=b.length){
    const type=text(b,at,4),n=b.readUInt32LE(at+4)
    need(at+8+n<=b.length+8,'WAV is cut short')
    if(type==='fmt ')format=[b.readUInt16LE(at+8),b.readUInt16LE(at+10),b.readUInt32LE(at+12)]
    else if(type==='data')sound+=n
    else extra+=n
    at+=8+n+(n&1)
  }
  need(b.length-at<8,'extra bytes after the sound')
  need(format&&[1,2,3,17].includes(format[0])&&format[1]>=1&&format[1]<=2&&format[2]>=8000&&format[2]<=48000,'unsupported kind of WAV')
  need(sound,'WAV has no sound')
  need(extra<=160*1024,'WAV carries '+extra+' bytes that are not sound')
}
export function mp3(b){
  const rate=[[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160],[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]]
  let at=0,frames=0
  if(text(b,0,3)==='ID3'){
    at=10+(b[6]<<21|b[7]<<14|b[8]<<7|b[9])
    need(at<=MB,'MP3 tag is too large')
  }
  while(at+4<=b.length){
    if(text(b,at,3)==='TAG'&&b.length-at===128){at+=128;break}
    const v=b[at+1]>>3&3,q=b[at+2]>>4,s=b[at+2]>>2&3
    // the last frame may be followed by a few bytes of padding
    if(b[at]!==0xff||(b[at+1]&0xe6)!==0xe2||v===1||q===0||q===15||s===3)break
    const hz=[44100,48000,32000][s]>>(v===3?0:v===2?1:2)
    at+=Math.floor((v===3?144:72)*rate[v===3?1:0][q]*1000/hz)+(b[at+2]>>1&1)
    frames++
  }
  need(frames>=8,'not an MP3')
  need(at>=b.length||!b.subarray(at).some(x=>x),'extra bytes after the sound')
}
export function font(b){
  need(['\0\x01\0\0','OTTO','true'].includes(text(b,0,4)),'not a font')
  const n=b.readUInt16BE(4),tables=new Set()
  let end=12+n*16
  need(n&&n<=64&&end<=b.length,'font is cut short')
  for(let i=0;i<n;i++){
    const at=12+i*16,from=b.readUInt32BE(at+8),size=b.readUInt32BE(at+12)
    need(from+size<=b.length,'font is cut short')
    need(!['SVG ','EBSC','Silf'].includes(text(b,at,4)),'font has an unsupported table')
    tables.add(text(b,at,4));end=Math.max(end,from+size)
  }
  for(const t of ['cmap','head','hhea','hmtx','maxp','name'])need(tables.has(t),'font has no '+t+' table')
  need(b.length-end<4,'extra bytes after the font')
}
const PARSE={png,jpg,wav,mp3,ttf:font,otf:font}

// ---------------------------------------------------------------- raw buffers. They have no header, so the manifests say what each must hold
const floats=b=>new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))
const within=(a,step,from,to,max)=>{
  for(let i=0;i<a.length;i+=step)for(let k=from;k<to;k++)if(!(Math.abs(a[i+k])<=max))return false
  return true
}
function units(a,step,from,n,slack){
  let off=0,count=0
  for(let i=0;i<a.length;i+=step,count++){
    let sum=0
    for(let k=0;k<n;k++)sum+=a[i+from+k]**2
    if(!(Math.abs(sum-1)<.05))off++
  }
  return off<=count*slack
}
function mesh(b){
  need(b.length&&b.length%96===0,'model is not whole triangles')
  const a=floats(b)
  need(within(a,8,0,3,20000),'model has impossible positions')
  need(within(a,8,3,6,1.01)&&units(a,8,3,3,.15),'model has impossible normals')
  need(within(a,8,6,8,1000),'model has impossible texture coordinates')
}
function world(b){
  need(b.length&&b.length%96===0,'map is not whole triangles')
  need(within(floats(b),8,0,8,20000),'map has impossible geometry')
}
function weights(b,bones,at=0,step=8){
  for(let i=at;i<b.length;i+=step){
    for(let k=0;k<4;k++)need(b[i+k]<bones,'model uses a bone that does not exist')
    need(Math.abs(b[i+4]+b[i+5]+b[i+6]+b[i+7]-255)<=1,'model has impossible bone weights')
  }
}
function collision(b){
  need(b.length>=32&&b.length%4===0,'collision data is cut short')
  const a=floats(b)
  need(within(a,1,0,1,1e7)&&Number.isInteger(a[0])&&a[0]>0&&a[0]<a.length,'collision data is damaged')
}
function covered(spans,size){
  let at=0
  for(const [from,to] of [...spans].sort((x,y)=>x[0]-y[0]||x[1]-y[1])){
    need(Number.isInteger(from)&&Number.isInteger(to)&&from>=0&&to>from&&to<=size,'part lies outside the file')
    need(from<=at,(from-at)+' unexplained bytes at '+at)
    at=Math.max(at,to)
  }
  need(at===size,(size-at)+' unexplained bytes at '+at)
}
function skinned(b,parts,bones){
  return parts.map(([,at,count,n])=>{
    need([at,count,n].every(Number.isInteger)&&at%4===0&&n%3===0&&count>0&&at>=0,'model part is wrong')
    const mid=at+count*40,end=mid+n*4
    need(end<=b.length,'model part lies outside the file')
    const a=floats(b.subarray(at,mid)),index=new Uint32Array(b.buffer.slice(b.byteOffset+mid,b.byteOffset+end))
    need(within(a,10,0,3,20000)&&within(a,10,3,6,1.01)&&within(a,10,6,8,1000),'model has impossible geometry')
    weights(b.subarray(at,mid),bones,32,40)
    need(index.every(i=>i<count),'model points at a corner that does not exist')
    return [at,end]
  })
}
// People who are held: their points, then the corners of each level of detail as short numbers.
function staff(b,list,bones){
  return list.flatMap(([picture,parts])=>{
    need(/\.jpg$/.test(picture)&&parts.length>0&&parts.length<=2,'a person is wrong')
    return parts.flatMap(([at,count,...levels])=>{
      need([at,count].every(Number.isInteger)&&at>=0&&at%4===0&&count>0&&count<65536&&at+count*40<=b.length&&levels.length>0,'a person lies outside the file')
      const mid=at+count*40,a=floats(b.subarray(at,mid))
      need(within(a,10,0,3,200)&&units(a,10,3,3,.05)&&within(a,10,6,8,1.01),'a person has impossible geometry')
      weights(b.subarray(at,mid),bones,32,40)
      return [[at,mid],...levels.map(([from,n])=>{
        const end=from+n*2,whole=end+(end%4)
        need(Number.isInteger(from)&&Number.isInteger(n)&&from>=0&&from%4===0&&n>0&&n%3===0&&whole<=b.length,'corners of a person lie outside the file')
        need(new Uint16Array(b.buffer.slice(b.byteOffset+from,b.byteOffset+end)).every(i=>i<count),'a person points at a corner that does not exist')
        need(b.subarray(end,whole).every(v=>v===0),'something is hidden between the parts')
        return [from,whole]
      })]
    })
  })
}
function motion(b,at,frames,bones){
  need([at,frames,bones].every(Number.isInteger)&&at>=0&&at%4===0&&frames>0&&bones>0,'animation is wrong')
  const end=at+frames*bones*28
  need(end<=b.length,'animation lies outside the file')
  const a=floats(b.subarray(at,end))
  need(within(a,7,0,3,20000)&&units(a,7,3,4,0),'animation has impossible movement')
  return [at,end]
}

// ---------------------------------------------------------------- manifests
function strings(value,visit,depth=0){
  need(depth<32,'manifest is nested too deeply')
  if(typeof value==='string')visit(value)
  else if(Array.isArray(value))for(const v of value)strings(v,visit,depth+1)
  else if(value&&typeof value==='object')for(const [k,v] of Object.entries(value)){
    need(!['__proto__','constructor','prototype'].includes(k),'manifest uses the reserved name '+k)
    visit(k);strings(v,visit,depth+1)
  }
}
function manifest(bytes,has){
  let data
  try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{fail('not valid JSON')}
  const files=new Set()
  strings(data,s=>{
    if(s.length>=64&&/^[A-Za-z0-9+/]+={0,2}$/.test(s))return              // packed masks in panels.json
    need(!/[<>\\\x00-\x1f]|:\/\/|^\/|\.\.|^\s*(javascript|data|blob):/i.test(s),'manifest has a link, path or markup: '+JSON.stringify(s.slice(0,60)))
    if(HASHED.test(s)){need(has(s)||['slices','offsets','propOffsets'].some(k=>Object.hasOwn(data[k]??{},s)),'manifest names a missing file '+s);files.add(s)}
  })
  return {data,files}
}

export async function inspect(root='.',base){
  const problems=[],review=[],unused=[],signs={},approve=[],pub='runtime/public/'
  const report=(path,why)=>problems.push({path,why})
  const attempt=(path,run)=>{try{return run()}catch(e){report(path,e.message)}}
  const cache=new Map()
  const read=path=>{
    if(!cache.has(path)){
      const stat=lstatSync(join(root,path)),ext=path.split('.').pop()
      need(stat.isFile(),'is a link or special file')
      need(stat.size>0&&stat.size<=(LIMIT[ext]??MB),'is empty or too large ('+stat.size+' bytes)')
      cache.set(path,readFileSync(join(root,path)))
    }
    return cache.get(path)
  }
  const same=path=>{
    if(!base)return true
    const old=join(base,path)
    return existsSync(old)&&lstatSync(old).isFile()&&lstatSync(join(root,path)).isFile()&&readFileSync(old).equals(readFileSync(join(root,path)))
  }
  // ---- every file on its own
  need(lstatSync(join(root,'runtime')).isDirectory()&&lstatSync(join(root,pub)).isDirectory(),'runtime/public is not a folder')
  const names=readdirSync(join(root,pub)).sort(),present=new Set(names),bad=new Set(),manifests={},used=new Set()
  for(const name of names){
    const path=pub+name,ext=name.split('.').pop()
    try{
      const b=read(path)
      if(['js','css','html','LICENSE'].includes(ext))continue
      need(/^[\w-][\w.-]*$/.test(name)&&LIMIT[ext],'this kind of file is not allowed')
      if(HASHED.test(name))need(name.startsWith(name20(b)),'name does not match the contents')
      else if(ext==='bin')fail('buffers must be named by their contents')
      if(ext==='wasm'){need(same(path)||Object.hasOwn(COMPILED,path)&&createHash('sha256').update(b).digest('hex')===COMPILED[path],'compiled code cannot be changed by a submission');continue}
      const found=await findHidden(new Blob([b]))
      need(!found.length,found.length&&'has a '+found[0].what+' inside, at byte '+found[0].offset)
      PARSE[ext]?.(b)
      if(ext==='json'){
        manifests[name]=manifest(b,f=>present.has(f))
        for(const f of manifests[name].files)used.add(f)
      }
    }catch(e){bad.add(name);report(path,e.message)}
  }
  // ---- buffers, by the role their manifest gives them
  const known=new Set()
  const inside=new Set()
  const role=(name,run)=>{
    if(inside.has(name))return
    if(typeof name!=='string'||!present.has(name))return report(pub+String(name),'manifest names a missing file')
    if(known.has(name)&&run!==packed)return
    known.add(name)
    if(!bad.has(name))attempt(pub+name,()=>run(read(pub+name)))
  }
  function packed(){}
  function parts(value,seen=0){
    if(!value||typeof value!=='object'||seen>12)return
    if(Array.isArray(value)&&value.length>=2&&value.length<=3&&value.slice(1).every(v=>typeof v==='string'&&v.endsWith('.bin'))){
      role(value[1],mesh)
      if(value[2])role(value[2],b=>{
        need(b.length===read(pub+value[1]).length/4,'bone weights do not match the model');weights(b,128)
      })
      return
    }
    for(const v of Object.values(value))parts(v,seen+1)
  }
  function bundle(file,spans,check){
    role(file,b=>covered(Object.entries(spans).map(([name,[at,n]])=>{
      need(Number.isInteger(at)&&Number.isInteger(n)&&at>=0&&n>0&&at+n<=b.length,'part lies outside the file')
      const part=b.subarray(at,at+n)
      if(!name.startsWith(name20(part)))check(name,part)
      return [at,at+n]
    }),b.length))
  }
  for(const file of new Set(Object.values(maps).map(m=>m.data))){
  const map=manifests[file]?.data
  // Pictures and models that are only in a pack get the checks that loose ones have.
  for(const [pack,spans] of [['images','slices'],['bundle','offsets'],['propBundle','propOffsets']]){
    if(!map?.[spans]||!present.has(map[pack])||bad.has(map[pack]))continue
    for(const [name,[at,n]] of Object.entries(map[spans]))if(!present.has(name)){
      const part=read(pub+map[pack]).subarray(at,at+n),[found]=await findHidden(new Blob([part]))
      inside.add(name)
      attempt(pub+file,()=>{
        need(HASHED.test(name)&&(pack==='images'?/\.(jpg|png)$/:/\.bin$/).test(name),'the pack holds something else: '+name)
        need(!found,name+' has something hidden inside')
        if(pack==='images')PARSE[name.split('.').pop()](part);else mesh(part)
      })
    }
  }
  if(map)attempt(pub+file,()=>{
    for(const key of ['geo','renderGeo'])if(map[key])role(map[key],world)
    for(const part of [map.far,map.gate,map.panes])if(part)role(part.geo,world)
    for(const key of ['collision','baseCollision'])if(map[key])role(map[key],collision)
    const changed=()=>fail('packed part does not match its name')
    for(const [file,spans] of [['images','slices'],['bundle','offsets'],['propBundle','propOffsets']])
      if(map[file])bundle(map[file],map[spans]??{},changed)
    if(map.people)role(map.people.file,b=>covered(staff(b,map.people.list,manifests['players.json'].data.parents.length),b.length))
    const {slices,offsets,propOffsets,people,...rest}=map
    parts(rest)
    for(const name of Object.keys({...offsets,...propOffsets}))if(name.endsWith('.bin'))role(name,mesh)
  })
  }
  for(const info of Object.values(manifests['views.json']?.data??{}))attempt(pub+'views.json',()=>role(info.file,b=>
    covered([...skinned(b,info.parts,info.bones),...Object.values(info.clips).map(([at,n])=>motion(b,at,n,info.bones))],b.length)))
  const players=manifests['players.json']?.data
  if(players)attempt(pub+'players.json',()=>role(players.file,b=>covered([
    ...players.actors.flatMap(a=>skinned(b,a.parts,players.parents.length)),
    ...Object.values(players.clips).map(([at,n,lo,hi])=>motion(b,at*4,n,hi-lo))],b.length)))
  for(const set of manifests['match-audio.json']?.data??[])attempt(pub+'match-audio.json',()=>
    bundle(set.file,set.spans,(name,part)=>text(part,0,4)==='RIFF'?wav(part):mp3(part)))
  for(const name of names){
    if(!name.endsWith('.bin')||bad.has(name)||known.has(name))continue
    if(used.has(name))report(pub+name,'nothing says what this buffer holds')
    else if(same(pub+name))unused.push(name)
    else report(pub+name,'no manifest uses this new file')
  }
  // ---- signs of malware in code. A pass here is not a review
  const CODE=/\.(m?js|cjs|ts|html?|css|json|ya?ml|sh|py|ps1|bat|cmd|vbs|wat|cpp|patch|env|example|svg)$|(^|\/)[^.]+$/i
  function code(path){
    const stat=lstatSync(join(root,path))
    if(!stat.isFile())return
    const {level,signs:found}=suspectText(stat.size<=2*MB&&CODE.test(path)?readFileSync(join(root,path),'utf8'):'',path.split('/').pop())
    if(level==='suspected')report(path,'suspected malware: '+found.map(s=>s.why).join(', '))
    else if(level==='caution')signs[path]=found.map(s=>s.why).join(', ')
  }
  if(!base)for(const name of names)if(/\.(js|html|css)$/.test(name))attempt(pub+name,()=>code(pub+name))
  // ---- data beside the pack, and code a person has to read
  for(const name of ['hitboxes','wood',...Object.values(maps).filter(m=>present.has(m.data)).map(m=>m.nav.replace('.json',''))])attempt('runtime/'+name+'.json',()=>manifest(read('runtime/'+name+'.json'),f=>present.has(f)))
  if(base)(function walk(dir){
    for(const entry of readdirSync(join(root,dir),{withFileTypes:true})){
      const path=dir?dir+'/'+entry.name:entry.name
      if(entry.name==='.git'||path==='node_modules')continue
      if(entry.isDirectory()){walk(path);continue}
      if(!entry.isFile()){if(!problems.some(p=>p.path===path))report(path,'is a link or special file');continue}
      if(same(path))continue
      const ext=path.split('.').pop()
      if(LIMIT[ext]&&ext!=='json'||dir+'/'===pub&&LIMIT[ext]){
        // an ordinary-looking file can still be an unapproved swap, so every one is named with its digest
        const sha=createHash('sha256').update(readFileSync(join(root,path))).digest('hex')
        approve.push({path,what:existsSync(join(base,path))?'replaced':'new',sha})
      }
      if(dir+'/'===pub&&LIMIT[ext])continue
      if(['jpg','png'].includes(ext))attempt(path,()=>PARSE[ext](read(path)))
      else if(ext!=='md'){review.push(path);attempt(path,()=>code(path))}
    }
  })('')
  if(base)for(const name of readdirSync(join(base,pub)))if(!present.has(name))approve.push({path:pub+name,what:'removed',sha:''})
  return {files:names.length,problems,review,unused,signs,approve}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const args=process.argv.slice(2),i=args.indexOf('--base'),base=i<0?undefined:args.splice(i,2)[1]
  const {files,problems,review,unused,signs,approve}=await inspect(args[0]??'.',base)
  // File names come from the submission. Keep them from forming markup or workflow commands.
  const safe=s=>String(s).replace(/[^\w ./×,:()-]/g,'?').slice(0,200)
  const lines=[problems.length?`## ${problems.length} problem${problems.length>1?'s':''} found`:'## Every asset checked out','',`${files} files in runtime/public were opened and checked.`,'']
  for(const p of problems.slice(0,50))lines.push(`- \`${safe(p.path)}\` ${safe(p.why)}`)
  if(approve.length){
    lines.push('',`### Assets a person must approve (${approve.length})`,'',...approve.slice(0,100).map(a=>`- ${a.what} \`${safe(a.path)}\` ${a.sha.slice(0,16)}`))
    if(review.includes('pages/assets.lock.json'))lines.push('','This submission also changes the approved hash list. Someone other than its author should approve both.')
  }
  if(review.length)lines.push('',`### Code and settings a person must read (${review.length})`,'',...review.sort((a,b)=>(b in signs)-(a in signs)).slice(0,100).map(p=>`- \`${safe(p)}\``+(signs[p]?` **look closely:** ${safe(signs[p])}`:'')))
  if(unused.length)lines.push('',`${unused.length} older buffers are not used by any manifest.`)
  console.log(lines.join('\n'))
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n')
  process.exitCode=problems.length?1:0
}
