import {chromium,firefox,webkit} from 'playwright-core'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {serve,checkGames} from './verify.mjs'
const root=readFileSync('dist/current','utf8').trim(),site=await serve(root)
const directory=JSON.parse(site.files.get('directory.json'))
assert(!directory.release||['range-v1','mod-v1'].includes(directory.release.kind))
assert(!site.files.has('site.js')&&!site.files.has('forks.js'),'The server browser belongs in its own repository')
assert.equal(readFileSync(root+'/'+site.release+'deployment.js','utf8'),'export const live="off"\n')
let b
try{
  const browser={chromium,firefox,webkit}[process.env.PAGES_BROWSER||'chromium']
  const args=process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-gpu']
  b=await browser.launch(browser===chromium&&process.env.PAGES_BROWSER?{args}:{})
  const p=await b.newPage()
  p.setDefaultTimeout(12000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const list=site.base+(directory.standalone?'games.html':'')
  await p.goto(list)
  for(const width of [1440,390,320]){
    await p.setViewportSize({width,height:820})
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  const drill=directory.release?.config
  assert.equal(await p.locator('article').count(),drill?3:2)
  for(const slug of ['dust2','quickdraw'])assert.equal(await p.locator('a[href="./'+slug+'/"]').count(),1)
  if(drill&&!directory.standalone){
    const drill=new URL(await p.locator('.play').first().evaluate(a=>a.href))
    assert.deepEqual(JSON.parse(drill.searchParams.get('preset')),directory.release.config)
  }
  // The start page allows no scripts, so run the engine checks from a blank page on the same site.
  await p.route(site.base+'blank',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Checks</title>'}))
  // Nothing may go ahead behind a dialog that asks the player first. Safari did.
  const guest=await b.newPage(),sockets=[]
  guest.on('websocket',s=>sockets.push(s.url()))
  await guest.goto(site.base+'dust2/?direct=1#code')
  await guest.waitForSelector('#admission[open] #answerDirect',{timeout:30000})
  await guest.waitForTimeout(5000)
  assert.equal(await guest.textContent('#load'),'Loading map…');assert.deepEqual(sockets,[])
  await guest.close()
  await p.goto(site.base+'blank')
  await checkGames({b,browser,p,base:site.base,release:site.release,directory,errors})
  assert.deepEqual(errors,[])
  console.log('Start page, project paths and worker simulations passed')
}finally{await b?.close();site.close()}
