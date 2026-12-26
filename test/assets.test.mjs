import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {inventory} from '../pages/assets.mjs'

test('pack rejects same-size replacements, additions, links and loose mod assets',t=>{
  const root=mkdtempSync(join(tmpdir(),'pack-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const path=name=>join(root,name)
  for(const dir of ['runtime/public','docs/screenshots','mods/example'])mkdirSync(path(dir),{recursive:true})
  for(const name of ['hitboxes','nav','wood'])writeFileSync(path('runtime/'+name+'.json'),'{}')
  for(const name of ['classic-team4','classic-ak47','quickdraw'])writeFileSync(path('docs/screenshots/'+name+'.jpg'),'example')
  const file=path('runtime/public/pack.bin')
  writeFileSync(file,'stock')
  const lock=inventory(root)
  writeFileSync(file,'other')
  assert.throws(()=>inventory(root,lock),/Changed asset/)
  rmSync(file)
  assert.throws(()=>inventory(root,lock),/Missing asset/)
  symlinkSync(path('runtime/nav.json'),file)
  assert.throws(()=>inventory(root,lock),/link/)
  rmSync(file)
  writeFileSync(file,'stock')
  writeFileSync(path('runtime/public/new.png'),'unknown')
  assert.throws(()=>inventory(root,lock),/Unapproved/)
  rmSync(path('runtime/public/new.png'))
  writeFileSync(path('mods/example/cover.svg'),'unknown')
  assert.throws(()=>inventory(root,lock),/Unsupported mod/)
})
