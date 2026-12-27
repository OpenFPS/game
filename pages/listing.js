// Games made by others: one mod file on the maker's own GitHub Pages site. A listing only names it, by
// its hash. The code comes from that site, must match the hash, and runs in the sandbox and nowhere else.
import {project,pin,fetchBytes,digest} from './policy.js'
import {checkInfo} from '../runtime/public/mod-info.js'
export const kind='mod-v1'
export const mostBytes=262144
// What a site says in its release.json. Nothing else crosses over.
export function listing(record){
  if(record?.public!==true||record.kind!==kind)throw Error('Not a published mod')
  return {...pin(record),kind,info:checkInfo(record.info)}
}
export const modPath=hash=>'mods/'+hash+'.js'
// The game a link asks for: ?mod=owner/repository&v=hash
export const link=({name,digest})=>({mod:name,v:digest})
export function asked(query){
  if(!query.has('mod')&&!query.has('v'))return null
  const name=query.get('mod'),hash=query.get('v')
  if(query.getAll('mod').length!==1||query.getAll('v').length!==1||!/^[0-9a-f]{64}$/.test(hash))throw Error('Invalid game link.')
  project(name)
  return {name,digest:hash}
}
export async function fetchMod({name,digest:hash}){
  let bytes
  try{bytes=await fetchBytes(project(name)+modPath(hash),mostBytes)}
  catch{throw Error('This game was updated or taken down. Open it again from the list.')}
  if(await digest(bytes)!==hash)throw Error('This game’s file is not the one in the link.')
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)
}
