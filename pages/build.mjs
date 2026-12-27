// Publishes the games with a plain start page. The server browser lives in its own repository.
import {existsSync,mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {buildGame,ownGame,primary,read,readRelease} from './game.mjs'
import {kind,modPath} from './listing.js'
import {project} from './policy.js'
import * as names from './project.js'
import {pending,seal} from './releases.mjs'
const name=process.env.GITHUB_REPOSITORY||names.game
const sha=process.env.GITHUB_SHA||'0'.repeat(40)
const site=project(name)
if(existsSync('CNAME')||existsSync('pages/CNAME'))throw Error('Custom domains are disabled')
const own=await ownGame()
const {release,standalone}=await readRelease(name,sha)
if(standalone&&name.toLowerCase()===names.game)throw Error('Use a fork for a standalone deployment')
// Always create a new artifact. Never publish a checkout or an old build directory.
mkdirSync('dist',{recursive:true})
const out=mkdtempSync('dist/site-')
buildGame(out,{sha,standalone:standalone?release:null})
// Under its hash, so a link to this version never opens another one.
if(release?.kind===kind){mkdirSync(out+'/mods');writeFileSync(out+'/'+modPath(own.digest),own.code)}
const escape=text=>String(text).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt()+';')
const card=(cover,title,detail,text,href)=>`<article>
    <img src="./${cover}.jpg" alt="">
    <div><h2>${escape(title)}</h2><small>${escape(detail)}</small><p>${escape(text)}</p><a class="play" href="${escape(href)}">Play ${escape(title)}</a></div>
  </article>`
// A published drill opens in this copy's own engine, with the settings the official browser would load.
const drill=release?.config&&'./quickdraw/?'+new URLSearchParams({fork:release.name.toLowerCase(),preset:JSON.stringify(release.config)})
const cards=[
  ...(drill?[card('quickdraw',release.TITLE,release.MODE+' · '+release.MAP,release.DESCRIPTION,standalone?'./':drill)]:[]),
  own?card('classic-team4',own.info.name,'Dust2 · Solo with bots or with friends',own.info.description||'A mod of Classic Dust2.','./dust2/'):
  card('classic-team4','Classic Dust2','Bomb defusal · Solo with bots','Choose a team, customize your loadout and attack or defend two bomb sites.','./dust2/'),
  card('quickdraw','Quickdraw','Target race · Solo with bots','Win ten targets with rotating weapons. Compare your accuracy and response time after each round.','./quickdraw/')]
const page=read('pages/index.html').toString()
  .replace('<!--games-->',()=>cards.join('\n  '))
  .replaceAll('__REPO__',name).replaceAll('__SITE__',names.site)
// A standalone drill owns the root, so the list of games moves aside.
writeFileSync(out+(standalone?'/games.html':'/index.html'),page)
writeFileSync(out+'/'+pending+'/start.css',read('pages/start.css'))
writeFileSync(out+'/release.json',JSON.stringify(release||{public:false}))
writeFileSync(out+'/directory.json',JSON.stringify({name,sha,release,solo:true,standalone,primary}))
seal(out)
writeFileSync('dist/current',out)
console.log('Pages artifact:',out,site)
if(process.env.GITHUB_OUTPUT)writeFileSync(process.env.GITHUB_OUTPUT,'path='+out+'\n',{flag:'a'})
