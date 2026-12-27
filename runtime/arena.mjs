// The map of this process or browser worker.
import {readFileSync} from 'node:fs'
import {mapInfo,combine,mapFiles,mapName} from './public/maps.js'
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)))
export {mapName}
export const map=combine(mapFiles.map(name=>read('public/'+name)))
export const nav=read(mapInfo.nav)
