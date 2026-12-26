import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const b=await chromium.launch({args:['--use-angle=metal','--enable-gpu']})
try{
 const p=await b.newPage()
 const errors=[]
 p.on('pageerror',err=>errors.length<3&&errors.push(err.stack))
 for(const host of [process.env.LAN_IP,'127.0.0.1'].filter(Boolean)){
 await p.goto('http://'+host+':8896/')
 await p.waitForFunction(()=>document.querySelector('#load').textContent.includes('Connected'),null,{timeout:25000})
 assert.equal(await p.locator('#visibility').isVisible(),host==='127.0.0.1')
 await p.locator('#size').selectOption('5')
 assert.equal(await p.locator('#ctcount').textContent(),'0/5')
 }
 const status=async()=>await (await fetch('http://127.0.0.1:8896/community/status')).json()
 const s=await status()
 assert(!s.active && s.listed,"Requires an empty public room")
 {
 await p.click('#teamChoices button >> nth=1')
 await p.waitForSelector('#hud:not([hidden])',{timeout:20000})
 await p.waitForTimeout(5200)
 console.log('5v5 in-game',await status())
 const current=await status()
 assert(current.active && current.capacity===10 && current.players>=1)
 }
 assert.deepEqual(errors,[])
 console.log('Host-only button and game startup passed')
}finally{await b.close()}
