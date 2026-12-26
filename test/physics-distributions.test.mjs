import test from 'node:test'
import assert from 'node:assert'
import {readFileSync} from 'node:fs'
import {scenes} from './physics-scenes.mjs'

// Recorded with physics-scenes.mjs from the original game's own solver, given its
// own settings: surfaces, weapon hulls and weights, and a jointed 16-part body.
// See test/reference/README.md. The middle of each distribution must stay close;
// `slack` is the allowed gap in units (or degrees, or seconds), next to a share
// of the recorded value.
const recorded=JSON.parse(readFileSync(new URL('physics-distributions.json',import.meta.url))).out
const slack=name=>/height|top/.test(name)?[10,.25]:/tilt/.test(name)?[5,0]:/seconds/.test(name)?[.3,0]:[10,.25]
// The original has no empty barrels to kick around, only ones too heavy to move.
// Ours roll on their own rules, so the match is looser.
const known={'barrel 2000 distance':40,'barrel 4000 distance':30,'barrel 4000 height':14,'body travel':14,
 // How far a shoved barrel rolls depends on how it tips: repeats differ by 15 units.
 'body into barrel':42}
const base=new URL('../',import.meta.url)

for(const group of ['barrels','weapons','grenades','bodies','contacts'])
 test(group+' behave like the reference',async()=>{
  const {out,faults}=await scenes(base,group)
  // reference.test.mjs compares grenades with recorded flights instead.
  if(group!=='grenades')for(const [name,now] of Object.entries(out)){
   const want=recorded[name][1],[units,share]=slack(name)
   const limit=known[name]??Math.max(units,want*share)
   assert.ok(Math.abs(now[1]-want)<=limit,`${name}: median ${now[1]}, reference ${want}, allowed ${limit}`)
  }
  for(const [name,count] of Object.entries(faults))assert.equal(count,0,name)
 })
