// Index walkable triangles in XY. Z selects the correct floor under bridges.
export function surfaceIndex(map,data){
 const cells=new Map(),cell=x=>Math.floor(x/128)
 function add(x0,y0,x1,y1,test){
  for(let x=cell(x0);x<=cell(x1);x++)for(let y=cell(y0);y<=cell(y1);y++){
   const key=x*1024+y
   if(!cells.has(key))cells.set(key,[])
   cells.get(key).push(test)
  }
 }
 let offset=0
 for(const [name,count] of map.ranges){
  const end=offset+count*8
  const kind=/tile|carpet/.test(name)?'tile':/groundsand|snow/.test(name)?'sand':/^metal/.test(name)?'metal':/crate|door|crt|^wood/.test(name)?'wood':/rust/.test(name)?'metal':'concrete'
  for(;offset<end;offset+=24){
   const i=offset,x=data[i],y=data[i+1],z=data[i+2]
   const a=data[i+8]-x,b=data[i+9]-y,c=data[i+16]-x,d=data[i+17]-y
   const det=a*d-b*c
   if(Math.abs(det)<.01)continue
   const h=data[i+10]-z,k=data[i+18]-z
   add(x+Math.min(0,a,c),y+Math.min(0,b,d),x+Math.max(0,a,c),y+Math.max(0,b,d),(X,Y,Z)=>{
    const u=((X-x)*d-(Y-y)*c)/det,v=((Y-y)*a-(X-x)*b)/det
    if(u>=-.001&&v>=-.001&&u+v<=1.001&&Math.abs(Z-z-u*h-v*k)<4)return kind
   })
  }
 }
 for(const [name,x,y,z,,yaw] of map.props){
  const crate=name.match(/du_crate_(\d+)x/)
  if(!crate)continue
  const r=+crate[1]/2,cos=Math.cos(yaw*Math.PI/180),sin=Math.sin(yaw*Math.PI/180)
  add(x-2*r,y-2*r,x+2*r,y+2*r,(X,Y,Z)=>{
   if(Math.abs(Z-z-r)<4&&Math.abs((X-x)*cos+(Y-y)*sin)<=r&&Math.abs((Y-y)*cos-(X-x)*sin)<=r)return 'wood'
  })
 }
 return ([x,y,z])=>{
  const list=cells.get(cell(x)*1024+cell(y))
  if(list)for(const test of list){const material=test(x,y,z);if(material)return material}
  return 'concrete'
 }
}
// Use a center ray and two offset paths so sounds change gradually at edges.
export function transmission(sim,ear,p){
 if(!sim.trace||!ear)return 1
 const x=p[0]-ear.x,y=p[1]-ear.y,z=p[2]-ear.z
 const distance=Math.hypot(x,y,z)
 if(distance<30)return 1
 const clear=(a,b)=>sim.trace(ear.x+a,ear.y+b,ear.z,x-a,y-b,z,0)>=1-2/distance
 if(clear(0,0))return 1
 const scale=12/Math.max(12,Math.hypot(x,y))
 return clear(y*scale,-x*scale)||clear(-y*scale,x*scale)?.64:.33
}

// A listener probe measures enclosure rather than switching at a fixed Z.
export function enclosure(sim,p){
 if(!sim.trace)return 0
 const ray=(x,y,z)=>1-sim.trace(p.x,p.y,p.z,x,y,z,0)
 const ceiling=ray(0,0,480)
 let walls=0,roof=0
 for(let j=0;j<8;j++){
  const x=Math.cos(j*Math.PI/4),y=Math.sin(j*Math.PI/4)
  walls+=ray(x*560,y*560,0)
  roof+=ray(x*175,y*175,360)
 }
 return Math.min(1,ceiling*.5+roof*.05+walls*.0375)
}

// Two shared stereo returns keep dry HRTF cues intact. Discrete early
// reflections precede a diffuse, decorrelated tail with damped highs.
export function roomEffects(ctx,bus,master){
 const make=(time,taps)=>{
  const ir=ctx.createBuffer(2,Math.ceil(time*ctx.sampleRate),ctx.sampleRate)
  for(let channel=0;channel<2;channel++){
   const samples=ir.getChannelData(channel)
   let seed=311+channel,noise=0
   for(let i=Math.ceil(.035*ctx.sampleRate);i<samples.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    noise=.71*noise+.29*(seed/2147483648-1)
    samples[i]=noise*.085*Math.exp(-6.91*i/samples.length)
   }
   taps.forEach((t,j)=>{samples[Math.round((t+channel*(j%2?.0017:-.002))*ctx.sampleRate)]+=.42/(1+j*.42)})
  }
  const convolver=ctx.createConvolver(),level=ctx.createGain()
  convolver.normalize=false;convolver.buffer=ir
  convolver.connect(level);level.connect(master);level.gain.value=0
  for(const [channel,amount] of [['weapons',1],['effects',.76],['footsteps',.42]]){
   const send=ctx.createGain();send.gain.value=amount
   bus[channel].connect(send);send.connect(convolver)
  }
  return level.gain
 }
 const open=make(.38,[.055,.091,.138]),closed=make(1.12,[.013,.023,.031,.043,.058])
 return x=>{
  open.setTargetAtTime(.06*(1-x),ctx.currentTime,.14)
  closed.setTargetAtTime(.16*x*x,ctx.currentTime,.14)
 }
}
