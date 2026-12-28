import {weapons,models,milestones,needed,requiredKills,supportsStyle,earnedStyle,migrateStyle,gloveKills,gloveNeed,skinCode} from './public/collection.js'
export function blank(){
 return {ladder:44,glove:0,legacyKills:{},kills:{},skins:{},models:[0,0]}
}
export function choose(profile,change){
 const {team,model,code,skin,glove,unlock}=change||{}
 if(unlock!=null){
  if(unlock!==skinCode)return false
  // It counts as the kills that takes.
  const most=Math.max(...milestones.map(m=>m.kills))
  for(const code of weapons)profile.kills[code]=Math.max(profile.kills[code]||0,most)
  return true
 }
 if(glove!=null){
  if(gloveNeed(profile,glove)>gloveKills(profile))return false
  profile.glove=glove
  return true
 }
 if((team===0||team===1)&&Number.isInteger(model)&&models[team][model]){
  profile.models[team]=model
 }else if(weapons.includes(code)&&supportsStyle(code,skin)&&requiredKills(skin,profile.legacyKills?.[code])<=(profile.kills[code]||0)){
  profile.skins[code]=skin
 }else return false
 return true
}
export function grant(profile,code){
 if(!weapons.includes(code))return
 const count=profile.kills[code]=(profile.kills[code]||0)+1
 const awards=milestones.filter(m=>needed(m,profile.legacyKills?.[code])===count)
 return {code,count,unlocked:awards.map(m=>m.name).join(' + ')||undefined}
}

// Accept only known weapons and earned cosmetics. Never merge arbitrary objects
// from storage or a remote player into the simulation.
export function restore(saved){
 const data=blank()
 if(saved?.ladder!==data.ladder)return data
 for(const code of weapons){
  const count=saved.kills?.[code]
  if(Number.isSafeInteger(count)&&count>0&&count<Number.MAX_SAFE_INTEGER)data.kills[code]=count
  const bounded=n=>Number.isSafeInteger(n)&&n>0?Math.min(n,data.kills[code]||0):0
  const old=saved.legacyKills?.[code]
  const original=bounded(old?.original),previous=bounded(old?.previous)
  if(original||previous)data.legacyKills[code]={original,previous}
  const skin=saved.skins?.[code]
  if(supportsStyle(code,skin))choose(data,{code,skin})
 }
 if(Number.isInteger(saved.glove))choose(data,{glove:saved.glove})
 for(const team of [0,1])choose(data,{team,model:saved.models?.[team]})
 return data
}

// Anonymous progress is cosmetic only. Send capped unlock counts and style IDs
// in catalog order, within the existing 1024-character join command budget.
export function packLoadout(data){
 const cap=n=>Math.min(1000,n||0)
 return JSON.stringify([data.ladder,...data.models,data.glove,...weapons.map(code=>{
  const old=data.legacyKills[code]
  return [cap(data.kills[code]),cap(old?.original),cap(old?.previous),data.skins[code]||0]
 })])
}
export function unpackLoadout(text){
 if(typeof text!=='string'||text.length>880)return blank()
 let rows
 try{rows=JSON.parse(text)}catch{return blank()}
 if(!Array.isArray(rows)||rows.length!==4+weapons.length)return blank()
 const data=blank()
 data.ladder=rows[0];data.models=rows.slice(1,3);data.glove=rows[3]
 for(const [index,code] of weapons.entries()){
  const row=rows[index+4]
  if(!Array.isArray(row)||row.length!==4||!row.slice(0,3).every(Number.isSafeInteger))return blank()
  const [kills,original,previous,skin]=row
  if(kills<0||kills>1000)return blank()
  data.kills[code]=kills
  data.legacyKills[code]={original,previous}
  data.skins[code]=skin
 }
 return restore(data)
}
