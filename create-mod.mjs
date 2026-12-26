import {mkdirSync,copyFileSync,readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs'
import {parseEnv} from 'node:util'
const [, ,id,port]=process.argv
if(!id||!/^[a-z][a-z0-9-]{0,31}$/.test(id)||!/^\d+$/.test(port)||+port<1024||+port>65535)
  throw Error('Usage: npm run mod:create -- my-range 8910')
const dir='mods/'+id,listing='listings/'+id+'.env'
if(existsSync(dir)||existsSync(listing))throw Error('Choose a new mod ID')
for(const file of readdirSync('listings').filter(f=>f.endsWith('.env'))){
  if(Number(parseEnv(readFileSync('listings/'+file,'utf8')).GAME_PORT)===+port)
    throw Error('Port already listed in '+file)
}
const title=id.split('-').map(s=>s.charAt(0).toUpperCase()+s.slice(1)).join(' ')
const config=JSON.parse(readFileSync('mods/quickdraw/config.json'))
mkdirSync(dir)
for(const file of ['rules.mjs','view.js'])copyFileSync('mods/quickdraw/'+file,dir+'/'+file)
writeFileSync(dir+'/config.json',JSON.stringify({...config,title},null,2)+'\n')
writeFileSync(listing,`PUBLIC=true
VERSION=1.0.0
TITLE="${title}"
MAP=de_dust2
MODE="Target race"
DESCRIPTION="A custom firing range on Long A."
GAME_PORT=${port}
COVER=local-${id}.jpg
HIDE_OFFLINE=true
`,{flag:'wx'})
console.log('Edit '+dir+'/config.json and '+listing+' then start it with:')
console.log('npm run mod -- '+id)
