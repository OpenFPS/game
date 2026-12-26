import {chromium,firefox,webkit} from 'playwright-core'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {serve,checkGames} from './verify.mjs'
const root=readFileSync('dist/current','utf8').trim(),site=await serve(root)
const directory=JSON.parse(site.files.get('directory.json'))
assert(!directory.release||directory.release.kind==='range-v1')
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
  assert.equal(await p.locator('article').count(),directory.release?3:2)
  for(const slug of ['dust2','quickdraw'])assert.equal(await p.locator('a[href="./'+slug+'/"]').count(),1)
  if(directory.release&&!directory.standalone){
    const drill=new URL(await p.locator('.play').first().evaluate(a=>a.href))
    assert.deepEqual(JSON.parse(drill.searchParams.get('preset')),directory.release.config)
  }
  // The start page allows no scripts, so run the engine checks from a blank page on the same site.
  await p.route(site.base+'blank',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Checks</title>'}))
  await p.goto(site.base+'blank')
  await checkGames({b,browser,p,base:site.base,release:site.release,directory,errors})
  assert.deepEqual(errors,[])
  console.log('Start page, project paths and worker simulations passed')
}finally{await b?.close();site.close()}
