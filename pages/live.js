import {api,site} from './project.js'
// Shared by the static directory and the launch client. Never accept an
// endpoint, launch path or hostname from a listing or a query string.
export const modes=['classic','quickdraw']
export const presetLimit=2
export const isPresetRoom=id=>typeof id==='string'&&/^range-[a-f0-9]{64}$/.test(id)
export const sessionMode=id=>typeof id==='string'&&/^(classic|quickdraw)-[0-9a-f]{32}$/.test(id)?id.split('-')[0]:null
function socket(base,id){
  if(sessionMode(id))return base+'/v1/play/'+sessionMode(id)+'?session='+id
  if(isPresetRoom(id))return base+'/v1/play/quickdraw?room='+id
  return modes.includes(id)?base+'/v1/play/'+id:null
}
export const siteOrigins=[site]
export const publicOrigin=api
export const publicSocketOrigin=publicOrigin.replace('https:', 'wss:')
export const localOrigin='http://127.0.0.1:8091'
export function endpoints(kind,origin){
  if(kind==='local'&&origin===localOrigin)return {api:'http://127.0.0.1:8093/v1/rooms',
    socket:id=>socket('ws://127.0.0.1:'+(id==='classic'||sessionMode(id)==='classic'?8911:8912),id)}
  if(kind==='public'&&siteOrigins.includes(origin))return {api:publicOrigin+'/v1/rooms',
    socket:id=>socket(publicSocketOrigin,id)}
}
// Validate the whole launch before requesting a password or opening a socket.
export function launch(kind,origin,mode,query){
  const flags=['host','private','live','room','session']
  if(!flags.some(k=>query.has(k)))return null
  const service=endpoints(kind,origin)
  if(!service)throw Error('Live play is unavailable on this site.')
  const id=query.get('session'),room=query.get('room'),host=query.has('host')
  if(!modes.includes(mode)||flags.some(k=>query.getAll(k).length>1)||
    (id!==null&&sessionMode(id)!==mode)||(query.has('private')&&!id)||
    (host&&(id!==null||room!==null))||(id!==null&&room!==null)||
    (room!==null&&(mode!=='quickdraw'||!isPresetRoom(room)))||
    (query.has('preset')&&!room))throw Error('Invalid room link. Request a new invite.')
  return service.socket(id??room??mode)+(host?'?session=new':'')
}
export function parseRooms(data){
  if(data?.version!==1||!Array.isArray(data.rooms)||data.rooms.length>modes.length+presetLimit+6)throw Error('Invalid directory')
  const next=new Map()
  let extras=0
  for(const {id,players,capacity,active,name} of data.rooms){
    const named=sessionMode(id)
    if(named&&(typeof name!=='string'||!name.trim()||name.length>32||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(name)))throw Error('Invalid room name')
    if((!named&&!modes.includes(id)&&(!isPresetRoom(id)||++extras>presetLimit))||next.has(id)||!Number.isInteger(players)||!Number.isInteger(capacity)||
       capacity<2||capacity>10||capacity%2||players<0||players>capacity||active!==(players>0))
      throw Error('Invalid match')
    next.set(id,{players,capacity,active,...(named?{name}:{})})
  }
  return next
}
