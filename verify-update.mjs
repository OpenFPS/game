// A visitor holds a page from before an update. Plays from it on the updated site: everything it
// loads must come from its own release. Needs npm run build.
import {appendFileSync,cpSync,mkdtempSync,readFileSync,renameSync,rmSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import * as playwright from 'playwright-core'
import {serve} from './pages/verify.mjs'
import {keep,pending,seal} from './pages/releases.mjs'
const old=readFileSync('dist/current','utf8').trim(),[{id}]=JSON.parse(readFileSync(old+'/releases.json'))
const out=mkdtempSync('dist/update-');let site,b
try{
  // The update: the engine no longer fits the old scripts.
  cpSync(old,out,{recursive:true})
  renameSync(out+'/r/'+id,out+'/'+pending)
  for(const file of ['match','rules','public/movement'])appendFileSync(out+'/'+pending+'/engine/'+file+'.js','\nthrow Error("A newer release")\n')
  const next=seal(out)
  assert.notEqual(next,id)
  assert.deepEqual(await keep(out,async path=>existsSync(old+'/'+path)?readFileSync(old+'/'+path):null),[id])
  site=await serve(out)
  const name=process.env.PAGES_BROWSER||'chromium'
  b=await playwright[name].launch(name==='chromium'?{args:['--enable-gpu','--use-angle='+(process.platform==='darwin'?'metal':process.env.ANGLE||'swiftshader')]}:
    // Firefox sometimes refuses to draw at all on a computer without a graphics card, as GitHub's are.
    name==='firefox'?{firefoxUserPrefs:{'webgl.force-enabled':true}}:{})
  const p=await b.newPage(),errors=[],used=new Set()
  p.on('pageerror',e=>errors.push(e.message))
  p.context().on('response',r=>{
    if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url())
    const release=r.url().match(/\/r\/([0-9a-f]+)\//);if(release)used.add(release[1])
  })
  // What was still going on, should the lobby never open.
  const waiting=new Set(),notes=[]
  p.context().on('request',r=>waiting.add(r));for(const end of ['requestfinished','requestfailed'])p.context().on(end,r=>waiting.delete(r))
  p.on('console',m=>['error','warning'].includes(m.type())&&notes.push(m.text().slice(0,300)));p.on('worker',w=>notes.push('worker '+w.url()))
  await p.route('**/dust2/',route=>route.fulfill({contentType:'text/html',body:readFileSync(old+'/dust2/index.html')}))
  await p.goto(site.base+'dust2/')
  await p.waitForSelector('#teamChoices button:not([disabled])',{timeout:30000}).catch(async e=>{
    console.error({errors,notes,waiting:[...waiting].map(r=>r.url()),status:await p.evaluate(()=>[...document.querySelectorAll('[role=status]')].map(x=>x.id+': '+x.textContent))})
    throw e
  })
  await p.click('#teamChoices button >> nth=0')
  await p.waitForSelector('#net[data-physics=ophysics]',{state:'attached',timeout:30000})
  assert.deepEqual(errors,[]);assert.deepEqual([...used],[id])
  console.log(name+': a page from before an update still plays, on its own release')
}finally{await b?.close();site?.close();rmSync(out,{recursive:true})}
