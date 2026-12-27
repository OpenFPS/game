// Did a change alter the game? npm run parity -- origin/main
// Plays the recorded match, and bots on their own, on another commit and on the working copy.
import {execFileSync} from 'node:child_process'
import {mkdtempSync,realpathSync,rmSync,symlinkSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {parting} from './play.mjs'
const ref=process.argv[2]??'origin/main',root=fileURLToPath(new URL('../../',import.meta.url))
const git=(...a)=>execFileSync('git',['-C',root,...a],{encoding:'utf8'}).trim()
const sha=git('rev-parse','--verify',ref+'^{commit}'),old=realpathSync(mkdtempSync(tmpdir()+'/parity-old-'))
let changed=0
try{
 git('worktree','add','--quiet','--detach','--force',old,sha)
 for(const dir of ['node_modules','runtime/node_modules'])if(existsSync(root+dir))symlinkSync(root+dir,old+'/'+dir)
 const PARITY_ROOT=pathToFileURL(old+'/').href
 const cases=['','0','1'].flatMap(mix=>[['direct',2,mix],['direct',1,mix],['direct',0,mix]]).concat([['solo',1,''],['public',2,'']])
 await Promise.all(cases.map(async([path,players,GAME_MIX])=>{
  const at=await parting([path,players,{GAME_MIX,PARITY_ROOT}],[path,players,{GAME_MIX}])
  if(at)changed++
  console.log(at?'CHANGED':'same   ',path,players?players+' scripted':'ten bots','mix '+(GAME_MIX||'usual'),at)
 }))
}finally{
 try{git('worktree','remove','--force',old)}catch{rmSync(old,{recursive:true,force:true});git('worktree','prune')}
}
console.log(changed?changed+' matches differ from '+sha.slice(0,7):'Identical to '+sha.slice(0,7)+' on every tick')
process.exitCode=changed?1:0
