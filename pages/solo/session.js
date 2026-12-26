import {preset} from '../../preset.js'
import {shop} from './catalog.js'
import {live} from '../../deployment.js'
import {endpoints,launch,isPresetRoom} from '../../live.js'
import {browser,site} from '../../project.js'
const query=new URLSearchParams(location.search)
export const mode=document.querySelector('meta[name=game]').content
export let endpoint,peer
let issue=''
try{endpoint=launch(live,location.origin,mode,query)}catch(error){issue=error.message}
if(query.has('friends')){
  const service=endpoints(live,location.origin)
  const key=location.hash.slice(1)||'new'
  try{
    if(!service||query.get('friends')!=='1'||query.getAll('friends').length!==1||
      [...query.keys()].some(k=>k!=='friends'&&k!=='drill')||key!=='new'&&!/^[a-f0-9]{48}$/.test(key))throw Error()
    let drill
    if(query.has('drill')){
      const data=query.get('drill')
      if(mode!=='quickdraw'||data.length>2048||query.getAll('drill').length!==1)throw Error()
      drill=preset(JSON.parse(data),Object.keys(shop).filter(k=>shop[k].slot===0&&shop[k].cap))
    }
    peer={key,drill,url:service.api.replace(/^http/,'ws')}
  }catch{issue='Invalid friends invite.'}
}
const online=!!endpoint||!!peer
const bar=document.createElement('nav')
bar.id='session'
bar.setAttribute('aria-label','Game session')
function link(title,href,active){
  const a=document.createElement('a')
  a.textContent=title
  if(href)a.href=href
  if(active)a.setAttribute('aria-current','page')
  bar.append(a)
  return a
}
// The page's base is engine/public/ of the site.
const root=new URL('../../',document.baseURI)
const top=root.pathname===location.pathname.replace(/index\.html$/,'')
link(live==='off'&&!top?'‹ Games':'‹ Servers',top?site+'/':'../../')
const service=endpoints(live,location.origin)
const solo=new URLSearchParams(query)
for(const key of ['live','friends','drill','room','host','session','private'])solo.delete(key)
if(peer?.drill)solo.set('preset',JSON.stringify(peer.drill))
if(query.has('preset')&&query.has('room'))solo.set('shared',query.get('room'))
const soloPath=location.pathname+(solo.size?'?'+solo:'')
const soloLink=link('Solo',soloPath,!online)
let attach
const connected=new Promise(resolve=>{attach=resolve})
export function enableHosting(start){attach(start)}
if(service){
  if(online)link('Multiplayer',null,true)
  else{
    const button=document.createElement('button')
    button.id='multiplayer'
    button.textContent='Multiplayer'
    button.setAttribute('aria-haspopup','dialog')
    button.onclick=()=>setup(button)
    bar.append(button)
  }
}else{
  const help=link('Host guide ↗','https://github.com/'+browser+'/blob/main/docs/live-matches.md')
  help.target='_blank'
  help.rel='noreferrer'
}
document.querySelector('#lobby main').prepend(bar)

function setup(button){
  const drill=query.has('preset')?preset(JSON.parse(query.get('preset')),Object.keys(shop).filter(k=>shop[k].slot===0&&shop[k].cap)):null
  const shared=drill&&isPresetRoom(query.get('shared'))?query.get('shared'):null
  const dialog=document.createElement('dialog')
  dialog.id='admission'
  dialog.setAttribute('aria-labelledby','roomTitle')
  dialog.innerHTML=`<form class="hostForm">
    <small>MULTIPLAYER</small><h2 id="roomTitle"></h2>
    <div class="roomTypes" role="group" aria-label="Room type">
      ${drill?(shared?'<button type="button" data-kind="shared">Public</button>':''):`
      <button type="button" data-kind="public">Public</button>
      <button type="button" data-kind="private">Private</button>`}
      <button type="button" data-kind="friends">Friends · P2P</button>
    </div>
    <p id="roomHelp"></p>
    <label>Room name<input id="roomName" required maxlength="32" autocomplete="off" placeholder="Friday night"></label>
    <label>Password<input id="passkey" type="password" required minlength="8" maxlength="64" autocomplete="new-password" placeholder="At least 8 characters"></label>
    <div class="roomActions">
      <button type="submit" id="createMatch">Create room</button>
      <button type="button" id="direct">Try direct</button>
      <button type="button" id="relay">Relay only</button>
      <button type="button" id="cancelHost">Cancel</button>
    </div>
  </form>`
  const find=id=>dialog.querySelector('#'+id)
  find('roomTitle').textContent=drill?.title||(mode==='classic'?'Classic Dust2':'Quickdraw')
  const name=find('roomName'),pass=find('passkey')
  const kinds=dialog.querySelectorAll('[data-kind]')
  if(kinds.length===1)dialog.querySelector('.roomTypes').hidden=true
  let kind
  function select(next){
    kind=next
    for(const option of kinds)option.setAttribute('aria-pressed',option.dataset.kind===kind)
    const friends=kind==='friends'
    name.closest('label').hidden=name.disabled=friends||kind==='shared'
    pass.closest('label').hidden=pass.disabled=kind!=='private'
    if(pass.disabled)pass.value=''
    find('createMatch').hidden=friends
    find('createMatch').textContent=kind==='shared'?'Open shared room':'Create room'
    find('direct').hidden=find('relay').hidden=!friends
    find('roomHelp').textContent={
      public:'Players can find this room in Multiplayer once you join a team.',
      private:'Hidden from the server browser. Share the invite and password separately.',
      shared:'Join the community room for this game. If it’s empty, you’ll start the match.',
      friends:'Host in this tab for trusted friends. Anyone with the invite can join. Direct play can reveal your IP address to peers. Relay only keeps it private from peers. Classic unlocks save in this browser.'
    }[kind]
  }
  for(const option of kinds)option.onclick=()=>select(option.dataset.kind)
  select(kinds[0].dataset.kind)
  dialog.onclose=()=>{pass.value='';dialog.remove()}
  find('cancelHost').onclick=()=>dialog.close()
  const form=dialog.querySelector('form')
  name.oninput=pass.oninput=e=>e.target.setCustomValidity('')
  let pending=false
  form.onsubmit=e=>{
    e.preventDefault()
    if(pending)return
    if(kind==='friends')return
    if(kind==='shared'){
      const params=new URLSearchParams(solo)
      params.delete('shared')
      params.set('room',shared)
      params.set('live','1')
      return begin(params)
    }
    if(!name.value.trim())name.setCustomValidity('Enter a room name.')
    if(kind==='private'&&pass.value.trim().length<8)pass.setCustomValidity('Use at least eight characters excluding surrounding spaces.')
    if(!form.reportValidity())return
    begin(new URLSearchParams({host:1}),{roomName:name.value.trim(),password:pass.value})
  }
  function hostPeer(direct){
    const params=new URLSearchParams({friends:1})
    if(drill)params.set('drill',JSON.stringify(drill))
    begin(params,undefined,{key:'new',url:service.api.replace(/^http/,'ws'),drill,direct})
  }
  find('direct').onclick=()=>hostPeer(true)
  find('relay').onclick=()=>hostPeer(false)
  async function begin(params,credentials,friend){
    const socket=friend?null:launch(live,location.origin,mode,params)
    pass.value=''
    pending=true
    for(const el of form.elements)if(el.id!=='cancelHost')el.disabled=true
    find('roomHelp').textContent='Connecting to the room…'
    const start=await connected
    if(!dialog.open)return
    dialog.oncancel=e=>e.preventDefault()
    find('cancelHost').onclick=()=>location.replace(soloPath)
    history.replaceState(null,'',location.pathname+'?'+params)
    const done=()=>{
      dialog.close()
      button.disabled=true
      button.setAttribute('aria-current','page')
      soloLink.removeAttribute('aria-current')
    }
    start(socket,credentials,friend,done)
  }
  document.body.append(dialog)
  dialog.showModal()
}
// Collect credentials in this document only. Never put them in an invite or browser storage.
let admission
if(issue){
  document.querySelector('#load').textContent=issue+' Choose Solo or return to Servers.'
  throw Error(issue)
}
if(peer){
  const dialog=document.createElement('dialog')
  dialog.id='admission'
  dialog.innerHTML=`<h2>${peer.key==='new'?'Host in this browser':'Join a friend'}</h2>
    <p>Only play with people you trust. Anyone with the link can join. The host controls the match. A host change restarts the round over relay. Classic unlocks save in this browser.</p>
    <p>Direct play can reveal your IP address to the other endpoint. Relay keeps it private from peers. Both use the room service.</p>
    ${peer.key==='new'?'':'<label><input type="checkbox" id="handoff" style="display:inline;width:auto"> Let this device take over if the host leaves</label>'}
    <button id="direct">Try direct</button><button id="relay">Relay only</button><a href="../../">Cancel</a>`
  document.body.append(dialog)
  dialog.querySelector('a').href=soloPath
  dialog.oncancel=()=>location.assign(soloPath)
  dialog.showModal()
  if(peer.drill)dialog.querySelector('h2').textContent+=' · '+peer.drill.title
  peer.direct=await new Promise(resolve=>{
    dialog.querySelector('#direct').onclick=()=>resolve(true)
    dialog.querySelector('#relay').onclick=()=>resolve(false)
  })
  peer.handoff=!!dialog.querySelector('#handoff')?.checked
  dialog.remove()
}
if(online&&(query.has('host')||query.has('private'))){
  const creating=query.has('host')
  const dialog=document.createElement('dialog')
  dialog.id='admission'
  dialog.innerHTML=`<form>
    <h2>${creating?'Create room':'Join private room'}</h2>
    ${creating?'<label>Room name<input id="roomName" required maxlength="32" autocomplete="off" placeholder="Friday night"></label>':''}
    <label>Password ${creating?'(optional)':''}<input type="password" id="passkey" minlength="8" maxlength="64" autocomplete="new-password" ${creating?'':'required'}></label>
    <p>${creating?'Leave blank for a public game. For a private room, use a unique password of at least 8 characters and share it separately.':'Enter the password from your host.'}</p>
    <button>${creating?'Create room':'Join room'}</button><a href="../../">Cancel</a>
  </form>`
  document.body.append(dialog)
  dialog.querySelector('a').href=soloPath
  dialog.oncancel=()=>location.assign(soloPath)
  dialog.showModal()
  admission=await new Promise(resolve=>{
    dialog.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      const name=dialog.querySelector('#roomName')
      const input=dialog.querySelector('#passkey')
      if(name&&!name.value.trim()){name.value='';name.reportValidity();return}
      if(input.value&&input.value.trim().length<8){
        input.setCustomValidity('Use at least eight characters excluding surrounding spaces.')
        input.oninput=()=>input.setCustomValidity('')
        input.reportValidity()
        return
      }
      resolve({roomName:name?.value.trim(),password:input.value})
      input.value=''
      dialog.close()
      dialog.remove()
    }
  })
}
export function takeAdmission(){
  const result=admission
  admission=undefined
  return result
}
export function invite(session){
  const url=new URL(location.href)
  url.search='?session='+session.id+(session.private?'&private=1':'')
  url.hash=''
  history.replaceState(null,'',url)
  const box=document.querySelector('#invite')
  box.querySelector('summary').textContent=session.name+' · '+(session.private?'Private':'Public')+' · Invite'
  const field=box.querySelector('input')
  field.setAttribute('aria-label','Room invite link')
  if(!box.querySelector('button')){
    box.open=true
    const button=document.createElement('button')
    button.textContent='Copy invite'
    button.onclick=async()=>{
      try{await navigator.clipboard.writeText(url.href);button.textContent='Copied'}
      catch{field.select();button.textContent='Copy selected link'}
    }
    box.append(button)
  }
  return url.href
}
