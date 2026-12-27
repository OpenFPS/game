// Checks for the built games. The server browser runs the same ones against its combined site.
import {probePhysics} from '../test/physics-probe.mjs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'

// Serve a build on loopback only, under a project path like GitHub Pages.
export async function serve(root){
  const files=new Map()
  for(const file of readdirSync(root,{recursive:true,withFileTypes:true})){
    if(!file.isFile())continue
    const name=file.parentPath.slice(root.length+1)+(file.parentPath===root?'':'/')+file.name
    files.set(name,name.includes('/')?null:readFileSync(root+'/'+name))
  }
  for(const name of files.keys())assert(!/(^|\/)(\.env.*|CNAME|server\.mjs|game\.txt)$/.test(name),'Unexpected file '+name)
  // Runs under the same worker policy as a match.
  const release='r/'+JSON.parse(files.get('releases.json'))[0].id+'/'
  files.set('probe.js',probePhysics.toString()+`\npostMessage(await probePhysics({base:'./${release}engine/',ext:'js'}))`)
  const srv=createServer((req,res)=>{
    let key=req.url.split('?')[0].slice('/project/'.length)
    if(!key||key.endsWith('/'))key+='index.html'
    if(!req.url.startsWith('/project/')||!files.has(key)){res.writeHead(404);return res.end()}
    res.setHeader('Content-Type',({wasm:'application/wasm',js:'text/javascript',css:'text/css',html:'text/html',jpg:'image/jpeg',json:'application/json'})[key.split('.').pop()]||'text/plain')
    res.end(files.get(key)??readFileSync(root+'/'+key))
  })
  srv.listen(0,'127.0.0.1')
  await once(srv,'listening')
  return {base:'http://127.0.0.1:'+srv.address().port+'/project/',files,release,close:()=>srv.close()}
}

// p is an open page of the site with scripts allowed.
export async function checkGames({b,browser,p,base,release,directory,errors}){
  // Before any engine code runs, the static lobby should already match the mode.
  const firstPaint=await b.newPage({javaScriptEnabled:false})
  await firstPaint.goto(base+'dust2/')
  assert(await firstPaint.locator('#teamChoices').isVisible())
  await firstPaint.close()
  // Optional on GPU-capable machines. Starting a real match exercises the
  // audio listener and renderer as well as the simulation workers.
  if(process.env.PAGES_BROWSER){
    const game=await b.newPage()
    game.on('pageerror',error=>errors.push(error.message))
    await game.goto(base+'dust2/')
    await game.waitForFunction(()=>!document.querySelector('#teamChoices button').disabled||
      /failed/i.test(document.getElementById('load').textContent))
    assert(await game.isEnabled('#teamChoices button >> nth=0'),await game.textContent('#load'))
    await game.click('#teamChoices button >> nth=0')
    await game.waitForSelector('#net[data-physics=ophysics]',{state:'attached'})
    const score=await game.textContent('#score')
    await game.waitForFunction(old=>document.getElementById('score').textContent!==old,score,{timeout:12000})
    // A click beside the match menu goes back to the game. One inside it, or a drag that ends outside, does not.
    const open=()=>game.evaluate(()=>document.getElementById('panel').open)
    for(let n=0;n<5&&!await open();n++){await game.keyboard.press('Escape');await game.waitForTimeout(300)}
    assert(await game.isVisible('#pauseMenu'));const ammo=await game.textContent('#ammo')
    const box=await game.locator('#panel').boundingBox(),inside=[box.x+6,box.y+6],outside=[box.x/2,box.y+box.height/2]
    assert(outside[0]>4);await game.mouse.click(...inside);assert(await open(),'a click inside')
    await game.mouse.move(...inside);await game.mouse.down();await game.mouse.move(...outside);await game.mouse.up();assert(await open(),'a drag to the outside')
    await game.mouse.click(...outside);await game.waitForTimeout(500);assert(!await open(),'a click outside')
    assert.equal(await game.textContent('#ammo'),ammo,'closing the menu fired a shot')
    await game.close()
    assert.deepEqual(errors,[])
    console.log(browser.name(),'rendered Classic with an advancing clock')
  }
  await p.evaluate(async release=>{
    const {progress}=await import(new URL(release+'engine/progress.js',location.href))
    const game=progress('/test/','classic')
    game.solo({ladder:44,kills:{usp:9}})
    game.join({model:2})
    game.online({team:1})
    const award=()=>game.online({profile:{kills:{usp:999}},award:{code:'usp',serial:1}})
    if(!award().award.unlocked||award().award||game.data.kills.usp!==10)throw Error('Untrusted or duplicate award')
    if(!game.change({code:'usp',skin:1}))throw Error('Earned skin unavailable')
    game.join({model:2})
    game.online({team:1})
    award()
    const saved=progress('/test/','classic').data
    if(saved.kills.usp!==11||saved.models[1]!==2||saved.skins.usp!==1)throw Error('Handoff lost cosmetics or progress')
    if(progress('/other/','classic').data.kills.usp||progress('/test/','other').data.kills.usp)throw Error('Profile scope')
    const original=Storage.prototype.setItem
    try{
      Storage.prototype.setItem=()=>{throw Error('Storage disabled')}
      if(!game.change({team:0,model:1})||game.data.models[0]!==1)throw Error('Session-only progress unavailable')
    }finally{Storage.prototype.setItem=original}
  },release)
  const first=await p.evaluate(release=>new Promise((resolve,reject)=>{
    const worker=new Worker(release+'engine/worker.js',{type:'module'})
    const timeout=setTimeout(()=>{worker.terminate();reject(Error('Worker timeout'))},20000)
    worker.onerror=e=>{clearTimeout(timeout);reject(Error(e.message))}
    worker.onmessage=({data})=>{
      if(data.ready)worker.postMessage({})
      if(data.lobby)worker.postMessage({join:{name:'Test',size:2,team:1}})
      if(typeof data==='string'){
        clearTimeout(timeout)
        worker.terminate()
        resolve(JSON.parse(data))
      }
    }
  }),release)
  assert.equal(first.physics,'ophysics')
  assert.equal(first.players.length,4)
  assert.equal(first.human.filter(Boolean).length,1)
  console.log('Verified browser physics (static bodies, triangles)',await p.evaluate(()=>new Promise((resolve,reject)=>{
    const worker=new Worker('./probe.js',{type:'module'})
    const timeout=setTimeout(()=>{worker.terminate();reject(Error('Physics probe timeout'))},20000)
    worker.onerror=e=>{clearTimeout(timeout);worker.terminate();reject(Error(e.message))}
    worker.onmessage=e=>{clearTimeout(timeout);worker.terminate();resolve(e.data)}
  })))
}
