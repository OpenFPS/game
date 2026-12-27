// Mods in real browsers: in solo, in a friends room, and when they misbehave. Needs npm run build.
import {readFileSync} from 'node:fs'
import {networkInterfaces} from 'node:os'
import assert from 'node:assert/strict'
import * as playwright from 'playwright-core'
import {serve} from './pages/verify.mjs'
const name=process.env.PAGES_BROWSER||'chromium',site=await serve(readFileSync('dist/current','utf8').trim())
const args=['--enable-gpu','--disable-features=WebRtcHideLocalIpsWithMdns','--disable-background-timer-throttling','--disable-renderer-backgrounding','--use-angle='+(process.platform==='darwin'?'metal':process.env.ANGLE||'swiftshader')]
const b=await playwright[name].launch(name==='chromium'?{args}:name==='firefox'?{firefoxUserPrefs:{'webgl.force-enabled':true}}:{})
const file=site.release+'engine/public/mod.js'
const use=code=>site.files.set(file,code===null?null:Buffer.from(code))
const mod=(hooks,uses=[])=>`export const info={name:'Test mod',version:'1.2.3',uses:${JSON.stringify(uses)}}\nexport const createMode=api=>({${hooks}})`
async function open(path='dust2/',viewport={width:640,height:480}){
  const p=await (await b.newContext({viewport})).newPage()
  p.setDefaultTimeout(process.env.CI?40000:15000);p.errors=[];p.asked=[]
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
  await p.getByText('Mod: Team deathmatch 1.0.0').waitFor()
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const report=new URL(await p.getAttribute('#modLine a','href'))
  assert.equal(report.hostname,'github.com');assert.match(report.searchParams.get('body'),/[0-9a-f]{64}/)
  await shot(p,what+'-lobby');await play(p)
  await p.locator('#modHud').getByText('T 0  –  0 CT').waitFor();await clock(p);await shot(p,what+'-play')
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
  if(when==='later')await play(p)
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
async function room(check=async p=>{await p.locator('#modHud').getByText(' CT').waitFor();await clock(p)},name='Team deathmatch 1.0.0'){
  const host=await open()
  await host.click('#multiplayer');await host.click('#hostDirect')
  await host.waitForSelector('#copyDirect:not([disabled])')
  const guest=await open(known(await host.inputValue('#directLink')))
  await guest.click('#answerDirect');await guest.waitForSelector('#replyCode')
  await host.fill('#directReply',known(await guest.inputValue('#replyCode')));await host.click('#admitDirect')
  await host.getByText('Connected. 1').waitFor();await host.click('#closeDirect')
  for(const [team,p] of [host,guest].entries()){
    await p.getByText('Mod: '+name).waitFor();await play(p,team)
    // Say why a match ended, if it did.
    await check(p).catch(async e=>{throw Error(e.message+'\n'+(team?'Guest':'Host')+' saw: '+await p.textContent('#load')+' '+p.errors)})
  }
  assert(!guest.asked.some(u=>/quickjs/.test(u)),'a guest runs the mod too')
  await host.context().close();await guest.context().close()
}
try{
  await stock()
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
