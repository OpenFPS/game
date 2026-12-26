// The published site packs large files with gzip under their own names, as static hosts send
// them uncompressed. The local server sends them as they are. pages/solo/build.mjs makes sure
// that no plain file starts like a packed one.
export const packed=bytes=>bytes[0]===31&&bytes[1]===139&&bytes[2]===8
export async function unpack(buffer){
 if(!packed(new Uint8Array(buffer,0,Math.min(3,buffer.byteLength))))return buffer
 if(typeof DecompressionStream==='undefined')return (await import('./inflate.js')).gunzip(new Uint8Array(buffer)).buffer
 return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
