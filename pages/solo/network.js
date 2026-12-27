import {progress} from '../progress.js'
import {preset as validate} from '../../preset.js'
import {shop} from './catalog.js'
import {connect as remote} from './transport.js'
import {friends} from './peers.js'
import {modFault} from './mod-info.js'
import {peer,given,mode,endpoint,takeAdmission,invite,enableHosting} from './session.js'
export function connect(geo,receive,notice){
  document.getElementById('mode').closest('label').style.display='none'
  const params=new URLSearchParams(location.search)
  const prefix=new URL('../../',document.baseURI).pathname
  const store=progress(prefix,mode,mode==='quickdraw'&&params.has('preset')?':'+params.get('fork'):'')
  function online(socket,credentials,friend,done){
    function onMessage(message){
      if(message.session)message.invite=invite(message.session)
      receive(store.online(message))
      if(message.lobby){done?.();done=null}
    }
    function status(text,closed){
      if(closed){done?.();done=null}
      notice(text,closed)
    }
    const link=friend?friends(friend,mode,onMessage,status,store.rejoin):remote(geo,onMessage,status,socket,credentials)
    return {...link,join:i=>link.join(store.join(i)),customize:change=>{
      if(store.change(change))link.customize(change)
      receive({profile:store.data})
    }}
  }
  if(endpoint||peer)return online(endpoint,takeAdmission(),peer)
  const data=params.get('preset')
  if(data&&data.length>2048)throw Error('Preset too large')
  const preset=data?validate(JSON.parse(data),Object.keys(shop).filter(k=>shop[k].slot===0&&shop[k].cap)):null
  let started=false
  const worker=new Worker(new URL('../worker.js?mode='+encodeURIComponent(mode)+(given?'&given':''),import.meta.url),{type:'module'})
  const send=data=>worker.postMessage(data)
  worker.onerror=e=>{console.error(e.message,e.filename,e.lineno);notice(modFault(e.message)?'The mod stopped working and ended the match. Reload to retry.':started?'The match stopped after an error. Reload to retry.':'Solo match failed to load. Reload to retry.',true)}
  worker.onmessage=({data})=>{
    const message=typeof data==='string'?JSON.parse(data):data
    if(message.wants==='mod')return send({mod:given.code})
    if(message.ready)return send({mode,profile:store.data,preset})
    if(message.players)started=true
    if(message.profile)store.solo(message.profile)
    receive(message)
  }
  addEventListener('pagehide',()=>worker.terminate(),{once:true})
  let current={customize:change=>send({change}),join:data=>send({join:data}),command:send,input:send,info:()=> 'Solo · Browser'}
  enableHosting((socket,credentials,friend,done)=>{
    worker.onmessage=null
    worker.terminate()
    current=online(socket,credentials,friend,done)
  })
  return {
    customize:i=>current.customize(i),join:i=>current.join(i),command:i=>current.command(i),
    input:i=>current.input(i),info:()=>current.info(),quality:()=>current.quality?.()||'solo'
  }
}
