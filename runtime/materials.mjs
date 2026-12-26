// How easily bullets pass through: CS:GO's penetration modifier of each surface, from
// test/reference/surfaces. Collision data stores a material as -2, -3 and so on.
export const materials={concrete:.5,wood:.9,metal:.4,metalpanel:.5,grate:.95,glass:.99,plastic:.75,cardboard:.95,
 tile:.7,brick:.47,rock:.5,plaster:.7,sheetrock:.85,dirt:.6,sand:.3,rubber:.85,carpet:.75,solid:.01}
const names=Object.keys(materials)
export const materialCode=name=>{
 if(!Object.hasOwn(materials,name))throw Error('Unknown material '+name+'. Use one of: '+names.join(', '))
 return -2-names.indexOf(name)
}
export const materialOf=code=>names[-2-code]??'concrete'
// Counter-Strike: Source instead takes a set share of the damage, however thick the wall. Each
// unit of it uses up some of the bullet's power, and when that runs out the bullet stops.
// [share of damage left, units passed per point of power]: test/reference/penetration.
const classic={concrete:[.25,.4],brick:[.25,.4],rock:[.25,.4],wood:[.6,2],metal:[.3,1],metalpanel:[.3,1],grate:[.99,1],
 glass:[.5,1],plastic:[.5,1],tile:[.3,.65],cardboard:[.3,.5],plaster:[.3,.5],sheetrock:[.3,.5],dirt:[.3,.5],sand:[.3,.5],rubber:[.3,.5],carpet:[.3,.5]}
// Moves the bullet `b` {scale, power, walls} through one obstacle that begins `flown` units away.
export function weakenClassic(b,flown,{reach},depth,front,back=front){
 if(!b.scale)return
 const [left,per]=classic[front]??[0,0]
 // Leaving through something other than what it came in by, wood and metal only pass half as much.
 const ease=front!==back&&(front==='wood'||front==='metal'||front==='metalpanel')?per/2:per
 const walls=flown>reach?Math.min(0,b.walls):b.walls
 if(!left||walls<0||!walls&&front!=='grate'||depth>b.power*ease||depth>144){b.scale=0;return}
 b.scale*=left;b.power-=depth/ease;b.walls=walls-1
}
// A bullet through one obstacle, measured in CS:GO 1.35.8.0 (test/reference/penetration).
// `front` and `back` are the materials it enters and leaves by.
export function weaken(damage,power,depth,front,back=front){
 if(!(power>0)||depth>90)return 0
 const open=front==='grate'||front==='glass'
 const ease=open||front===back&&(front==='wood'||front==='cardboard')?3:front===back&&front==='plastic'?2:(materials[front]+materials[back])/2
 const left=damage*(open?.95:.84)-11.25/(power*ease)-depth*depth/(24*ease)
 return left<1?0:left
}
