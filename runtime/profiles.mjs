import {randomBytes} from 'node:crypto'
import {promises as fs} from 'node:fs'
import {weapons,models,milestones,needed,requiredKills,supportsStyle,earnedStyle,migrateStyle,gloveKills,gloveNeed} from './public/collection.js'

const records=new Map()
const path=key=>'.profiles/'+key+'.json'
const token=req=>req.headers.cookie?.match(/(?:^|; *)dustProfile=([a-f0-9]{48})(?:;|$)/)?.[1]
export function identify(req,res){
 if(!token(req))res.setHeader('Set-Cookie','dustProfile='+randomBytes(24).toString('hex')+'; Path=/; Max-Age=31536000; SameSite=Strict; HttpOnly')
}
import {blank,choose} from './profile-data.mjs'
export {blank,choose,grant} from './profile-data.mjs'
export async function profileFor(req){
 const key=token(req)
 if(!key)return {data:blank(),save(){},release(){}}
 if(!records.has(key))records.set(key,load(key))
 const record=await records.get(key)
 record.refs++
 return record
}
async function load(key){
 const data=blank()
 try{
  const saved=JSON.parse(await fs.readFile(path(key),'utf8'))
  for(const code of weapons){
   const n=saved.kills?.[code]
   if(Number.isSafeInteger(n)&&n>0)data.kills[code]=n
   // Only snapshot old progress once. Never multiply kills or let later
   // saves accrue rewards at the former prices.
   const old=saved.legacyKills?.[code]
   const bounded=value=>Number.isSafeInteger(value)&&value>0?Math.min(value,data.kills[code]||0):0
   const original=bounded(saved.ladder>=40?old?.original:saved.legacyKills===undefined?n:old)
   const previous=bounded(saved.ladder>=40?old?.previous:n)
   if(original||previous)data.legacyKills[code]={original,previous}
   if(saved.skins?.[code]!=null)data.skins[code]=earnedStyle(saved.ladder===44?saved.skins[code]:migrateStyle(saved.skins[code]),data.kills[code]||0,data.legacyKills[code])
  }
  if(saved.glove!=null)choose(data,{glove:saved.glove})
  for(const team of [0,1])choose(data,{team,model:saved.models?.[team]})
 }catch(e){if(e.code!=='ENOENT')throw e}
 let queue=Promise.resolve()
 const record={data,refs:0,save(){
  const json=JSON.stringify(data)
  queue=queue.then(async()=>{
   await fs.mkdir('.profiles',{recursive:true,mode:0o700})
   await fs.writeFile(path(key)+'.tmp',json,{mode:0o600})
   await fs.rename(path(key)+'.tmp',path(key))
  }).catch(e=>console.error('Profile save failed',e.code))
  return queue
 },release(){
  record.refs--
  const last=queue
  last.then(()=>{if(!record.refs&&last===queue)records.delete(key)})
 }}
 return record
}
