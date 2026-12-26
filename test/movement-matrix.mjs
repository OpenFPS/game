// Movement behaviour matrix across the scenarios a competitive player cares
// about: run, strafe, jump, crouch-jump, bunny hop, air strafe, landing,
// teleport cleanup, walk cap, scoped speed and spawn settling.
import {readFileSync} from 'node:fs'

export async function measureMovement({base,ext='mjs',mapFile}={}){
 const {Match,map,move}=await import(base+'match.'+ext)
 const idle={yaw:0,pitch:0,f:0,r:0,weapon:1}
 const out={}
 const fresh=()=>{const m=new Match(1,0,null);return m}
 // 1. run: 60 ticks forward, speed
 {
  const m=fresh(),a=m.players[0];const s=a.p.slice(0,3)
  for(let i=0;i<60;i++)m.step([{...idle,f:1},idle])
  out.runSpeed=Math.hypot(a.p[0]-s[0],a.p[1]-s[1])
 }
 // 2. strafe right speed
 {
  const m=fresh(),a=m.players[0];const s=a.p.slice(0,3)
  for(let i=0;i<60;i++)m.step([{...idle,r:1},idle])
  out.strafeSpeed=Math.hypot(a.p[0]-s[0],a.p[1]-s[1])
 }
 // 3. jump apex and airtime
 {
  const m=fresh(),a=m.players[0];const z0=a.p[2];let peak=z0,air=0
  for(let i=0;i<80;i++){m.step([{...idle,jump:i===0,f:1},idle]);peak=Math.max(peak,a.p[2]);if(!a.p[6])air++}
  out.jumpHeight=peak-z0;out.jumpAir=air
 }
 // 4. crouch-jump apex
 {
  const m=fresh(),a=m.players[0];const z0=a.p[2];let peak=z0
  for(let i=0;i<80;i++){m.step([{...idle,jump:i===0,duck:i<40,f:1},idle]);peak=Math.max(peak,a.p[2])}
  out.crouchJumpHeight=peak-z0
 }
 // 5. bunny hop: hold jump every tick while running; speed should NOT grow
 // unbounded (cap), and position should advance.
 {
  const m=fresh(),a=m.players[0];const s=a.p.slice(0,3)
  for(let i=0;i<120;i++)m.step([{...idle,jump:true,f:1},idle])
  out.bhopSpeed=(Math.hypot(a.p[0]-s[0],a.p[1]-s[1])*60/120)
 }
 // 6. air strafe: turn while airborne; measure horizontal speed retained
 {
  const m=fresh(),a=m.players[0]
  for(let i=0;i<10;i++)m.step([{...idle,f:1},idle])
  let vmax=0
  for(let i=0;i<40;i++){m.step([{...idle,jump:i===0,f:1,r:1,yaw:a.yaw+.05},idle]);vmax=Math.max(vmax,Math.hypot(a.p[3],a.p[4]))}
  out.airStrafeMax=vmax
 }
 // 7. walk cap (walk=1)
 {
  const m=fresh(),a=m.players[0];const s=a.p.slice(0,3)
  for(let i=0;i<60;i++)m.step([{...idle,walk:1,f:1},idle])
  out.walkSpeed=Math.hypot(a.p[0]-s[0],a.p[1]-s[1])
 }
 // 8. spawn settle: all players grounded within 80 ticks
 {
  const m=fresh()
  let ok=true
  for(let i=0;i<80;i++)m.step([...m.players.map(()=>idle)])
  for(const a of m.players)if(!a.p[6]&&!a.hp)continue
  out.spawnGrounded=m.players.every(a=>a.p[6]||a.p[7]!==72)
 }
 // 9. crouch speed
 {
  const m=fresh(),a=m.players[0];const s=a.p.slice(0,3)
  for(let i=0;i<60;i++)m.step([{...idle,duck:true,f:1},idle])
  out.crouchSpeed=Math.hypot(a.p[0]-s[0],a.p[1]-s[1])
 }
 // 10. stop time after input release (friction)
 {
  const m=fresh(),a=m.players[0]
  for(let i=0;i<60;i++)m.step([{...idle,f:1},idle])
  let ticks=0
  for(let i=0;i<120;i++){m.step([{...idle},idle]);ticks++;if(Math.hypot(a.p[3],a.p[4])<1)break}
  out.stopTicks=ticks
 }
 return out
}
