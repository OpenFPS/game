// Keep the original brush references, including the separate penetration
// tree. Refit changed leaves and their ancestors in the shared WASM layout.
import * as T from './three.module.min.js'
export const mobileSolid=name=>/dust_rusty_barrel|carparts_(tire|axel)/.test(name)
// Which props of a map move and stop players. A map may list them itself, each as
// [prop, where its solid is in the collision tree, mass, middle, whether it is a box]. A prop of
// several parts, like a chair, is listed once for each.
export const moverIds=map=>map.movers?[...new Set(map.movers.map(([id])=>id))]:map.props.flatMap(([name],id)=>mobileSolid(name)?[id]:[])
const rad=Math.PI/180
export function movingCover(map,tree){
 const stack=[],leaves=[],dirty=new Set(),listed=map.movers&&new Map(map.movers.map(m=>[m[1],m]))
 for(let k=tree[0];k<tree.length;k+=8){
  while(stack.length&&tree[stack.at(-1)+6]<=k)stack.pop()
  const ref=tree[k+7]
  if(!ref)stack.push(k)
  else if(listed?listed.has(ref):ref>0&&tree[ref]===24)leaves.push({k,ref,parents:stack.slice()})
 }
 // scenery.py appends cover brushes in placement order. Verify each
 // expected center before changing any part of the collision tree.
 const ids=moverIds(map)
 const count=map.movers?.length??ids.length,items=leaves.sort((a,b)=>a.ref-b.ref).slice(-count)
 if(items.length!==count)throw Error('Movable props without a solid')
 const rotation=new T.Matrix4(),euler=new T.Euler(),point=new T.Vector3()
 for(const [j,item] of items.entries()){
  const own=listed?.get(item.ref),id=own?own[0]:ids[j],[name,x,y,z,pitch,yaw,roll]=map.props[id]
  const {k,ref}=item
  const center=new T.Vector3(...[0,1,2].map(i=>(tree[k+i]+tree[k+i+3])/2))
  const inv=new T.Matrix4().makeRotationFromEuler(new T.Euler(roll*rad,pitch*rad,yaw*rad,'ZYX')).invert()
  const local=center.sub(point.set(x,y,z)).applyMatrix4(inv)
  if(local.distanceTo(point.set(...own?own[3]:[0,0,name.includes('barrel')?22.5:0]))>3)throw Error('Bad dynamic brush '+id)
  const planes=tree.slice(ref+2,ref+98)
  for(let i=0;i<96;i+=4){
   point.fromArray(planes,i)
   planes[i+3]-=point.x*x+point.y*y+point.z*z
   point.applyMatrix4(inv).toArray(planes,i)
  }
  // Listed ones say what they are made of, and bullets may go through.
  if(!own)tree[ref+1]=-1
  Object.assign(item,{id,box:own?.[4],planes,original:tree.slice(ref+2,ref+98),bounds:tree.slice(k,k+6),last:null})
 }
 function update(debris){
  for(const item of items){
   const {id,k,ref,parents,planes,last,box}=item
   const o=debris[id]?.length>=11?debris[id]:null
   if(!o&&!last||o&&last&&o[0]===last[0]&&o[1]===last[1]&&o[2]===last[2]&&o[8]===last[8]&&o[9]===last[9]&&o[10]===last[10])continue
   for(const parent of parents)dirty.add(parent)
   item.last=o?.slice()||null
   if(!o){tree.set(item.original,ref+2);tree.set(item.bounds,k);continue}
   rotation.makeRotationFromEuler(euler.set(o[10],o[8],o[9],'ZYX'))
   const base=ref+2
   for(let i=0;i<96;i+=4){
    point.fromArray(planes,i).applyMatrix4(rotation).toArray(tree,base+i)
    tree[base+i+3]=planes[i+3]+point.x*o[0]+point.y*o[1]+point.z*o[2]
   }
   // First six planes are the rigidly transformed original bounding box. A box has its own sides in
   // the next six, and the first follow the axes of the world.
   const side=box?24:0
   for(let axis=0;axis<3;axis++){
    let lo=o[axis],hi=lo
    for(let i=0;i<24;i+=8){
     const c=tree[base+side+i+4+axis],a=-planes[side+i+3]*c,b=planes[side+i+7]*c
     lo+=Math.min(a,b);hi+=Math.max(a,b)
    }
    tree[k+axis]=lo-.01;tree[k+3+axis]=hi+.01
    if(box)for(const [i,sign,far] of [[8*axis,-1,-lo],[8*axis+4,1,hi]]){
     tree[base+i]=tree[base+i+1]=tree[base+i+2]=0
     tree[base+i+axis]=sign;tree[base+i+3]=far
    }
   }
  }
  if(!dirty.size)return
  for(const k of [...dirty].sort((a,b)=>b-a)){
   const l=k+8,r=tree[l+6]
   for(let j=0;j<3;j++){
    tree[k+j]=Math.min(tree[l+j],tree[r+j])
    tree[k+j+3]=Math.max(tree[l+j+3],tree[r+j+3])
   }
  }
  dirty.clear()
 }
 function at(p){
  for(const {k,ref,id} of items){
   if(p[0]<tree[k]-.2||p[0]>tree[k+3]+.2||p[1]<tree[k+1]-.2||p[1]>tree[k+4]+.2||p[2]<tree[k+2]-.2||p[2]>tree[k+5]+.2)continue
   let gap=-Infinity
   for(let i=ref+2;i<ref+98;i+=4)gap=Math.max(gap,p[0]*tree[i]+p[1]*tree[i+1]+p[2]*tree[i+2]-tree[i+3])
   if(Math.abs(gap)<.2)return id
  }
 }
 // How far somebody this tall is inside one of them, in units: the way out past the nearest side.
 function depth(id,p,h){
  let most=-Infinity
  for(const {id:own,ref,k} of items){
   if(own!==id||p[0]+17<tree[k]||p[0]-17>tree[k+3]||p[1]+17<tree[k+1]||p[1]-17>tree[k+4]||p[2]+h+1<tree[k+2]||p[2]-1>tree[k+5])continue
   let least=Infinity
   for(let i=ref+2;i<ref+98;i+=4){
    const x=tree[i],y=tree[i+1],z=tree[i+2]
    if(x||y||z)least=Math.min(least,tree[i+3]-p[0]*x-p[1]*y-(z<0?p[2]+h:p[2])*z+16*(Math.abs(x)+Math.abs(y)))
   }
   most=Math.max(most,least)
  }
  return most
 }
 return {update,at,depth,refs:items.map(i=>i.ref)}
}
