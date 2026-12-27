import {awpSpeed,blend,share} from './mix.js'
// Community weapon_*.txt MaxPlayerSpeed, in map units per second.
const runSource={
 glock18:250,usp:250,p228:250,deagle:250,fiveseven:250,elite:250,
 m3super90:220,xm1014:240,tmp:250,mac10:250,mp5:250,ump45:250,p90:245,
 galil:215,famas:220,ak47:221,m4a1:230,aug:221,sg552:235,
 scout:260,awp:210,g3sg1:210,sg550:210,m249para:220,
 knife:250,c4:250,he:250,flash:250,smoke:245
}
// Only these weapons override the base speed at a reduced field of view.
const scopedSource={awp:150,scout:220,g3sg1:150,sg550:150,sg552:200}
// CS:GO 1.35.8.0 weapon data, for modes that ask for its rules. `a.game` says so.
const runGo={
 glock18:240,usp:240,p228:240,deagle:230,fiveseven:240,elite:240,
 m3super90:220,xm1014:215,tmp:240,mac10:240,mp5:220,ump45:230,p90:230,
 galil:215,famas:220,ak47:215,m4a1:225,aug:220,sg552:210,
 scout:230,awp:200,g3sg1:215,sg550:215,m249para:195,
 knife:250,c4:250,he:245,flash:245,smoke:245
}
const scopedGo={awp:100,scout:230,g3sg1:120,sg550:120,sg552:150,aug:150}
export function cyclingBolt(a){
 const code=a.loadout[a.weapon]
 return (code==='awp'||code==='scout')&&a.rest<60&&a.firedCode===code&&a.delay>14
}
export function limit(a,i,predictCarrier){
 if(!a)return 250
 const [run,scoped]=a.game==='csgo'?[runGo,scopedGo]:[runSource,scopedSource]
 if(a.throwDelay>24)return run[a.thrownKind]??run.he
 let slot=a.weapon
 if(predictCarrier!==undefined){
  // Replay each unacknowledged switch against the available inventory.
  // The server has already resolved these choices before calling advance.
  if(i.grenade&&a.grenades?.[i.grenade])return run[i.grenade]
  if(i.knife||i.c4&&predictCarrier)return run.knife
  if(a.loadout[i.weapon])slot=i.weapon
 }else{
  if(a.selected)return run[a.selected]??run.he
  if(a.knife||a.c4)return run.knife
 }
 const code=a.loadout[slot],own=a.guns?.[code]?.custom.runSpeed
 // By Source's rules the AWP is still part CS:GO: `awp` in mix.js.
 const of=(set,go)=>code==='awp'&&set!==go?blend(set.awp,go.awp,awpSpeed(a)):set[code]
 const usual=of(run,runGo)
 if(i.zoom&&scoped[code]&&(slot!==a.weapon||!a.reload&&!a.bolt&&!cyclingBolt(a))){
  const aiming=of(scoped,scopedGo)
  return own?own*aiming/usual:aiming
 }
 return own??usual??run.knife
}
// What a mode may change with its `movement` setting: [default, least, most].
const settings={gravity:[800,0,4000],friction:[4,0,20],airAcceleration:[10,0,1000],jumpHeight:[57,0,1000],stamina:[1,0,4],hopCap:[1.1,0,100],topSpeed:[3500,100,10000]}
// Which game's movement to start from. Every setting above can still be changed.
const games={source:{},csgo:{friction:5.2,airAcceleration:12}}
export function movementRules(custom,game){
 if(custom===undefined&&game===undefined)return
 game??='source';custom??={}
 if(!custom||typeof custom!=='object')throw Error('Invalid movement settings')
 if(!Object.hasOwn(games,game))throw Error('Mode game must be '+Object.keys(games).join(' or '))
 const rules={game,autoHop:custom.autoHop===true}
 for(const [key,[usual]] of Object.entries(settings))rules[key]=custom[key]??games[game][key]??usual
 for(const key of Object.keys(custom))if(!(key in settings)&&key!=='autoHop')throw Error('Unknown movement setting '+key)
 for(const [key,[,least,most]] of Object.entries(settings))
  if(!Number.isFinite(rules[key])||rules[key]<least||rules[key]>most)throw Error('Movement setting '+key+' must be '+least+' to '+most)
 return Object.freeze(rules)
}
const stock=movementRules({})
export function advance(sim,i,a,players,predictCarrier,rules=stock){
 sim.rules(rules.gravity,rules.friction,rules.airAcceleration,rules.jumpHeight,rules.stamina,rules.autoHop,rules.hopCap,rules.topSpeed,rules.game==='csgo')
 sim.clearBodies()
 if(players)for(const other of players){
  if(other===a||!other.hp)continue
  const p=other.p
  sim.body(p[0],p[1],p[2],p[7])
 }
 sim.look(i.pitch||0)
 return sim.tick(i.f||0,i.r||0,i.yaw||0,i.jump,i.duck,i.walk,limit(a,i,predictCarrier)*(Number.isFinite(a?.speedScale)?Math.max(.1,Math.min(3,a.speedScale)):1)*(a?.game==='csgo'&&!a.p[6]?1:a?.tag??1))
}

// Being shot slows you ("tagging"). Both games' rules run side by side and are averaged by the
// `slowdown` setting of mix.js.
// Source: every hit sets your speed to 65% or 50%, and it comes back evenly in 1 to 1.5 s. The
// heavier guns slow you less. That is odd, but it is what the game does: test/reference/hits.
const heavy=new Set(['Rifles','Shotguns','Snipers'])
// CS:GO: how much a hit slows someone at rest, and how much more it does for each part they
// were still shaken.
const stagger={Snipers:[.39,.5],Rifles:[.44,.1],Heavy:[.4,.22],Shotguns:[.35,.1],SMGs:[.53,.3],Pistols:[.56,.05]}
export function tag(a,group,damage=0,region='chest'){
 const much=share(a,'slowdown'),slow=a.slow??=[1,1],low=region==='leg'||region==='foot'||a.p[7]===54
 const flinches=heavy.has(group)&&!low&&region!=='blast'
 if(!flinches)slow[0]=.5
 else if(Math.hypot(a.p[3],a.p[4],a.p[5])<300)slow[0]=.65
 // A blast slows less the weaker it is. Bullets slow by weapon alone.
 const [first,more]=region==='blast'?[Math.min(1.5,1.35-.02625*damage),.1]:stagger[group]??[1,1]
 const shaken=a.shaken??1,speed=limit(a,{}),light=(speed-120)/130
 a.shaken=Math.min(shaken,first-(1-shaken)*more)
 const least=Math.max(.2,speed>250?.28:.25*(1.2*(speed-80)/170-.08))
 const now=Math.max(least,Math.min(a.shaken*(light<.15?.2:.8*light+.08),Math.max(.65,first)))
 slow[1]=Math.min(slow[1],now)
 a.tag=blend(...slow,much)
 a.p[9]=Math.min(80,(a.p[9]||0)+8*(1-now)*much)
}
export function recoverTag(a){
 if(a.shaken<1)a.shaken=Math.min(1,a.shaken+.35/60)
 if(!(a.tag<1)||!a.p[6])return
 a.slow=[Math.min(1,a.slow[0]+1/180),Math.min(1,a.slow[1]+.4/60)]
 a.tag=blend(...a.slow,share(a,'slowdown'))
}
