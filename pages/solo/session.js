import {live} from '../../deployment.js'
import {endpoints,launch,liveFor} from '../../live.js'
import {browser,site} from '../../project.js'
import {asked,fetchMod,link as naming} from '../../listing.js'
import * as serverless from './direct.js'
import {mapInfo,mapName} from './maps.js'
const query=new URLSearchParams(location.search)
export const mode=document.querySelector('meta[name=game]').content
export let endpoint,peer
let issue='',wanted
// Somebody else's game: {name, digest, code, info} once it is here and checked.
export let given
try{endpoint=launch(live,location.origin,liveFor(mapName),query)}catch(error){issue=error.message}
try{
  wanted=asked(query)
  if(wanted&&(mode!=='classic'||endpoint))throw Error('Invalid game link.')
}catch(error){issue=error.message}
const settings=['mod','v']
if(query.has('friends')){
  const service=endpoints(live,location.origin)
  const key=location.hash.slice(1)||'new'
  try{
    if(!service||query.get('friends')!=='1'||query.getAll('friends').length!==1||
      [...query.keys()].some(k=>k!=='friends'&&!settings.includes(k))||key!=='new'&&!/^[a-f0-9]{48}$/.test(key))throw Error()
    peer={key,url:service.api.replace(/^http/,'ws')}
  }catch{issue='Invalid friends invite.'}
}
// Friends without a server: the code in the link is the host's, and there is none on the host's own page.
if(query.has('direct')){
  try{
    if(query.get('direct')!=='1'||[...query.keys()].some(k=>k!=='direct'&&!settings.includes(k)))throw Error()
    const code=location.hash.slice(1)
    peer={key:code?'direct':'new',code}
  }catch{issue='Invalid invite.'}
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
for(const key of ['live','friends','direct','drill','preset','fork','shared','room','host','session','private'])solo.delete(key)
const soloPath=location.pathname+(solo.size?'?'+solo:'')
const soloLink=link('Solo',soloPath,!online)
let attach
const connected=new Promise(resolve=>{attach=resolve})
export function enableHosting(start){attach(start)}
{
  if(online)link('Multiplayer',null,true)
  else{
    const button=document.createElement('button')
    button.id='multiplayer'
    button.textContent='Multiplayer'
    button.setAttribute('aria-haspopup','dialog')
    // Somebody else's game must be here before it can be hosted, or its page would host the stock one.
    button.disabled=!!wanted
    button.onclick=()=>setup(button)
    bar.append(button)
  }
}
if(!service){
  const help=link('Host guide ↗','https://github.com/'+browser+'/blob/main/docs/live-matches.md')
  help.id='hostGuide'
  help.target='_blank'
  help.rel='noreferrer'
}
document.querySelector('#lobby main').prepend(bar)

// What each kind of room is good at, and what it costs. true is a plus.
const kindsOfRoom={
  public:['Anyone can find it. It runs on our server.',
    [true,'Fair: the server decides every hit'],[true,'Nobody sees your IP address'],[false,'Slower the farther you are from it']],
  private:['Not listed, and needs a password.',
    [true,'Fair, and nobody sees your IP address'],[false,'Slower the farther you are from it']],
  friends:['Runs in this tab. Anyone with your invite can join.',
    [true,'Try direct: least delay, but you see each other’s IP address'],[true,'Relay only: hides it, for a little more delay'],
    [true,'A friend can take over if you leave'],[false,'Keep this tab open, and play with people you trust']],
  codes:['Runs in this tab. They open your link and send you a short code back.',
    [true,'Works even when our servers are down'],[false,'You see each other’s IP address'],
    [false,'Some networks block it, such as phones and offices'],[false,'It ends when you leave']]
}
function setup(button){
  const dialog=document.createElement('dialog')
  dialog.id='admission'
  dialog.setAttribute('aria-labelledby','roomTitle')
  dialog.innerHTML=`<form class="hostForm">
    <small>MULTIPLAYER</small><h2 id="roomTitle"></h2>
    <div class="roomTypes" role="group" aria-label="Room type">
      ${!service||wanted?'':`
      <button type="button" data-kind="public">Public</button>
      <button type="button" data-kind="private">Private</button>`}
      ${service?'<button type="button" data-kind="friends">Friends · P2P</button>':''}
      <button type="button" data-kind="codes">Friends · No server</button>
    </div>
    <p id="roomHelp"></p>
    <ul id="roomFacts"></ul>
    <label>Room name<input id="roomName" required maxlength="32" autocomplete="off" placeholder="Friday night"></label>
    <label>Password<input id="passkey" type="password" required minlength="8" maxlength="64" autocomplete="new-password" placeholder="At least 8 characters"></label>
    <div class="roomActions">
      <button type="submit" id="createMatch">Create room</button>
      <button type="button" id="direct">Try direct</button>
      <button type="button" id="relay">Relay only</button>
      <button type="button" id="hostDirect">Host here</button>
      <button type="button" id="cancelHost">Cancel</button>
    </div>
  </form>`
  const find=id=>dialog.querySelector('#'+id)
  find('roomTitle').textContent=given?.info.name||mapInfo.name
  const name=find('roomName'),pass=find('passkey')
  const kinds=dialog.querySelectorAll('[data-kind]')
  if(kinds.length===1)dialog.querySelector('.roomTypes').hidden=true
  let kind
  function select(next){
    kind=next
    for(const option of kinds)option.setAttribute('aria-pressed',option.dataset.kind===kind)
    const friends=kind==='friends'||kind==='codes'
    name.closest('label').hidden=name.disabled=friends
    pass.closest('label').hidden=pass.disabled=kind!=='private'
    if(pass.disabled)pass.value=''
    find('createMatch').hidden=friends
    find('direct').hidden=find('relay').hidden=kind!=='friends'
    find('hostDirect').hidden=kind!=='codes'
    const [what,...facts]=kindsOfRoom[kind]
    find('roomHelp').textContent=what
    find('roomFacts').replaceChildren(...facts.map(([good,text])=>{
      const li=document.createElement('li')
      li.className=good?'plus':'minus'
      li.textContent=text
      return li
    }))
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
    if(kind==='friends'||kind==='codes')return
    if(!name.value.trim())name.setCustomValidity('Enter a room name.')
    if(kind==='private'&&pass.value.trim().length<8)pass.setCustomValidity('Use at least eight characters excluding surrounding spaces.')
    if(!form.reportValidity())return
    begin(new URLSearchParams({host:1}),{roomName:name.value.trim(),password:pass.value})
  }
  function hostPeer(direct){
    const params=new URLSearchParams({friends:1})
    begin(params,undefined,{key:'new',url:service.api.replace(/^http/,'ws'),direct})
  }
  find('direct').onclick=()=>hostPeer(true)
  find('relay').onclick=()=>hostPeer(false)
  find('hostDirect').onclick=()=>{
    const params=new URLSearchParams({direct:1})
    begin(params,undefined,{key:'new',room:inviting()})
  }
  async function begin(params,credentials,friend){
    if(given){for(const [k,v] of Object.entries(naming(given)))params.set(k,v);friend.given=given}
    const socket=friend?null:launch(live,location.origin,liveFor(mapName),params)
    pass.value=''
    pending=true
    for(const el of form.elements)if(el.id!=='cancelHost')el.disabled=true
    find('roomHelp').textContent='Connecting to the room…'
    find('roomFacts').replaceChildren()
    const start=await connected
    if(!dialog.open)return friend?.room?.close?.()
    dialog.oncancel=e=>e.preventDefault()
    find('cancelHost').onclick=()=>location.replace(soloPath)
    history.replaceState(null,'',location.pathname+'?'+params)
    const done=()=>{
      dialog.close()
      button.disabled=true
      button.setAttribute('aria-current','page')
      soloLink.removeAttribute('aria-current')
    }
    start(socket,credentials,friend,()=>{done();friend?.room?.show()})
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
// The host's room without a server, and the dialog that lets friends in one by one.
function inviting(){
  const room=serverless.host()
  let dialog
  room.show=()=>{
    if(dialog){if(!dialog.open)dialog.showModal();return}
    dialog=document.createElement('dialog')
    dialog.id='admission'
    dialog.setAttribute('aria-labelledby','inviteTitle')
    dialog.innerHTML=`<div class="hostForm"><h2 id="inviteTitle">Invite a friend</h2>
      <label>1. Send this link to one friend<input id="directLink" readonly placeholder="Preparing…"></label>
      <div class="roomActions"><button type="button" id="copyDirect" disabled>Copy link</button></div>
      <label>2. Paste the code they send back<input id="directReply" autocomplete="off" spellcheck="false"></label>
      <p id="directStatus" role="status">Each friend needs a link of their own. Keep this tab open.</p>
      <div class="roomActions"><button type="button" id="admitDirect">Connect</button><button type="button" id="closeDirect">Done</button></div></div>`
    const find=id=>dialog.querySelector('#'+id),say=text=>{find('directStatus').textContent=text}
    async function fresh(){
      find('directLink').value='';find('copyDirect').disabled=true
      try{
        const url=new URL(location.pathname+'?direct=1',location.href)
        if(given)for(const [k,v] of Object.entries(naming(given)))url.searchParams.set(k,v)
        url.hash=await room.invite()
        find('directLink').value=url.href;find('copyDirect').disabled=false
      }catch{say('This browser cannot connect directly.')}
    }
    find('copyDirect').onclick=()=>copy(find('directLink'),find('copyDirect'))
    find('admitDirect').onclick=async()=>{
      const reply=find('directReply')
      if(!reply.value.trim())return reply.focus()
      find('admitDirect').disabled=true;say('Connecting…')
      try{
        await room.accept(reply.value)
        say('Connected. '+room.guests+(room.guests===1?' friend is':' friends are')+' in. The link above is new, for the next one.')
        reply.value='';fresh()
      }catch(error){say(error.message);if(!/complete reply/.test(error.message))fresh()}
      find('admitDirect').disabled=false
    }
    find('closeDirect').onclick=()=>dialog.close()
    document.body.append(dialog);dialog.showModal();fresh()
  }
  const button=document.createElement('button')
  bar.querySelector('#hostGuide')?.remove()
  button.id='inviteDirect';button.type='button';button.textContent='Invite a friend';button.onclick=room.show
  bar.append(button)
  return room
}
// Fetches and checks somebody else's game behind its lobby. A window only opens if that fails.
async function fetchGame(wanted){
  const lobby=document.querySelector('#lobby'),title=lobby.querySelector('h1')
  lobby.classList.add('modLobby');title.textContent='Loading…'
  // The lobby names its maker, and that nobody has reviewed it.
  document.querySelector('#disclaimer').dataset.maker=wanted.name
  try{
    const code=await fetchMod(wanted),info=await inspect(code)
    title.textContent=info.name
    return {...wanted,code,info}
  }catch(error){
    const dialog=document.createElement('dialog'),make=(tag,text,to=dialog)=>{const el=document.createElement(tag);el.textContent=text;to.append(el);return el}
    dialog.id='admission';dialog.setAttribute('aria-labelledby','modTitle')
    make('h2','This game cannot be played').id='modTitle'
    make('p','By '+wanted.name)
    make('p',error.message).setAttribute('role','alert')
    const buttons=make('div','');buttons.className='roomActions'
    make('a','Back',buttons).href='../../'
    title.textContent=wanted.name
    document.body.append(dialog)
    dialog.oncancel=()=>location.assign(new URL('../../',document.baseURI))
    dialog.showModal()
    return new Promise(()=>{})
  }
}
function inspect(code){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('../mod-check.js',import.meta.url),{type:'module'})
    const end=(act,value)=>{clearTimeout(timer);worker.terminate();act(value)}
    const timer=setTimeout(()=>end(reject,Error('Its check took too long. Reload to try again.')),30000)
    worker.onerror=e=>end(reject,Error(e.message.replace(/^(Uncaught )?(Error: )?/,'').slice(0,200)||'Its check failed.'))
    worker.onmessage=({data})=>data.wants==='mod'?worker.postMessage({mod:code}):end(resolve,data.info)
  })
}
async function copy(field,button){
  const label=button.dataset.label??=button.textContent
  try{await navigator.clipboard.writeText(field.value);button.textContent='Copied'}
  catch{field.select();button.textContent='Copy the selected text'}
  setTimeout(()=>button.textContent=label,2000)
}
if(wanted){
  given=await fetchGame(wanted)
  if(peer)peer.given=given
  const button=document.querySelector('#multiplayer')
  if(button)button.disabled=false
}
if(peer?.code!=null){
  if(peer.key==='new')peer.room=inviting()
  else{
    const dialog=document.createElement('dialog')
    dialog.id='admission'
    dialog.innerHTML=`<h2>Join a friend</h2>
      <p>Only play with people you trust. You connect to each other directly, without a server, so you see each other’s IP address. The host controls the match.</p>
      <button type="button" id="answerDirect">Continue</button>
      <label hidden>Send this code to your friend, then keep this page open<input id="replyCode" readonly></label>
      <button type="button" id="copyReply" hidden>Copy code</button>
      <p id="directStatus" role="status"></p><a href="../../">Cancel</a>`
    document.body.append(dialog)
    dialog.querySelector('a').href=soloPath
    dialog.oncancel=()=>location.assign(soloPath)
    dialog.showModal()
    const find=id=>dialog.querySelector('#'+id)
    await new Promise(resolve=>{find('answerDirect').onclick=resolve})
    find('answerDirect').disabled=true
    find('directStatus').textContent='Preparing your code…'
    try{
      peer.room=await serverless.join(peer.code)
      find('answerDirect').hidden=true
      find('replyCode').value=peer.room.reply
      find('replyCode').closest('label').hidden=find('copyReply').hidden=false
      find('copyReply').onclick=()=>copy(find('replyCode'),find('copyReply'))
      find('directStatus').textContent='The match opens by itself once your friend has pasted it.'
      await peer.room.opened
    }catch(error){
      find('directStatus').textContent=error.message
      find('answerDirect').hidden=true
      await new Promise(()=>{})
    }
    dialog.remove()
  }
}else if(peer){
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
