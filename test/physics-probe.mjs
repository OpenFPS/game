// Self-contained so Playwright can run this against a built or published site too.
export async function probePhysics({base,ext}){
  const {Match,map}=await import(base+'match.'+ext)
  const {createPhysics}=await import(base+'vphysics.'+ext)
  const world=createPhysics(map)
  const match=new Match(1,0,world)
  const [id,x,y,z]=world.heavy.find(([id])=>map.props[id][0].includes('barrel'))
  const a=match.players[0],start=a.p.slice(0,3)
  const grenade={p:[start[0],start[1],start[2]+62],v:[120,0,0],fuse:80,owner:0,kind:'he'}
  match.thrown.push(grenade)
  const item={p:start.slice(),code:'ak47',toss:true,owner:0,at:0}
  match.drops.push(item)
  world.drop(item,a)
  world.tick(match)
  world.strike(id,[x,y,z+20],[1,0,.3],2000)
  const idle={yaw:0,pitch:0,f:0,r:0,weapon:1}
  for(let j=0;j<12;j++)match.step([{...idle,jump:j===0,f:1},idle])
  const checks={
    terrain:world.triangles>0&&world.statics>0,
    forwardJump:a.p[0]>start[0]&&a.p[2]>start[2]+20,
    barrel:match.debris[id]?.[0]>x+1,
    grenade:grenade.p[0]>start[0]+10&&grenade.v[2]<0&&grenade.angles.every(Number.isFinite),
    weapon:Math.hypot(item.p[0]-start[0],item.p[1]-start[1])>10&&item.angles.some(v=>Math.abs(v)>.1)
  }
  match.reset()
  world.tick(match)
  checks.reset=!match.drops.length&&!match.thrown.length&&!match.debris[id]
  for(const [name,passed] of Object.entries(checks))if(!passed)throw Error('Physics probe failed for '+name)
  return [world.statics,world.triangles]
}
