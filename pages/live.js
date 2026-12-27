import {api,site} from './project.js'
// Shared by the static directory and the launch client. Never accept an
// endpoint, launch path or hostname from a listing or a query string.
// Every public game, the map it is played on and its port on the match host.
export const liveGames={classic:{map:'dust2',port:8911},office:{map:'office',port:8912}}
export const modes=Object.keys(liveGames)
export const liveFor=map=>modes.find(id=>liveGames[id].map===map)
// Rooms of a game that is gone. A match host from before may still list them.
const retired=id=>typeof id==='string'&&/^(quickdraw(-[0-9a-f]{32})?|range-[0-9a-f]{64})$/.test(id)
export const sessionMode=id=>typeof id==='string'&&/^(classic|office)-[0-9a-f]{32}$/.test(id)?id.split('-')[0]:null
function socket(base,id){
  if(sessionMode(id))return base+'/v1/play/'+sessionMode(id)+'?session='+id
  return modes.includes(id)?base+'/v1/play/'+id:null
}
export const siteOrigins=[site]
export const publicOrigin=api
export const publicSocketOrigin=publicOrigin.replace('https:', 'wss:')
export const localOrigin='http://127.0.0.1:8091'
export function endpoints(kind,origin){
  if(kind==='local'&&origin===localOrigin)return {api:'http://127.0.0.1:8093/v1/rooms',
    socket:id=>socket('ws://127.0.0.1:'+liveGames[sessionMode(id)??id]?.port,id)}
  if(kind==='public'&&siteOrigins.includes(origin))return {api:publicOrigin+'/v1/rooms',
    socket:id=>socket(publicSocketOrigin,id)}
}
// Validate the whole launch before requesting a password or opening a socket.
export function launch(kind,origin,mode,query){
  const flags=['host','private','live','room','session']
  if(!flags.some(k=>query.has(k)))return null
  const service=endpoints(kind,origin)
  if(!service)throw Error('Live play is unavailable on this site.')
  const id=query.get('session'),host=query.has('host')
  if(!modes.includes(mode)||flags.some(k=>query.getAll(k).length>1)||
    (id!==null&&sessionMode(id)!==mode)||(query.has('private')&&!id)||
    (host&&id!==null)||query.has('room')||query.has('preset'))throw Error('Invalid room link. Request a new invite.')
  return service.socket(id??mode)+(host?'?session=new':'')
}
export function parseRooms(data){
  if(data?.version!==1||!Array.isArray(data.rooms)||data.rooms.length>12)throw Error('Invalid directory')
  const next=new Map()
  for(const {id,players,capacity,active,name} of data.rooms){
    if(retired(id))continue
    const named=sessionMode(id)
    if(named&&(typeof name!=='string'||!name.trim()||name.length>32||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(name)))throw Error('Invalid room name')
    if((!named&&!modes.includes(id))||next.has(id)||!Number.isInteger(players)||!Number.isInteger(capacity)||
       capacity<2||capacity>10||capacity%2||players<0||players>capacity||active!==(players>0))
      throw Error('Invalid match')
    next.set(id,{players,capacity,active,...(named?{name}:{})})
  }
  return next
}
