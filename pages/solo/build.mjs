import {packPhysics} from './pack-physics.mjs'
import {publicSocketOrigin} from '../live.js'
import {copyFileSync as copy, readFileSync,writeFileSync as write,mkdirSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {packed} from '../../runtime/public/unpack.js'
import {pending} from '../releases.mjs'
const root=fileURLToPath(new URL('../../',import.meta.url))
// Static hosts do not compress these. Pack those that shrink by a tenth or more.
function pack(from,to){
  const plain=readFileSync(from)
  if(packed(plain))throw Error('This file would be mistaken for a packed one: '+from)
  const small=gzipSync(plain,{level:6})
  if(small.length<plain.length*.9)write(to,small)
  else copy(from,to)
}

// Bundle only the checked-in game client and the modules needed for simulation.
export function buildSolo(out,{live='off',standalone=null,sha='0'.repeat(40)}={}){
  const src=root+'runtime'
  const dest=out+'/'+pending+'/engine',media=out+'/engine/public'
  for(const dir of [dest+'/public',media])mkdirSync(dir,{recursive:true})
  const read=file=>readFileSync(src+'/'+file,'utf8')
  for(const file of readdirSync(src+'/public',{withFileTypes:true})){
    if(!file.isFile()||file.name!=='LICENSE'&&!/^[-\w.]+\.(bin|css|html|jpg|js|json|mp3|otf|png|ttf|wasm|wav|LICENSE)$/.test(file.name))
      throw Error('Review unexpected runtime asset '+file.name)
    if(file.name==='index.html')continue
    // Pages look for media in one place, whatever their release.
    const to=/\.(js|json|css|wasm)$/.test(file.name)?dest+'/public/':media+'/'
    if(file.name.endsWith('.css'))write(to+file.name,read('public/'+file.name).replace(/url\((?!["']?(data:|#))/g,'url(../../../../engine/public/'))
    else (file.name.endsWith('.bin')?pack:copy)(src+'/public/'+file.name,to+file.name)
  }
  for(const name of ['hitboxes.json','nav.json','wood.json'])copy(src+'/'+name,dest+'/'+name)
  copy(src+'/hitboxes.json',dest+'/public/hitboxes.json')
  packPhysics(dest)
  for(const name of ['physics-tuning','body-parts','toss','grenade','blast','materials','ophysics','vphysics','match','mode-sdk','pace','own-mod','blocked-mods','sandbox','guest','ammunition','locations','equipment','rewind','sight','hitpose','ballistics','economy','cover','input','snapshot','profile-data']){
    const source=read(name+'.mjs').replace("'node:fs'","'./files.js'")
    if(source.includes('node:'))throw Error('Unsupported runtime import in '+name)
    write(dest+'/'+name+'.js',source.replaceAll(".mjs'",".js'"))
  }
  const config=standalone?.config??JSON.parse(readFileSync(root+'mods/quickdraw/config.json','utf8'))
  write(dest+'/config.json',JSON.stringify(config))
  const rules=readFileSync(root+'mods/quickdraw/rules.mjs','utf8')
  const browserRules=rules.replace("'./config.json' with {type:'json'}","'./config.js'")
  if(rules===browserRules)throw Error('Review the browser preset import in Quickdraw rules')
  write(dest+'/rules.js',browserRules)
  copy(root+'LICENSE',dest+'/LICENSE')
  copy(root+'mods/quickdraw/view.js',dest+'/public/range.js')
  copy(root+'pages/solo/session.js',dest+'/public/session.js')
  const sockets=live==='public'?publicSocketOrigin:live==='local'?'ws://127.0.0.1:8911 ws://127.0.0.1:8912 ws://127.0.0.1:8093':''
  const policy=`default-src 'none'; base-uri 'self'; form-action 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'self' https://*.github.io ${sockets}`
  const html=read('public/index.html')
  const script=html.match(/<script type=module>([\s\S]*?)<\/script>/)
  if(!script)throw Error('Missing game entry module')
  // session.js waits for the player's answer. Only this one place loads it first: when two do, Safari
  // makes just one of them wait, and the game connects behind the open dialog.
  const start=script[1].replace("import('./game.js')","import('./session.js').then(()=>import('./game.js'))")
  if(start===script[1])throw Error('Review the game entry module')
  write(dest+'/public/start.js',start)
  // Every lobby needs these, but the scripts only find out one after the other. Ask for them at once.
  const {images,bundle,propBundle,collision}=JSON.parse(read('public/map.json')),{file:players}=JSON.parse(read('public/players.json'))
  const ask=href=>`<link rel=preload as=fetch crossorigin href="${href}">`
  const early=['map','players','parts','motion','radar','windows','radio','match-audio','views','patterns','hitboxes','audio','spatial'].map(name=>ask('../../'+pending+'/engine/public/'+name+'.json')).join('')+
    [players,collision,propBundle,bundle,images].filter(Boolean).map(ask).join('')
  const entry=html.replace('<meta charset=utf-8>',`<meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer">`)
    .replace(script[0],'<link rel=modulepreload href="game.js">'+early+'<script type=module src="start.js"></script>')
  const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  for(const slug of ['dust2','quickdraw',...(standalone?['']:[])]){
    const range=slug!=='dust2'
    const folder=slug?out+'/'+slug:out
    mkdirSync(folder,{recursive:true})
    const base=(slug?'../':'./')+'engine/public/'
    let page=entry.replace(/(href="|src=")([-\w]+\.(?:css|js))"/g,'$1../../'+pending+'/engine/public/$2"')
      .replace('<meta charset=utf-8>',`<meta charset=utf-8><base href="${base}"><meta name="game" content="${range?'quickdraw':'classic'}">`)
    if(range){
      const title=escape(config.title)
      page=page.replace(/<title>.*?<\/title>/,()=>'<title>'+title+' · Target race</title>')
        .replace(/<small id=kind>.*<\/h1>/,()=>'<small id=kind>LONG A　 /　 TARGET RACE</small><h1>'+title+'</h1>')
        .replace(/<p id=roster>.*<\/p>/,'<p id=roster>First to '+Number(config.goal)+' targets wins.</p>')
        .replace('<div id=lobby>','<div id=lobby class="rangeLobby">')
        .replace('<p id=load','<button id=rangeJoin disabled>Preparing range…</button><p id=load')
    }
    write(folder+'/index.html',page)
  }
  // Old links retain mode and session metadata without serving another game bundle.
  mkdirSync(out+'/solo/public',{recursive:true})
  write(out+'/solo/public/index.html','<!doctype html><meta charset=utf-8><script src="redirect.js"></script>')
  write(out+'/solo/public/redirect.js',`const q=new URLSearchParams(location.search)
const target=q.get('mode')==='quickdraw'?'quickdraw':'dust2'
q.delete('mode')
location.replace('../../'+target+'/'+(q.size?'?'+q:''))
`)
  copy(root+'pages/solo/peer-worker.js',dest+'/peer-worker.js')
  write(dest+'/public/peers.js',readFileSync(root+'pages/solo/peers.js','utf8').replace('__RELEASE__',sha))
  copy(root+'pages/solo/direct.js',dest+'/public/direct.js')
  copy(src+'/public/network.js',dest+'/public/transport.js')
  for(const name of ['files.js','config.js','progress.js','world.js','physics-data.js','worker.js','mod-check.js','network.js'])copy(root+'pages/solo/'+name,dest+(name==='network.js'?'/public/':'/')+name)
  write(dest+'/public/game.js',read('public/game.js').replace('Local play · Start in LAN mode for other devices.','Solo practice · Choose a team to play with bots.'))
}
