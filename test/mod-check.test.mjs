import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const at=p=>fileURLToPath(new URL(p,import.meta.url))
test('the mod checker says what share of its time a mod uses',()=>{
 const said=execFileSync(process.execPath,[at('../sdk/check.mjs'),at('../sdk/team-deathmatch.mjs'),'5','2'],{encoding:'utf8'})
 const share=said.match(/It uses ([\d.]+)% of its share, 99th ([\d.]+)%, most ([\d.]+)%/)
 assert(share,said)
 assert(Number(share[1])>0&&Number(share[1])<100,said)
})
