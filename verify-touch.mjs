// A staged opponent on the actual map. Only this test browser receives the
// fixture. The game still owns aiming, visibility, trigger, damage and unlocks.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
const root=readFileSync('dist/current','utf8').trim()
assert.match(root,/^dist\/site-[a-zA-Z0-9]+$/)
const browser=await chromium.launch({args:['--enable-gpu','--use-angle=metal']})
try{
  const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:844,height:390}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  const site='https://127.0.0.1/'
  await page.route(site+'**',r=>{
    const path=new URL(r.request().url()).pathname
    if(/^\/r\/[0-9a-f]+\/engine\/match\.js$/.test(path)){
      const body=readFileSync(root+path,'utf8').replace('export class Match{','class Base{')+`
        export class Match extends Base{
          reset(){
            super.reset()
            const [a,b]=this.players
            a.yaw=0;a.pitch=-.22
            b.p=a.p.slice();b.p[0]+=86;b.hp=1
          }
          step(inputs){
            inputs[1]={yaw:Math.PI,pitch:0,weapon:1,f:0,r:0}
            super.step(inputs)
          }
        }`
      return r.fulfill({body,contentType:'text/javascript'})
    }
    return r.fulfill({path:root+path+(path.endsWith('/')?'index.html':'')})
  })
  const key='cc:solo:v1:/:classic'
  await page.goto(site+'dust2/')
  await page.waitForSelector('#customize:enabled')
  await page.click('#customize')
  assert(!await page.isChecked('#autoShoot'))
  await page.check('#autoShoot')
  await page.evaluate(key=>localStorage.setItem(key,JSON.stringify({ladder:44,kills:{glock18:9}})),key)
  await page.reload()
  await page.waitForSelector('#customize:enabled')
  assert(await page.isChecked('#autoShoot'))
  await page.selectOption('#size','1')
  await page.click('#teamChoices button >> nth=0')
  await page.waitForSelector('#net[data-physics=ophysics]',{state:'attached'})
  const cdp=await page.context().newCDPSession(page)
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).kills.glock18,key)
  await page.waitForTimeout(4100)
  assert.equal(await read(),9)
  const point=await page.evaluate(()=>{
    for(let y=130;y<270;y+=10)for(let x=460;x<680;x+=10){
      if(document.elementFromPoint(x,y)?.id==='touch')return {x,y}
    }
  })
  assert(point,'No touch look surface')
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
  await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).kills.glock18===10,key,{timeout:8000})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  assert.equal(await read(),10)
  assert.deepEqual(errors,[])
  console.log('Touch toggle persisted, idle reticle stayed safe and touch aiming earned the tenth Glock kill')
  // Join a fresh peer simulation as the guest. A real Glock kill should
  // advance the same save without replacing it with the host's inventory.
  const total=await page.evaluate(async()=>{
    const scripts=document.querySelector('script[src]').src
    const {progress}=await import(new URL('../progress.js',scripts))
    const {open}=await import(new URL('packing.js',scripts))
    const store=progress('/','classic')
    if(!store.change({code:'glock18',skin:1}))throw Error('Solo unlock missing')
    const worker=new Worker(new URL('../peer-worker.js?mode=classic',scripts),{type:'module'})
    try{
      return await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('No guest award')),12000)
        const post=(id,i,motion=false)=>worker.postMessage({id,data:JSON.stringify(i),motion})
        let seq=0
        worker.onerror=e=>reject(Error(e.message))
        worker.onmessage=async({data:m})=>{
          if(m.ready){
            worker.postMessage({mode:'classic',add:true,id:0})
            worker.postMessage({add:true,id:1})
            post(0,{team:1,size:1})
            post(1,store.join({team:0,model:1}))
          }else if(m.frame){
            const s=JSON.parse(typeof m.data==='string'?m.data:await open(m.data))
            if(s.players[0].finish!==1)return reject(Error('Guest skin missing'))
            post(1,{seq:++seq,round:s.round,yaw:0,pitch:-.22,weapon:1,fire:s.frame>s.freeze},true)
          }else if(m.to===1){
            const msg=store.online(JSON.parse(m.data))
            if(msg.award){
              clearTimeout(timeout)
              resolve(progress('/','classic').data.kills.glock18)
            }
          }
        }
      })
    }finally{worker.terminate()}
  })
  assert.equal(total,11)
  console.log('Guest equipped the solo unlock and earned the next kill in a peer worker')
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('Storage blocked')}}))
  await page.reload()
  await page.waitForSelector('#customize:enabled')
  await page.click('#customize')
  await page.check('#autoShoot')
  assert.deepEqual(errors,[])
  console.log('Touch settings remain usable with browser storage blocked')
}finally{await browser.close()}
