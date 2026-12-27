import {resolve} from 'node:path'
import {existsSync,readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {pathToFileURL} from 'node:url'

const root = resolve(process.env.CLASSIC_DIR || 'runtime')
const game = resolve(root,'server.mjs')
if (!existsSync(game)) throw Error('Set CLASSIC_DIR to a local Classic runtime with assets')
if (!readFileSync(game,'utf8').includes('/community/status')) {
  throw Error('Apply status.patch to the Classic runtime first. See README.md')
}
const range = process.argv.includes('--quickdraw')?'quickdraw':process.argv.includes('--mod')?process.argv[process.argv.indexOf('--mod')+1]||'!':null
if(range&&!/^[a-z][a-z0-9-]{0,31}$/.test(range))throw Error('Expected a local mod ID')
if(range && !readFileSync(game,'utf8').includes('RANGE_DIR'))throw Error('Install the engine adapter in mods/quickdraw first')
if(range)process.env.RANGE_DIR=resolve('mods',range)
else delete process.env.RANGE_DIR
const config = parseEnv(readFileSync('listings/'+(range||'classic')+'.env','utf8'))
if(!/^\d+$/.test(config.GAME_PORT)||Number(config.GAME_PORT)<1024||Number(config.GAME_PORT)>65535)throw Error('Invalid GAME_PORT')
process.env.PORT = config.GAME_PORT
delete process.env.DB_PASSWORD
delete process.env.GITHUB_CLIENT_SECRET
delete process.env.GITHUB_CREDENTIALS_PATH
if (process.env.LAN_IP) process.argv.push('--lan')
if(process.env.GAME_MODE&&process.env.GAME_MODE!=='off')process.env.GAME_MODE=resolve(process.env.GAME_MODE)
process.chdir(root)
await import(pathToFileURL(game))
