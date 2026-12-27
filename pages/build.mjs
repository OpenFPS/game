// Publishes the games with a plain start page. The server browser lives in its own repository.
import {existsSync,mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {buildGame,ownGame,primary,read,readRelease} from './game.mjs'
import {modPath} from './listing.js'
import {project} from './policy.js'
import * as names from './project.js'
import {pending,seal} from './releases.mjs'
const name=process.env.GITHUB_REPOSITORY||names.game
const sha=process.env.GITHUB_SHA||'0'.repeat(40)
const site=project(name)
if(existsSync('CNAME')||existsSync('pages/CNAME'))throw Error('Custom domains are disabled')
const own=await ownGame()
const release=await readRelease(name,sha)
// Always create a new artifact. Never publish a checkout or an old build directory.
mkdirSync('dist',{recursive:true})
const out=mkdtempSync('dist/site-')
buildGame(out,{sha})
// Under its hash, so a link to this version never opens another one.
if(release){mkdirSync(out+'/mods');writeFileSync(out+'/'+modPath(own.digest),own.code)}
const escape=text=>String(text).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt()+';')
const card=(cover,title,detail,text,href)=>`<article>
    <img src="./${cover}.jpg" alt="">
    <div><h2>${escape(title)}</h2><small>${escape(detail)}</small><p>${escape(text)}</p><a class="play" href="${escape(href)}">Play ${escape(title)}</a></div>
  </article>`
const cards=[
  own?card('classic-team4',own.info.name,'Dust2 · Solo with bots or with friends',own.info.description||'A mod of Classic Dust2.','./dust2/'):
  card('classic-team4','Classic Dust2','Bomb defusal · Solo with bots','Choose a team, customize your loadout and attack or defend two bomb sites.','./dust2/'),
  ...own?[]:[card('classic-office','Classic Office','Hostage rescue · Solo with bots','Lead the hostages out through the snow, or keep the rescuers away from them.','./office/')]]
const page=read('pages/index.html').toString()
  .replace('<!--games-->',()=>cards.join('\n  '))
  .replaceAll('__REPO__',name).replaceAll('__SITE__',names.site)
writeFileSync(out+'/index.html',page)
writeFileSync(out+'/'+pending+'/start.css',read('pages/start.css'))
writeFileSync(out+'/release.json',JSON.stringify(release||{public:false}))
writeFileSync(out+'/directory.json',JSON.stringify({name,sha,release,solo:true,primary}))
seal(out)
writeFileSync('dist/current',out)
console.log('Pages artifact:',out,site)
if(process.env.GITHUB_OUTPUT)writeFileSync(process.env.GITHUB_OUTPUT,'path='+out+'\n',{flag:'a'})
