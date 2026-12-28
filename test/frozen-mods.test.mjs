// Games written for mod-v1 keep working on every later version of the engine. The files in mods-v1/ are what
// people published once. Never edit them to make this pass: whatever broke them would break everybody else's.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {play,waysOut} from '../sdk/play.mjs'
const folder=new URL('./mods-v1/',import.meta.url)
for(const file of readdirSync(folder))test('a published game still plays: '+file,async()=>{
 const r=await play(readFileSync(new URL(file,folder),'utf8'))
 assert.equal(r.error,null);assert.deepEqual(r.trapped,[]);assert(r.rounds>=2)
 if(file==='gun-game.mjs')assert(r.spots>=20,'only '+r.spots+' of its places tried')
})
test('a game that breaks, or shuts somebody in, is told',async()=>{
 const mod=body=>`export const info={name:'Test',version:'1.0.0',uses:['players']}\nexport const createMode=api=>({${body}})`
 assert.match((await play(mod('tick(){if(api.match.frame>300)nothing()}'),{seconds:10})).error,/5 vs 5, after 5 s: .*nothing/)
 const under=await play(mod('spawn(p){api.place(p.id,{at:[-832,-760,-3000]})}'),{seconds:5})
 assert.deepEqual([under.error,under.spots,under.trapped],[null,1,[[-832,-760,-3000]]])
 assert.equal(waysOut([-832,-760,177]),8)
})
