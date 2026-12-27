// What a mod says about itself, checked wherever it arrives.
// What a mod can be allowed, in the words players see.
export const powers={
 weapons:'give weapons',players:'move, heal and respawn players',damage:'change damage',input:'change what players press',
 chat:'read chat',props:'move objects',explosions:'cause explosions',score:'decide rounds',time:'slow down and speed up time',rules:'change the rules'
}
// Pictures a game can go by in the list and its lobby. They ship with the engine: a picture from
// anywhere else would show whatever its maker likes, to everybody. Each is cover-NAME.jpg.
export const covers=['guns']
const plain=(s,most)=>typeof s==='string'&&s.trim()&&s.length<=most&&!/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2060-\u206f]/.test(s)
export function checkInfo(info){
 const {name,version,description='',about='',cover,uses=[]}=info&&typeof info==='object'?info:{}
 if(!plain(name,32))throw Error('info.name: 1 to 32 plain characters')
 if(typeof version!=='string'||!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version))throw Error('info.version: three numbers like 1.0.0')
 if(description!==''&&!plain(description,240))throw Error('info.description: up to 240 plain characters')
 // The long one has lines, for Markdown.
 if(typeof about!=='string'||about.length>4000||about!==''&&!plain(about.replace(/[\n\t]/g,' '),4000))throw Error('info.about: up to 4000 plain characters')
 if(cover!==undefined&&!covers.includes(cover))throw Error('info.cover: one of '+covers.join(', '))
 if(!Array.isArray(uses)||uses.some(k=>typeof k!=='string'||!Object.hasOwn(powers,k)))throw Error('info.uses: a list of '+Object.keys(powers).join(', '))
 return {name:name.trim(),version,description,...about?{about}:{},...cover?{cover}:{},uses:[...new Set(uses)]}
}
// Where players report a mod. It names the exact version, by the hash of its file.
export function reportLink(mod,maker=''){
 let name
 try{name=checkInfo(mod).name+' '+mod.version}catch{return null}
 if(!/^[0-9a-f]{64}$/.test(mod.hash))return null
 return 'https://github.com/counter-strike-community/game/issues/new?'+new URLSearchParams({title:'Mod report: '+name,body:(maker&&'Game: '+maker+'\n')+'Hash: '+mod.hash+'\n\nWhat did it do?\n'})
}
// What to tell players when a match ends with an error.
export const modFault=message=>/Mode hook|The mod |This mod /.test(message??'')
// One line for players. A host in a friends room could send anything, so check it here too.
const permits=uses=>uses.length?'Can '+uses.map(k=>powers[k]).join(', '):'Changes nothing but the screen'
export function modLine(mod){
 try{
  const {name,version,uses}=checkInfo(mod)
  return 'Mod: '+name+' '+version+' · '+permits(uses)
 }catch{return ''}
}
