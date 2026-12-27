// Preload the small set of simulation inputs before evaluating engine modules.
import {unpack} from './public/unpack.js'
import {mapInfo,combine,mapFiles} from './public/maps.js'
const files=new Map()
async function load(path){
  const url=new URL(path,import.meta.url)
  // Files named by their content are shared by all releases (pages/releases.mjs).
  const response=await fetch(/^public\/[0-9a-f]{20}\./.test(path)?url.href.replace(/\/r\/[0-9a-f]+\/engine\//,'/engine/'):url)
  if(!response.ok)throw Error('Missing simulation data '+path)
  const data=path.endsWith('.json')?await response.text():new Uint8Array(await unpack(await response.arrayBuffer()))
  files.set(url.href,data)
  return data
}
const [players,...parts]=await Promise.all(['public/players.json',...mapFiles.map(name=>'public/'+name),'public/motion.wasm',mapInfo.nav,'hitboxes.json','wood.json'].map(load))
const map=combine(parts.slice(0,mapFiles.length).map(text=>JSON.parse(text)))
await Promise.all([load('public/'+map.collision),load('public/'+JSON.parse(players).file)])
export function readFileSync(url){
  if(!files.has(url.href))throw Error('Unknown simulation file '+url)
  return files.get(url.href)
}
