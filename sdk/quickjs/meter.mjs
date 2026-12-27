// Gives a WebAssembly file a fuel gauge. Every function call and every turn of a loop spends one unit,
// and at zero the code stops on the spot, whatever it was doing. The count does not depend on the
// computer, so a mod that runs out does so everywhere at the same place.
// The gauge is the exported global `fuel`, a 32-bit number the host fills.
const uleb=n=>{const out=[];do{let b=n&127;n>>>=7;if(n)b|=128;out.push(b)}while(n);return out}
const sleb=n=>{const out=[];for(;;){const b=n&127;n>>=7;if(n===0&&!(b&64)||n===-1&&b&64){out.push(b);return out}out.push(b|128)}}
const text=s=>[...uleb(s.length),...Buffer.from(s)]
export function meter(wasm,name='fuel'){
 const b=new Uint8Array(wasm)
 let at=8
 if(b[0]!==0||b[1]!==0x61||b[2]!==0x73||b[3]!==0x6d||b[4]!==1)throw Error('Not a WebAssembly 1 file')
 const read=()=>{let n=0,shift=0,v;do{v=b[at++];n+=(v&127)*2**shift;shift+=7}while(v&128);return n}
 const skip=()=>{while(b[at++]&128);},jump=()=>{const n=read();at+=n}
 const sections=[]
 while(at<b.length){const id=b[at++],size=read();sections.push({id,from:at,to:at+size});at+=size}
 // Imported globals come first in the numbering.
 let imported=0,own=0
 const limits=()=>{const flag=b[at++];skip();if(flag&1)skip()}
 for(const s of sections){
  at=s.from
  if(s.id===2)for(let n=read();n--;){
   jump();jump()
   const kind=b[at++]
   if(kind===0)skip();else if(kind===1){at++;limits()}else if(kind===2)limits();else if(kind===3){at+=2;imported++}else throw Error('Unknown import '+kind)
  }
  if(s.id===6)own=read()
 }
 const gauge=uleb(imported+own),stats={functions:0,loops:0,bulk:0}
 // if fuel <= 0: stop. fuel = fuel - 1
 const spend=[0x23,...gauge,0x41,0,0x4c,0x04,0x40,0x00,0x0b,0x23,...gauge,0x41,1,0x6b,0x24,...gauge]
 function body(end){
  // Parts of the original, with the toll in between.
  const parts=[]
  let from=at
  for(let groups=read();groups--;){skip();at++}
  const toll=()=>{parts.push(b.subarray(from,at),spend);from=at}
  toll();stats.functions++
  while(at<end){
   const op=b[at++]
   if(op===0x02||op===0x04)skip()
   else if(op===0x03){skip();toll();stats.loops++}
   else if(op===0x0c||op===0x0d||op===0x10||op>=0x20&&op<=0x26||op===0xd2)skip()
   else if(op===0x0e){for(let n=read()+1;n--;)skip()}
   else if(op===0x11){skip();skip()}
   else if(op===0x1c)jump()
   else if(op>=0x28&&op<=0x3e){skip();skip()}
   else if(op===0x3f||op===0x40||op===0xd0)at++
   else if(op===0x41||op===0x42)skip()
   else if(op===0x43)at+=4
   else if(op===0x44)at+=8
   else if(op===0xfc){
    const more=read()
    if(more===10){at+=2;stats.bulk++}else if(more===11){at++;stats.bulk++}else if(more>7)throw Error('Unknown instruction fc '+more)
   }else if(!(op<=0x01||op===0x05||op===0x0b||op===0x0f||op===0x1a||op===0x1b||op>=0x45&&op<=0xc4||op===0xd1))throw Error('Unknown instruction '+op.toString(16))
  }
  if(at!==end)throw Error('Misread a function')
  parts.push(b.subarray(from,end))
  return Buffer.concat(parts.map(p=>Buffer.from(p)))
 }
 const out=[Buffer.from(b.subarray(0,8))],section=(id,...parts)=>{const all=Buffer.concat(parts.map(p=>Buffer.from(p)));out.push(Buffer.from([id,...uleb(all.length)]),all)}
 let global=!own,exported=false
 for(const {id,from,to} of sections){
  at=from
  // Nobody needs the names, and their offsets no longer hold.
  if(id===0)continue
  // The gauge needs a section of its own when there is none yet. Sections come in order.
  if(global&&id>6&&id<11){section(6,[1,0x7f,1,0x41,...sleb(0x7fffffff),0x0b]);global=false}
  if(id===6){const n=read();section(6,uleb(n+1),b.subarray(at,to),[0x7f,1,0x41,...sleb(0x7fffffff),0x0b])}
  else if(id===7){const n=read();section(7,uleb(n+1),b.subarray(at,to),text(name),[3,...gauge]);exported=true}
  else if(id===10){
   const n=read(),all=[Buffer.from(uleb(n))]
   for(let k=0;k<n;k++){const size=read(),done=body(at+size);all.push(Buffer.from(uleb(done.length)),done)}
   section(10,...all)
  }else section(id,b.subarray(from,to))
 }
 if(!exported)throw Error('Nothing exported')
 return {wasm:Buffer.concat(out),stats}
}
