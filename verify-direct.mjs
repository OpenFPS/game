// Two friends meet without any server, on a site that has none, by handing each other two codes.
// Needs npm run build.
import {readFileSync} from 'node:fs'
import {networkInterfaces} from 'node:os'
import assert from 'node:assert/strict'
import * as playwright from 'playwright-core'
import {serve} from './pages/verify.mjs'
const name=process.env.PAGES_BROWSER||'chromium',site=await serve(readFileSync('dist/current','utf8').trim())
const args=['--enable-gpu','--disable-features=WebRtcHideLocalIpsWithMdns','--disable-background-timer-throttling','--disable-renderer-backgrounding','--use-angle='+(process.platform==='darwin'?'metal':process.env.ANGLE||'swiftshader')]
const b=await playwright[name].launch(name==='chromium'?{args}:name==='firefox'?{firefoxUserPrefs:{'webgl.force-enabled':true}}:{}),errors=[]
// GitHub's machines draw without a graphics card.
const small={width:400,height:300}
async function page(path){
  const p=await (await b.newContext({viewport:small})).newPage()
  p.setDefaultTimeout(process.env.CI?120000:40000)
  // WebKit logs this, without throwing, for what is sent just after the other side has gone.
  const late=e=>name==='webkit'&&e.message==='Error sending string through RTCDataChannel.'
  p.on('pageerror',e=>late(e)||errors.push(e.message))
  p.on('websocket',s=>errors.push('A server was asked: '+s.url()))
  p.on('request',r=>{if(!r.url().startsWith(site.base)&&!/^(data|blob):/.test(r.url())&&!r.url().endsWith('/favicon.ico'))errors.push('Outside: '+r.url())})
  await p.goto(path.startsWith('http')?path:site.base+path)
  return p
}
// Safari hides this computer's address behind a name that only a home network can look up.
const mine=Object.values(networkInterfaces()).flat().find(a=>!a.internal&&a.family==='IPv4')?.address
const known=text=>{
  const code=text.split('#').pop(),parts=JSON.parse(Buffer.from(code,'base64url'))
  parts[6]=parts[6].map(([address,...rest])=>[mine&&address.endsWith('.local')?mine:address,...rest])
  return text.slice(0,-code.length)+Buffer.from(JSON.stringify(parts)).toString('base64url')
}
const net=(p,text)=>p.waitForFunction(t=>document.querySelector('#net').textContent.includes(t),text)
const clock=async p=>{const old=await p.textContent('#score');await p.waitForFunction(o=>document.querySelector('#score').textContent!==o,old)}
try{
  const host=await page('dust2/')
  await host.click('#multiplayer')
  assert.deepEqual(await host.locator('#admission [data-kind]').evaluateAll(all=>all.map(b=>b.dataset.kind)),['codes'])
  await host.setViewportSize({width:320,height:548})
  assert(await host.locator('#admission').evaluate(el=>el.scrollWidth<=el.clientWidth))
  await host.click('#hostDirect')
  await host.waitForSelector('#copyDirect:not([disabled])')
  assert(await host.locator('#inviteTitle').evaluate(el=>{const d=el.closest('dialog');return d.scrollWidth<=d.clientWidth}))
  await host.setViewportSize(small)
  await host.fill('#directReply','nonsense!');await host.click('#admitDirect')
  await host.getByText('not a complete reply code').waitFor()
  const guests=[]
  for(const n of [0,1]){
    await host.waitForSelector('#copyDirect:not([disabled])')
    const link=known(await host.inputValue('#directLink'))
    assert(link.length<900,'a link of '+link.length)
    const guest=await page(link)
    await guest.click('#answerDirect')
    await guest.waitForSelector('#replyCode')
    const reply=known(await guest.inputValue('#replyCode'))
    // People take their time.
    await guest.waitForTimeout(n?0:9000)
    await host.fill('#directReply',' '+reply+'\n');await host.click('#admitDirect')
    await host.getByText('Connected. '+(n+1)).waitFor()
    guests.push(guest)
  }
  await host.waitForSelector('#copyDirect:not([disabled])')
  await host.click('#closeDirect')
  // The other friend stays in the lobby.
  for(const [n,p] of [host,guests[0]].entries()){
    await p.fill('#name','Friend '+n)
    await p.click('#teamChoices button >> nth='+n%2)
    await p.waitForSelector('#hud:not([hidden])')
    await p.waitForSelector('#net[data-physics=ophysics]',{state:'attached'})
  }
  await net(host,'2 guests')
  await net(guests[0],'P2P');await clock(guests[0])
  // A page that froze for a while, as when it prepares its graphics, must not blame the host for the silence.
  await guests[0].evaluate(()=>{const now=performance.now.bind(performance);performance.now=()=>now()+25000})
  await guests[0].waitForTimeout(2500);assert(await guests[0].isHidden('#retry'),await guests[0].textContent('#load'))
  await net(guests[0],'P2P');await clock(guests[0])
  // One leaves, the others play on.
  await guests[1].close();await net(host,'1 guest');await clock(guests[0])
  await host.close()
  await guests[0].waitForFunction(()=>!document.querySelector('#retry').hidden)
  assert.deepEqual(errors,[])
  console.log(name+': friends met, played and left without a server')
}finally{await b.close();site.close()}
