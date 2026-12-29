// The window of bombsite B can be climbed into from the middle: onto the rock, then through, each with one plain jump.
import test from 'node:test'
import assert from 'node:assert/strict'
import {move} from '../runtime/match.mjs'
const body=(x,y,z)=>{const p=[x,y,z,0,0,0,0,72,0,0,0,0,0,0,0,0];for(let k=0;k<60;k++)walk(p);return p}
const player={hp:1,loadout:['ak47'],weapon:0,id:0},walk=(p,yaw=0,f=0,jump=false)=>move(p,{yaw,pitch:0,f,r:0,jump},player,[])
test('one jump leads from the sand onto the rock',()=>{
 for(const y of [2585,2595,2605]){
  const p=body(-1140,y,100),sand=p[2];for(let t=0;t<120;t++)walk(p,Math.PI,1,t===45)
  assert(p[2]>sand+30&&p[0]<-1175,'from y '+y+' to '+p.slice(0,3).map(Math.round))
 }
})
test('and one more from the rock through the window',()=>{
 for(let y=2646;y<=2670;y+=4){const p=body(-1232,y,100);for(let t=0;t<240;t++)walk(p,Math.PI,1,t===30);assert(p[0]<-1335,'at y '+y+' it ends at '+p.slice(0,3).map(Math.round))}
})
