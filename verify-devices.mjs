// Layout, readability and startup checks across screen sizes. Run after a build.
// DEVICE_BROWSER=chromium|firefox|webkit. Rendering checks need working WebGL 2.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync,existsSync,mkdirSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {chromium,firefox,webkit} from 'playwright-core'
const root=resolve(readFileSync('dist/current','utf8').trim())
const name=process.env.DEVICE_BROWSER||'chromium'
const types={wasm:'application/wasm',js:'text/javascript',css:'text/css',html:'text/html',jpg:'image/jpeg',png:'image/png',json:'application/json'}
const log=[],asked=[],open=new Set(),gate={banks:false,held:[]}
const banks=new Set(Object.values(JSON.parse(readFileSync(new URL('./runtime/public/match-audio.json',import.meta.url),'utf8'))).map(b=>b.file))
const srv=createServer((req,res)=>{
  let path=decodeURIComponent(new URL(req.url,'http://x').pathname)
  if(path.endsWith('/'))path+='index.html'
  const file=resolve(root,'.'+path)
  if(!file.startsWith(root+sep)||!existsSync(file)){res.writeHead(404);return res.end()}
  const send=()=>{res.setHeader('Content-Type',types[file.split('.').pop()]||'application/octet-stream');res.end(readFileSync(file))}
  asked.push(file.split(sep).pop())
  open.add(file.split(sep).pop())
  res.on('close',()=>open.delete(file.split(sep).pop()))
  if(gate.banks&&banks.has(file.split(sep).pop()))gate.held.push(send)
  else send()
})
srv.listen(0,'127.0.0.1')
await once(srv,'listening')
const base='http://127.0.0.1:'+srv.address().port+'/'
const sizes={desktop:[1920,1080],laptop:[1366,768],tablet:[810,1080],phone:[393,852],small:[320,568],landscape:[844,390]}
const args=process.env.DEVICE_ARGS?.split(' ')||(name==='chromium'?['--enable-unsafe-swiftshader']:[])
const browser=await {chromium,firefox,webkit}[name].launch({args,executablePath:process.env.DEVICE_PATH,
  // Firefox rules out WebGL 2 on some virtual machines. Use its software renderer there.
  ...(name==='firefox'?{firefoxUserPrefs:{'webgl.force-enabled':true}}:{})})
const shots=process.env.DEVICE_SHOTS
if(shots)mkdirSync(shots,{recursive:true})
async function visit(path,[width,height],touch,init){
  const context=await browser.newContext({viewport:{width,height},hasTouch:touch,...(name==='firefox'?{}:{isMobile:touch})})
  const page=await context.newPage()
  page.setDefaultTimeout(process.env.CI?150000:60000)
  page.on('console',m=>log.push(m.text().replace(/\s+/g,' ').slice(0,300)))
  await page.route('https://**',route=>route.abort())
  if(init)await page.addInitScript(init)
  await page.goto(base+path)
  return page
}
const noGraphics=()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...rest){return /webgl/.test(kind)?null:get.call(this,kind,...rest)}}
try{
  await Promise.all(Object.entries(sizes).map(async([id,size])=>{
    const touch=!['desktop','laptop'].includes(id)
    for(const path of ['','dust2/']){
      const page=await visit(path,size,touch,path?noGraphics:undefined)
      if(!path)await page.waitForSelector('article')
      else await page.waitForSelector('#retry:not([hidden])')
      const seen=await page.evaluate(()=>{
        const shown=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'
        const text=[...document.querySelectorAll('body *')].filter(e=>shown(e)&&[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))
        const controls=[...document.querySelectorAll('button,a[href],select,input:not([type=checkbox])')].filter(shown)
        const label=e=>(e.id||e.className||e.tagName)+' '+e.textContent.trim().slice(0,20)
        return {lang:document.documentElement.lang,wide:document.documentElement.scrollWidth-innerWidth,
          tiny:text.filter(e=>parseFloat(getComputedStyle(e).fontSize)<12).map(label),
          short:controls.filter(e=>e.getBoundingClientRect().height<(matchMedia('(pointer:coarse)').matches?36:30)).map(label),
          outside:controls.filter(e=>{const r=e.getBoundingClientRect();return r.left<-1||r.right>innerWidth+1}).map(label),
          tabs:[...document.querySelectorAll('#session>*')].map(e=>Math.round(e.getBoundingClientRect().height)),
          cards:[...document.querySelectorAll('#teamChoices>div')].filter(shown).map(e=>['label','img','select','button'].map(s=>Math.round(e.querySelector(s).getBoundingClientRect().top)).join()),
          brand:document.querySelector('header .bar b')?.innerText}
      })
      const at=id+' /'+path
      if(shots)await page.screenshot({path:shots+'/'+name+'-'+id+'-'+(path.replace('/','')||'home')+'.png'})
      assert.equal(seen.lang,'en',at)
      assert(seen.wide<=0,at+' scrolls sideways by '+seen.wide)
      for(const key of ['tiny','short','outside'])assert.deepEqual(seen[key],[],at+' '+key)
      assert(new Set(seen.tabs).size<=1,at+' lobby tabs differ in height '+seen.tabs)
      if(seen.cards.length)assert.equal(seen.cards[0],seen.cards[1],at+' team cards are misaligned')
      if(!path)assert.match(seen.brand,/OPENFPS/,at)
      else{
        assert.match(await page.textContent('#load'),/3D graphics/)
        assert.equal(await page.textContent('#retry'),'Try again')
      }
      await page.context().close()
    }
  }))
  console.log(name,'layouts and the missing-graphics message passed at',Object.keys(sizes).length,'sizes')
  // Every menu: nothing cut off, nothing too small to read or tap.
  const left=['phone','small','landscape','tablet','laptop','desktop']
  // Slow machines draw one game at a time.
  await Promise.all((process.env.CI?[0]:[0,1]).map(async()=>{
    for(let id;id=left.shift();){
      const touch=!['desktop','laptop'].includes(id)
      const page=await visit('dust2/',sizes[id],touch)
      const press=target=>page.locator(target).first().evaluate(e=>e.click())
      const check=async menu=>{
        const seen=await page.evaluate(()=>{
          const box=document.querySelector('dialog[open]')
          const shown=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'
          const label=e=>(e.id||e.className||e.tagName)+' '+(e.textContent||'').trim().slice(0,20)
          const all=[...box.querySelectorAll('*')].filter(shown),r=box.getBoundingClientRect()
          const controls=all.filter(e=>e.matches('button,a[href],select,summary,input:not([type=checkbox])'))
          return {scrolled:box.scrollTop,wide:box.scrollWidth-box.clientWidth,off:r.left<-1||r.right>innerWidth+1||r.top<-1||r.bottom>innerHeight+1,
            tiny:all.filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim())&&parseFloat(getComputedStyle(e).fontSize)<13).map(label),
            short:controls.filter(e=>e.getBoundingClientRect().height<(matchMedia('(pointer:coarse)').matches?40:30)).map(label),
            // The strip of weapons scrolls sideways and has its own arrows.
            outside:controls.filter(e=>{const r=e.getBoundingClientRect();return !e.closest('#weaponRail')&&(r.left<-1||r.right>innerWidth+1)}).map(label)}
        })
        const at=id+' '+menu
        if(shots)await page.screenshot({path:shots+'/'+name+'-'+id+'-'+menu+'.png'})
        assert.equal(seen.scrolled,0,at+' opened part-way down')
        assert(seen.wide<=0,at+' scrolls sideways by '+seen.wide)
        assert(!seen.off,at+' runs off the screen')
        for(const key of ['tiny','short','outside'])assert.deepEqual(seen[key],[],at+' '+key)
        // The next menu must still open at its top.
        await page.evaluate(()=>{const box=document.querySelector('dialog[open]');box.scrollTop=box.scrollHeight})
        await press('dialog[open] #dismiss')
      }
      await page.waitForFunction(()=>!document.querySelector('#teamChoices button').disabled&&!document.querySelector('#openArmory').disabled)
      for(const [menu,button] of Object.entries({loadout:'#openArmory',aim:'#customize',controls:'#controls',audio:'#mix',controller:'#lobbyPad'})){await press(button);await check(menu)}
      assert.equal(await page.isVisible('#helpKeys'),!touch,id+' keyboard hints belong to keyboards')
      await press('#teamChoices button')
      await page.waitForSelector('#hud:not([hidden])')
      for(const [menu,action] of Object.entries({buy:'buy',match:'settings'})){
        if(touch)await page.locator('#touch [data-action='+action+']').tap()
        else await page.keyboard.press(action==='buy'?'b':'k')
        await page.waitForSelector('#panel[open]');await check(menu)
      }
      await page.context().close()
    }
  }))
  console.log(name,'menus are readable and fit at every size')
  if(!process.argv.includes('--layout-only')){
    // Hold every sound bank. The lobby and a real match must not wait for them.
    gate.banks=true
    asked.length=log.length=0
    const page=await visit('dust2/',sizes.landscape,true)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.waitForFunction(()=>!document.querySelector('#teamChoices button').disabled||/failed/i.test(document.querySelector('#load').textContent)).catch(async error=>{
      console.error('Stuck at:',await page.textContent('#load'),'· unfinished requests:',[...open].join(' ')||'none','· errors:',errors.join(' | ')||'none','· console:',log.slice(-6).join(' | ')||'none')
      throw error
    })
    assert(await page.isEnabled('#teamChoices button >> nth=0'),await page.textContent('#load'))
    await page.click('#teamChoices button >> nth=0')
    await page.waitForSelector('#hud:not([hidden])')
    const clock=await page.textContent('#score')
    await page.waitForFunction(old=>document.querySelector('#score').textContent!==old,clock)
    // No bank has been served yet. Slow machines may still be queueing weapon models.
    for(let i=0;i<240&&!gate.held.length;i++)await new Promise(r=>setTimeout(r,250))
    assert(gate.held.length>0,'Sound banks were expected to load in the background')
    if(shots)await page.screenshot({path:shots+'/'+name+'-play.png'})
    gate.banks=false
    for(const send of gate.held.splice(0))send()
    for(let i=0;i<240&&[...banks].some(b=>!asked.includes(b));i++)await new Promise(r=>setTimeout(r,250))
    assert([...banks].every(b=>asked.includes(b)),'Background downloads did not finish')
    assert.deepEqual(errors,[])
    console.log(name,'match started before sound banks arrived, then loaded them in the background')
  }
}finally{await browser.close();srv.closeAllConnections();srv.close()}
