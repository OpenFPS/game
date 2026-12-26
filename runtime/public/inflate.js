// Unpacks gzip data for browsers without DecompressionStream (Safari before 16.4).
// Written from the format's description in RFC 1951 and RFC 1952.
const lengths=[],distances=[]
for(let i=0,base=3;i<28;i++){const extra=i<8?0:(i>>2)-1;lengths.push([base,extra]);base+=1<<extra}
lengths.push([258,0])
for(let i=0,base=1;i<30;i++){const extra=i<4?0:(i>>1)-1;distances.push([base,extra]);base+=1<<extra}
const order=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]
// A lookup by the next 15 bits: symbol*16 + code length. Codes arrive with their first bit lowest.
function lookup(sizes){
 const table=new Uint16Array(32768)
 let code=0
 for(let size=1;size<16;size++,code<<=1)for(let symbol=0;symbol<sizes.length;symbol++){
  if(sizes[symbol]!==size)continue
  let first=0
  for(let b=0;b<size;b++)if(code>>b&1)first|=1<<size-1-b
  for(let k=first;k<32768;k+=1<<size)table[k]=symbol*16+size
  code++
 }
 return table
}
export function gunzip(data){
 const flags=data[3],size=new DataView(data.buffer,data.byteOffset+data.length-4,4).getUint32(0,true)
 let at=10
 if(flags&4)at+=2+data[at]+256*data[at+1]
 for(const flag of [8,16])if(flags&flag)while(data[at++]);
 if(flags&2)at+=2
 // Nothing packs tighter than 1032 to 1.
 if(size>data.length*1032)throw Error('Damaged download')
 const out=new Uint8Array(size)
 let n=0,held=0,count=0
 function bits(k){
  while(count<k){held|=data[at++]<<count;count+=8}
  const value=held&(1<<k)-1
  held>>>=k;count-=k
  return value
 }
 function symbol(table){
  while(count<15){held|=(data[at++]||0)<<count;count+=8}
  const entry=table[held&32767],k=entry&15
  if(!k)throw Error('Damaged download')
  held>>>=k;count-=k
  return entry>>4
 }
 for(let last=0;!last;){
  if(at>data.length)throw Error('Damaged download')
  last=bits(1)
  const kind=bits(2)
  if(!kind){
   at-=count>>3;held=count=0
   const length=data[at]+256*data[at+1]
   out.set(data.subarray(at+4,at+4+length),n);n+=length;at+=4+length
   continue
  }
  let sizes,split
  if(kind===1){
   sizes=Array.from({length:318},(_,i)=>i<144?8:i<256?9:i<280?7:i<288?8:5);split=288
  }else{
   split=bits(5)+257
   const total=split+bits(5)+1,used=bits(4)+4,small=Array(19).fill(0)
   for(let i=0;i<used;i++)small[order[i]]=bits(3)
   const table=lookup(small)
   sizes=[]
   while(sizes.length<total){
    if(at>data.length+4)throw Error('Damaged download')
    const s=symbol(table)
    if(s<16)sizes.push(s)
    else{
     const value=s===16?sizes.at(-1):0,times=s===16?3+bits(2):s===17?3+bits(3):11+bits(7)
     for(let i=0;i<times;i++)sizes.push(value)
    }
   }
  }
  const letters=lookup(sizes.slice(0,split)),far=lookup(sizes.slice(split))
  for(let s;(s=symbol(letters))!==256;){
   if(s<256){if(n===size)throw Error('Damaged download');out[n++]=s;continue}
   if(!lengths[s-257])throw Error('Damaged download')
   const [base,extra]=lengths[s-257],length=base+bits(extra),[start,more]=distances[symbol(far)]??[Infinity,0],back=start+bits(more)
   if(back>n||n+length>size)throw Error('Damaged download')
   for(let i=0;i<length;i++,n++)out[n]=out[n-back]
  }
 }
 if(n!==size)throw Error('Incomplete download')
 return out
}
