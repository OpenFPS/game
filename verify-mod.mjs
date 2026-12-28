// Mods in real browsers: in solo, in a friends room, and when they misbehave. Needs npm run build.
import {readFileSync} from 'node:fs'
import {networkInterfaces} from 'node:os'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as playwright from 'playwright-core'
import {serve} from './pages/verify.mjs'
const name=process.env.PAGES_BROWSER||'chromium',site=await serve(readFileSync('dist/current','utf8').trim())
const args=['--enable-gpu','--disable-features=WebRtcHideLocalIpsWithMdns','--disable-background-timer-throttling','--disable-renderer-backgrounding','--use-angle='+(process.platform==='darwin'?'metal':process.env.ANGLE||'swiftshader')]
const b=await playwright[name].launch(name==='chromium'?{args}:name==='firefox'?{firefoxUserPrefs:{'webgl.force-enabled':true}}:{})
const file=site.release+'engine/public/mod.js'
const use=code=>site.files.set(file,code===null?null:Buffer.from(code))
const about='# Rules\n\n- Be **quick**\n- <img src=x onerror=alert(1)>\n\n[A link](javascript:alert(1))'
// The long description: Markdown becomes elements, and everything else stays text.
const told=async(p,where)=>{
  assert.equal(await p.textContent(where+' h3'),'Rules');assert.equal(await p.locator(where+' li').count(),2);assert.equal(await p.textContent(where+' strong'),'quick')
  assert.match(await p.textContent(where),/<img src=x onerror=alert\(1\)>.*\[A link\]\(javascript:alert\(1\)\)/s);assert.equal(await p.locator(where+' :is(img,a)').count(),0)
}
const mod=(hooks,uses=[])=>`export const info={name:'Test mod',version:'1.2.3',description:'A **quick** game',about:${JSON.stringify(about)},uses:${JSON.stringify(uses)}}\nexport const createMode=api=>({${hooks}})`
const away=new Map(),sum=text=>createHash('sha256').update(text).digest('hex')
async function open(path='dust2/',viewport={width:640,height:480}){
  const c=await b.newContext({viewport}),p=await c.newPage()
  // Another maker's site, as GitHub Pages serves it.
  await c.route('https://someone.github.io/**',r=>{
    const body=away.get(new URL(r.request().url()).pathname)
    return r.fulfill(body===undefined?{status:404}:{body,contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'}})
  })
  p.setDefaultTimeout(process.env.CI?120000:15000);p.errors=[];p.asked=[]
  p.on('pageerror',e=>p.errors.push(e.message))
  p.on('request',r=>p.asked.push(r.url()))
  await p.goto(path.startsWith('http')?path:site.base+path)
  return p
}
async function play(p,team=0){
  await p.click('#teamChoices button:enabled >> nth='+team)
  await p.waitForSelector('#hud:not([hidden])')
}
const clock=async p=>{const old=await p.textContent('#score');await p.waitForFunction(o=>document.querySelector('#score').textContent!==o,old)}
const shot=(p,what)=>process.env.SHOTS&&p.screenshot({path:process.env.SHOTS+'/'+name+'-'+what+'.png'})
const mine=Object.values(networkInterfaces()).flat().find(a=>!a.internal&&a.family==='IPv4')?.address
// See verify-direct.mjs.
const known=text=>{
  const code=text.split('#').pop(),parts=JSON.parse(Buffer.from(code,'base64url'))
  parts[6]=parts[6].map(([address,...rest])=>[mine&&address.endsWith('.local')?mine:address,...rest])
  return text.slice(0,-code.length)+Buffer.from(JSON.stringify(parts)).toString('base64url')
}
async function stock(){
  const p=await open();await play(p);await clock(p)
  assert(!p.asked.some(u=>/quickjs/.test(u)),'the stock game fetched the engine for mods')
  assert(!await p.locator('#modLine').isVisible());assert.equal(await p.locator('#modHud').count(),0)
  assert.deepEqual(p.errors,[]);await p.context().close()
}
async function deathmatch(viewport,what){
  const p=await open('dust2/',viewport)
  await p.getByText('First to 20 eliminations.').waitFor()
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const report=new URL(await p.getAttribute('#modLine a','href'))
  assert.equal(report.hostname,'github.com');assert.match(report.searchParams.get('body'),/[0-9a-f]{64}/)
  await shot(p,what+'-lobby');await play(p)
  // On a slow machine somebody has scored before the first picture.
  await p.locator('#modHud').getByText(/^T \d+  –  \d+ CT$/).waitFor();await clock(p);await shot(p,what+'-play')
  assert.deepEqual(p.errors,[]);await p.context().close()
}
// Text stays text, whatever a mod puts in it.
async function hostile(){
  const p=await open()
  await play(p);await p.locator('#modHud').getByText('<img src=x').waitFor()
  assert.equal(await p.locator('#modHud img').count(),0)
  assert.deepEqual(p.errors,[]);await p.context().close()
}
async function fails(when){
  const p=await open()
  // It breaks a second in. A slow machine shows the message without ever having shown the match.
  if(when==='later')await p.click('#teamChoices button:enabled >> nth=0')
  await p.getByText('mod stopped working').first().waitFor()
  await p.context().close()
}
// Slow motion, bullets one can see fly, and other guns, for both players of a room.
const custom=mod(`weapons:{all:{bulletSpeed:600,damage:0,rate:600},ak47:{name:'Blaster',magazine:77}},
 spawn(p){api.give(p.id,'ak47')},tick(){const f=api.match.frame;if(f===api.match.freeze+20)api.timeScale(.2)},
 command:(p,i)=>api.match.frame>api.match.freeze?{fire:true,weapon:0}:{},
 hud:()=>[{text:'x'+api.match.timeScale+' '+(api.bullets.list().length>3?'many':'few')}]`,['weapons','time','rules','input'])
async function changed(){
  await room(async p=>{
    await p.locator('#modHud').getByText('x0.2 many').waitFor()
    assert.match(await p.textContent('#hud'),/Blaster/i)
    await clock(p);assert.deepEqual(p.errors,[]);await shot(p,'changed')
  },'Test mod 1.2.3')
}
// A game from somebody else's site, by a link.
const publish=(code,served=code)=>{const hash=sum(code);away.set('/gun-game/mods/'+hash+'.js',served);return 'dust2/?mod=someone/gun-game&v='+hash}
async function listed(){
  const good=mod(`tick(){if(api.match.frame===200)api.health(1,1)},hud:()=>[{text:'Listed game'}]`,['players'])
  const path=publish(good)
  for(const viewport of [{width:1280,height:720},{width:390,height:700}]){
    const p=await open(path,viewport)
    // Straight to its lobby, without a question first.
    await p.getByText('Version 1.2.3 · by someone/gun-game').waitFor();assert.equal(await p.locator('dialog[open]').count(),0)
    assert(!/nobody has reviewed|sandbox/.test(await p.innerText('#lobby')))
    await p.getByRole('button',{name:'Disclaimer'}).click()
    assert.match(await p.innerText('#disclaimer'),/can move, heal and respawn players.*nobody has reviewed it/s);await shot(p,'disclaimer-'+viewport.width)
    await p.click('#disclaimer button');assert.equal(await p.locator('dialog[open]').count(),0)
    assert(new URL(await p.getAttribute('#modLine a','href')).searchParams.get('body').includes('someone/gun-game'))
    assert.equal(await p.textContent('#lobby h1'),'Test mod');assert.equal(await p.textContent('#modShort'),'A quick game');await told(p,'#modAbout')
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await shot(p,'lobby-'+viewport.width)
    await play(p);await p.locator('#modHud').getByText('Listed game').waitFor();await clock(p)
    assert.deepEqual(p.errors,[]);await p.context().close()
  }
  await room(async p=>{await p.locator('#modHud').getByText('Listed game').waitFor();await clock(p);assert.deepEqual(p.errors,[])},'Test mod 1.2.3',path)
  // Another file than the link says, none at all, one that never ends, and links that make no sense.
  for(const [bad,why] of [[publish('export const a=1','export const a=2'),/not the one/],['dust2/?mod=someone/gun-game&v='+'0'.repeat(64),/taken down/],
    [publish('export const info=1;for(;;);'),/more time/],[publish('// nothing'),/exports nothing/]]){
    const p=await open(bad);await p.getByText('This game cannot be played').waitFor()
    assert.match(await p.textContent('#admission'),why);assert.equal(await p.locator('#teamChoices button:enabled').count(),0);await p.context().close()
  }
  const p=await open('dust2/?mod=https://example.com/a&v=1');await p.getByText('Invalid game link').first().waitFor();await p.context().close()
}
async function room(check=async p=>{await p.locator('#modHud').getByText(' CT').waitFor();await clock(p)},name='Team deathmatch 1.0.0',path){
  const host=await open(path)
  // As on a slow connection: whoever is quick with the mouse still hosts the game the page is for.
  if(path){
    await host.route('**/quickjs.wasm',async r=>{await new Promise(q=>setTimeout(q,3000));await r.fallback()})
    await host.reload()
    assert(await host.isDisabled('#multiplayer'))
  }
  await host.click('#multiplayer');await host.click('#hostDirect')
  // A machine that is too slow gets the same message a player would, and may try the new link once.
  let guest
  for(let tries=1;;tries++){
    await host.waitForSelector('#copyDirect:not([disabled])')
    guest=await open(known(await host.inputValue('#directLink')))
    await guest.click('#answerDirect');await guest.waitForSelector('#replyCode')
    await host.fill('#directReply',known(await guest.inputValue('#replyCode')));await host.click('#admitDirect')
    await host.waitForFunction(()=>!/^(Connecting|Each friend)/.test(document.querySelector('#directStatus').textContent))
    const said=await host.textContent('#directStatus')
    if(said.startsWith('Connected. 1'))break
    console.log(name,'attempt',tries,said);assert(tries<2,said);await guest.context().close()
  }
  await host.click('#closeDirect')
  for(const [team,p] of [host,guest].entries()){
    await p.getByText('Version '+name.split(' ').at(-1)).waitFor();await play(p,team)
    // Say why a match ended, if it did.
    await check(p).catch(async e=>{throw Error(e.message+'\n'+(team?'Guest':'Host')+' saw: '+await p.textContent('#load')+' '+p.errors)})
  }
  // A guest of a listed game starts it once, to read what it is.
  if(!path)assert(!guest.asked.some(u=>/quickjs/.test(u)),'a guest runs the mod too')
  await host.context().close();await guest.context().close()
}
try{
  // Also on a fork with a game of its own.
  use('// No mod');await stock();await listed()
  use(readFileSync('sdk/team-deathmatch.mjs'))
  await deathmatch({width:1280,height:720},'desktop')
  await deathmatch({width:740,height:360},'phone')
  await room()
  use(custom);await changed()
  use(mod(`hud:()=>[{text:'<img src=x onerror=alert(1)>',x:50,y:20}]`));await hostile()
  use(mod(`tick(){if(api.match.frame>60)for(;;);}`));await fails('later')
  use(mod(`tick(){if(api.match.frame>60)'a'.repeat(3e6).indexOf('a'.repeat(1e6)+'b')}`));await fails('later')
  use('for(;;);\n'+mod(''));await fails('at once')
  console.log(name+': mods played in solo and with a friend, and broken ones ended with a message')
}finally{await b.close();site.close()}
