import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,choose,grant,restore,packLoadout,unpackLoadout} from '../runtime/profile-data.mjs'
import {weapons,finishes,skinCode} from '../runtime/public/collection.js'
import {validCommand} from '../runtime/input.mjs'
import {touchTarget} from '../runtime/public/target.js'

test('loadouts round-trip within the peer limit, including old unlocks and fully customized parts',()=>{
 const data=blank()
 for(const code of weapons){
  data.kills[code]=1000
  data.legacyKills[code]={original:1000,previous:1000}
  choose(data,{code,skin:10})
 }
 choose(data,{team:1,model:3})
 choose(data,{code:'ak47',skin:10+(10<<25)})
 choose(data,{glove:10})
 const cmd={name:'M'.repeat(16),size:5,mode:'auto',team:1,model:3,loadout:packLoadout(data)}
 assert(validCommand(cmd))
 assert(JSON.stringify(cmd).length<=1024)
 assert.deepEqual(unpackLoadout(cmd.loadout),data)
 const old=restore({ladder:44,kills:{usp:1},legacyKills:{usp:{original:1}},skins:{usp:1,ak47:10}})
 assert.equal(unpackLoadout(packLoadout(old)).skins.usp,1)
 assert.equal(old.skins.ak47,undefined)
 assert.deepEqual(unpackLoadout('[null]'),blank())
 assert.deepEqual(restore({ladder:44,kills:{usp:-1},models:['2',99],glove:42}),blank())
 assert.equal(grant(old,'unknown'),undefined)
})
test('touch aim requires a clear ray into an animated enemy box',()=>{
 const me={id:0,team:0,hp:100},enemy={id:1,team:1,hp:100},friend={id:2,team:0,hp:100}
 const state={players:[me,enemy,friend],effects:[]}
 const actor=x=>({body:{visible:true},bones:[{matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,x,0,0,1]}}]})
 const avatars=[null,actor(300),actor(350)]
 const boxes=[[0,'chest',-4,-5,-6,4,5,6]]
 const test=(trace=1,dir=[1,0,0])=>touchTarget([0,0,0],dir,me,state,avatars,[boxes,boxes],{trace:()=>trace},4096)
 assert(test())
 assert(!test(.5))
 assert(!test(1,[0,1,0]))
 state.effects.push({kind:'smoke',p:[110,0,0]})
 assert(!test())
 state.effects=[]
 avatars[2]=actor(50)
 assert(!test())
 friend.hp=0
 assert(test())
 enemy.hp=0
 assert(!test())
})
test('the skin code opens every finish, for the right word only, and lasts',()=>{
 const data=blank();data.kills.ak47=1500
 for(const unlock of ['',skinCode+'x',true,{},['a']]){assert(!choose(data,{unlock}));assert.equal(data.kills.awp,undefined)}
 assert(choose(data,{unlock:skinCode}));assert.equal(data.kills.ak47,1500)
 for(const saved of [data,restore(JSON.parse(JSON.stringify(data))),unpackLoadout(packLoadout(data))]){
  for(const code of weapons)for(const skin of finishes.keys())assert(choose(saved,{code,skin}),code+' '+skin)
  for(const glove of finishes.keys())assert(choose(saved,{glove}))
 }
})
