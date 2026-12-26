// npm run keep: adds the releases visitors may still be using to the build in dist/current.
import {readFileSync} from 'node:fs'
import {keep} from './releases.mjs'
import {project} from './policy.js'
import * as names from './project.js'
const published=site=>async path=>{
  for(let tries=1;;tries++){
    try{
      // The query skips copies that were cached before the last release.
      const response=await fetch(new URL(path,site)+'?'+Date.now(),{signal:AbortSignal.timeout(30000)})
      if(response.status===404)return null
      if(!response.ok)throw Error(path+': HTTP '+response.status)
      return Buffer.from(await response.arrayBuffer())
    }catch(error){if(tries===4)throw error;await new Promise(r=>setTimeout(r,tries*2000))}
  }
}
const site=process.argv[2]||project(process.env.GITHUB_REPOSITORY||names.game)
const kept=await keep(readFileSync('dist/current','utf8').trim(),published(site))
console.log('Kept from',site+':',kept.join(', ')||'no earlier releases')
