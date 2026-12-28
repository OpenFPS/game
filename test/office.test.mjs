// The rules pick their map when they load, so these run with Office in a file (and process) of their own.
import test from 'node:test'
import assert from 'node:assert/strict'
process.env.GAME_MAP='office'
const {Match,map,site}=await import('../runtime/match.mjs')
const {location,landmarks}=await import('../runtime/locations.mjs')
const {maps,combine}=await import('../runtime/public/maps.js')
const {mapPage}=await import('../runtime/map-page.mjs')
const {readFileSync}=await import('node:fs')

test('every map has a page of its own',()=>{
 const html=readFileSync('runtime/public/index.html','utf8'),page=mapPage(html,'office')
 assert.equal(mapPage(html,'dust2'),html)
 assert.match(page,/<meta name="map" content="office">/)
 assert.match(page,/OFFICE<\/h1>/)
 assert.doesNotMatch(page,/DUST II|BOMB DEFUSAL/)
 assert.equal(maps.office.data,'office.json')
})
test('everybody starts on the floor, near their own side',()=>{
 const m=new Match(5)
 for(let round=0;round<4;round++){
  for(const a of m.players){
   assert(a.p[6],'player '+a.id+' is on the ground')
   assert(a.buy>0,'player '+a.id+' can buy')
   if(a.team)assert.match(location(a.p),/CT Spawn/)
  }
  m.reset()
 }
 assert.equal(m.carrier,null)
 assert.equal(site(m.players[0].p),undefined)
})
test('bots fight all over the building',()=>{
 const m=new Match(5),been=new Set(),idle=m.players.map(()=>null);m.spreadSeed=77
 for(let t=0;t<4*60*60;t++){m.step(idle);if(t%30===0)for(const a of m.players)if(a.hp)been.add(location(a.p))}
 assert(m.score[0]+m.score[1]>0,'rounds end')
 assert(been.size>=new Set(landmarks.map(l=>l[0])).size*.7,[...been].join())
 for(const a of m.players)assert(a.p[2]>-420,'nobody fell out of the map')
})
test('the back hall looks out through its windows, and pictures only slide by whole steps',()=>{
 assert(!map.ranges.some(([n])=>n==='glass/offwndwc'),'not drawn as a wall');assert(map.panes.ranges.some(([n,k])=>n==='glass/offwndwc'&&k>0))
 const known=new Set(map.ranges.map(r=>r[0]))
 for(const [name,[x,y,down]] of Object.entries(map.vary)){assert(known.has(name),name);assert(Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&down>=0&&down<=1,name)}
 // Doors and windows must stay where they are in their picture.
 for(const name of ['plaster/offwlld','plaster/offwlle','plaster/offwndwa'])assert.deepEqual(map.vary[name].slice(0,2),[0,0],name)
})
test('nothing of Dust II stands in Office',()=>{
 const read=f=>JSON.parse(readFileSync('runtime/public/'+f,'utf8')),dust=read('map.json'),own=read('office.json')
 assert.equal(map.drums,undefined)
 // Everything Office takes from the shared file. A name that is new here may be a place on the other map.
 const shared=['actors','arsenal','bundle','events','knifeParts','objective','offsets','recipe','silenced','soundbank','sounds','stab']
 assert.deepEqual(Object.keys(map).filter(k=>!(k in own)).sort(),shared)
 assert.ok(combine([dust]).drums.length)
})
