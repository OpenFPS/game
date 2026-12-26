// The only external game location we will request is the project's GitHub Pages origin.
export function project(name){
  if(typeof name!=='string'||!/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?\/[a-z0-9_-][a-z0-9._-]{0,99}$/i.test(name))
    throw Error('Expected owner/repository')
  const [owner,repo]=name.split('/')
  if(repo.toLowerCase().endsWith('.github.io'))throw Error('Use a project repository')
  return 'https://'+owner.toLowerCase()+'.github.io/'+repo+'/'
}
export function pin(record){
  project(record.name)
  if(!/^[0-9a-f]{40}$/.test(record.sha)||!/^[0-9a-f]{64}$/.test(record.digest))throw Error('Review requires commit and game digest')
  return {name:record.name,sha:record.sha,digest:record.digest}
}
export function metadata(data){
  const out={}
  for(const field of ['TITLE','MODE','MAP','DESCRIPTION','VERSION']){
    const value=data[field]
    if(typeof value!=='string'||!value.trim()||value.length>(field==='DESCRIPTION'?240:60)||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(value))
      throw Error('Missing or invalid '+field)
    out[field]=value
  }
  if(!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(out.VERSION))throw Error('Use a version like 1.0.0')
  return out
}
export async function fetchBytes(url,max,timeout=12000){
  const res=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(timeout)})
  if(!res.ok||!res.body||Number(res.headers.get('content-length'))>max)throw Error('Unavailable')
  const reader=res.body.getReader(),chunks=[]
  let bytes=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    if((bytes+=value.byteLength)>max){await reader.cancel();throw Error('Too large')}
    chunks.push(value)
  }
  return new Blob(chunks).arrayBuffer()
}
export async function digest(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
export function storageKey(directory,game,slot){
  return ['cc','v1',directory.toLowerCase(),game.toLowerCase(),slot].map(encodeURIComponent).join(':')
}
