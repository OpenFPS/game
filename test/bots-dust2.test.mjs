process.env.GAME_MAP='dust2'
const {bots,test,assert,Match,plantSpot,plantable,site}=await import('./bots.mjs')
bots(1)
test('the bomb goes down in different spots, all of them in the site',()=>{
 const m=new Match(5,0);m.spreadSeed=77
 for(const area of ['A','B']){
  const seen=new Set()
  for(m.round=1;m.round<=12;m.round++){const p=plantSpot(m,plantable[area]);assert.equal(site(p),area);seen.add(p.join())}
  assert(seen.size>=4,area+' has '+seen.size)
 }
})
