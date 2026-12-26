// Snapshots shrink to about a quarter. That also means fewer packets, any of which could be lost.
import {packed,unpack} from './unpack.js'
export const largest=262144
export const canPack=typeof CompressionStream!=='undefined'
export const pack=text=>new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
export async function open(data){
 const bytes=new Uint8Array(data)
 // The last four bytes give the full size.
 if(bytes.length<18||!packed(bytes)||new DataView(data).getUint32(bytes.length-4,true)>largest)throw Error('Damaged snapshot')
 return new TextDecoder().decode(await unpack(data))
}
// For the relay, which carries text.
export function toText(data){
 const bytes=new Uint8Array(data)
 let text=''
 for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return 'z:'+btoa(text)
}
export const fromText=text=>Uint8Array.from(atob(text.slice(2)),c=>c.charCodeAt(0)).buffer
