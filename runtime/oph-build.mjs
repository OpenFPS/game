// Open Physics Hull (OPH) builder: derives simple convex physics hulls from the
// map's own open mesh data instead of shipping Valve VPHY shape files.
//
// OPH format (little-endian, original to this project):
//   magic 4 bytes "OPH1"
//   u32 vertexCount
//   then vertexCount * (f32 x, f32 y, f32 z) local-space vertices (Source units)
//
// Build with: node runtime/oph-build.mjs
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {maps,combine} from './public/maps.js'

const read=path=>readFileSync(new URL(path,import.meta.url))
const shared=JSON.parse(read('public/map.json'))
// Every prop of Dust2, and from the other maps only what can be knocked over.
const props=new Map() // prop name -> [mesh file, map, centred]
for(const {data} of Object.values(maps)){
 const own=data!=='map.json',map=own?combine([shared,JSON.parse(read('public/'+data))]):shared
 const names=new Set(own?[]:map.props.map(p=>p[0]))
 for(const [id] of [...map.loose,...map.movers||[]])names.add(map.props[id][0])
 for(const name of names)if(map.scenery[name]&&!props.has(name))props.set(name,[map.scenery[name][0][1],map,!own])
}

// Read 8-float-stride vertices for a mesh file (position at offsets 0..2).
function meshVertices(file,map){
 const span=map.propOffsets?.[file]
 if(!span)throw Error('Missing prop mesh '+file)
 const bundle=read('public/'+map.propBundle)
 const bytes=bundle.subarray(span[0],span[0]+span[1])
 const f=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4)
 const out=new Float32Array((f.length/8)*3)
 for(let i=0,j=0;i<f.length;i+=8,j+=3){out[j]=f[i];out[j+1]=f[i+1];out[j+2]=f[i+2]}
 return out
}

// A compact convex hull: keep the vertices of the mesh that lie on the outer
// shell by sampling the convex combinations of the bounding box corners. For a
// shape like a cylinder or crate this keeps a stable, low-count hull; we cap
// the count and dedupe by quantised position.
function convexHull(verts){
 // Quantise to 1/16 unit and drop interior points by testing against the
 // extreme directions of the bounding box + axes. This is a lightweight hull,
 // not an exact convex hull; it is stable and deterministic.
 const seen=new Set(),pts=[]
 for(let i=0;i<verts.length;i+=3){
  const key=Math.round(verts[i]*16)+','+Math.round(verts[i+1]*16)+','+Math.round(verts[i+2]*16)
  if(seen.has(key))continue
  seen.add(key)
  pts.push([verts[i],verts[i+1],verts[i+2]])
 }
 // Extremes along a fixed set of directions pick the shell vertices.
 const dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1],
  [1,1,1],[1,1,-1],[1,-1,1],[-1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1],[-1,-1,-1]]
 const chosen=new Set()
 for(const d of dirs){
  let best=-Infinity,bi=0
  for(let i=0;i<pts.length;i++){
   const s=pts[i][0]*d[0]+pts[i][1]*d[1]+pts[i][2]*d[2]
   if(s>best){best=s;bi=i}
  }
  chosen.add(bi)
 }
 return [...chosen].map(i=>pts[i])
}

// OPH hulls are stored around the body origin: shift the shell so its
// bounding-box centre sits at (0,0,0), matching where the solver places an
// impulse body from the map prop position. Hulls of other maps keep the origin
// of their mesh, and the solver finds the centre itself.
function centred(hull){
 let lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v)
 for(const p of hull)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])}
 const c=lo.map((v,k)=>(v+hi[k])/2)
 return hull.map(p=>[p[0]-c[0],p[1]-c[1],p[2]-c[2]])
}
const out=new Map()
for(const [name,[file,map,middle]] of props){
 const hull=convexHull(meshVertices(file,map))
 out.set(name,middle?centred(hull):hull)
}
// Write one OPH file per unique mesh file, keyed by the same hash naming as
// the existing asset convention so the renderer/loader can resolve it.
const index={}
const dir=process.argv[2]??'runtime/private/oph'
mkdirSync(dir,{recursive:true})
const written=new Map()
for(const [name,hull] of out){
 const [file]=props.get(name)
 let entry=written.get(file)
 if(!entry){
  const buf=Buffer.alloc(8+hull.length*12)
  buf.write('OPH1',0,'ascii')
  buf.writeUInt32LE(hull.length,4)
  hull.forEach((p,i)=>{buf.writeFloatLE(p[0],8+i*12);buf.writeFloatLE(p[1],12+i*12);buf.writeFloatLE(p[2],16+i*12)})
  const hash=createHash('sha1').update(buf).digest('hex').slice(0,20)
  const outFile=hash+'.oph'
  writeFileSync(dir+'/'+outFile,buf)
  entry={file:outFile}
  written.set(file,entry)
 }
 index[name]=entry.file
}
writeFileSync(dir+'/index.json',JSON.stringify(index,null,1))
console.log('wrote',written.size,'OPH files for',out.size,'prop names to',dir)
