// The sun and the shadows it casts, drawn live and sharp on every surface.
//
// The light in a map file has the sun already in it, one value every sixteen units, so its shadows are a blur and
// nothing new can cast one. When a map loads, the sun is taken out of that light once (`separate`). From then on it
// is put back in for each pixel, unless something stands in its way. Two pictures of depth, seen from the sun, tell:
// one of the whole map with everything that rests in it, drawn again only when a prop starts or stops moving, and one
// around the camera with whatever moves, drawn for every frame.
//
// A map says how it is lit: `sun` points toward the sun, `sunlight` is its strength in red, green and blue, and `shade`
// is the colour of the light where neither the sun nor much of the sky reaches. With `solid`, 0 to 1, the map's own
// light has no say in where the sun gets: whatever the walls and props hide is in full shade, and all else in the sun.
import * as T from './three.module.min.js'
export const sunUniforms={sunStill:{value:null},sunMoving:{value:null},stillAt:{value:new T.Matrix4()},movingAt:{value:new T.Matrix4()},sunCell:{value:new T.Vector4(1,1,1,1)},movingOn:{value:0},sunReady:{value:0},plainLight:{value:null}}
// Light is stored on a curve that leaves room for the brightest. These two go there and back.
export const curve=`
vec3 energyOf(vec3 v){vec3 t=clamp((v-.048)/.94,0.,.97);return 340.*t/(1.-t);}
vec3 storedAs(vec3 e){return .048+.94*e/(e+340.);}`
export const sunVisible=`
uniform highp sampler2DShadow sunStill,sunMoving;
uniform mat4 stillAt,movingAt;
uniform vec4 sunCell;
uniform float movingOn,sunReady;
float past(highp sampler2DShadow depth,vec3 at,float cell){
 // Neighbours are blended by the hardware. Nine of those, close together, give an even edge.
 float sum=0.;
 #ifdef ONCE
 return texture(depth,at);
 #elif defined(FEW)
 for(int i=0;i<4;i++)sum+=texture(depth,vec3(at.xy+(vec2(i&1,i>>1)*1.3-.65)*cell,at.z));
 return sum*.25;
 #else
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)sum+=texture(depth,vec3(at.xy+vec2(x,y)*1.2*cell,at.z))*float((2-abs(x))*(2-abs(y)));
 return sum/16.;
 #endif
}
// How much of the sun gets to a place on a surface that faces along n: 0 to 1.
float sunVisible(vec3 p,vec3 n,vec3 sun){
 if(sunReady<.5)return 1.;
 float slope=1.-max(0.,dot(n,sun));
 vec3 a=(stillAt*vec4(p+n*sunCell.x*(.6+1.8*slope)+sun*sunCell.x*.8,1.)).xyz;
 float seen=1.;
 if(all(greaterThan(a.xy,vec2(0.)))&&all(lessThan(a,vec3(1.))))seen=past(sunStill,a,sunCell.y);
 if(movingOn>.5&&seen>0.){
  vec3 b=(movingAt*vec4(p+n*sunCell.z*(.6+1.6*slope)+sun*.6,1.)).xyz,edge=abs(b*2.-1.);
  float far=max(edge.x,edge.y);
  if(far<1.&&edge.z<1.)seen=min(seen,mix(past(sunMoving,b,sunCell.w),1.,smoothstep(.85,1.,far)));
 }
 return seen;
}`
function depthMap(size){
 const target=new T.WebGLRenderTarget(size,size,{format:T.RedFormat,generateMipmaps:false})
 const depth=target.depthTexture=new T.DepthTexture(size,size,T.UnsignedShortType)
 depth.minFilter=depth.magFilter=T.LinearFilter;depth.compareFunction=T.LessEqualCompare
 return target
}
const solid=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
const half=new T.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1)
const CAST=1 // the layer of whatever casts a moving shadow
export function createSunlight(renderer,map,{handheld,low}){
 const toward=new T.Vector3(...map.sun).normalize(),still=new T.Scene(),gone=new T.Matrix4().makeScale(0,0,0)
 const eye=new T.OrthographicCamera(),near=new T.OrthographicCamera(),limit=renderer.capabilities.maxTextureSize
 const stillSize=Math.min(limit,handheld||low?2048:4096),movingSize=handheld?1024:2048,reach=handheld?520:760
 for(const c of [eye,near]){c.up.set(0,0,1);c.position.copy(toward);c.lookAt(0,0,0);c.updateMatrixWorld()}
 near.layers.set(CAST)
 const u=sunUniforms,resting=new Map(),moved=new Map()
 let stillMap=depthMap(stillSize),movingMap,stale=true,stirred=false,drawnAt=-Infinity,architecture,source
 // Until something moves, both look at the same picture: an empty one would be an error.
 u.sunStill.value=u.sunMoving.value=stillMap.depthTexture
 // Draws something, leaving the renderer as it was.
 function into(target,scene,camera){
  const was=renderer.getRenderTarget(),auto=renderer.autoClear
  renderer.setRenderTarget(target);renderer.autoClear=true;renderer.render(scene,camera);renderer.autoClear=auto;renderer.setRenderTarget(was)
 }
 function look(camera,uniform){camera.updateProjectionMatrix();camera.updateMatrixWorld();uniform.value.copy(half).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse)}
 // The whole map fits in the first picture, and whatever stands higher than its walls still casts into it.
 function frame(geometry){
  geometry.computeBoundingBox()
  const box=new T.Box3().copy(geometry.boundingBox).applyMatrix4(eye.matrixWorldInverse),wide=box.max.x-box.min.x,tall=box.max.y-box.min.y
  Object.assign(eye,{left:box.min.x-8,right:box.max.x+8,bottom:box.min.y-8,top:box.max.y+8,near:-box.max.z-1500,far:-box.min.z+16})
  look(eye,u.stillAt);u.sunCell.value.x=Math.max(wide,tall)/stillSize;u.sunCell.value.y=1/stillSize
 }
 function drawStill(){into(stillMap,still,eye);stale=stirred=false}
 return {
  // Everything that rests: `picture` is only needed where parts of it are cut out. Movable props come with their numbers.
  add(geometry,matrices,{picture,movable}={}){
   const mesh=new T.InstancedMesh(geometry,picture?new T.MeshBasicMaterial({map:picture,alphaTest:.3,side:T.DoubleSide,colorWrite:false}):solid,matrices.length)
   mesh.frustumCulled=false;matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));still.add(mesh)
   movable?.forEach((index,i)=>{if(!resting.has(index))resting.set(index,[]);resting.get(index).push({mesh,i,matrix:matrices[i]})})
   stale=true
  },
  // Takes the sun out of the map's own light. `geometry` has a place in that picture for every corner.
  separate(geometry,atlas){
   // Without pictures of this kind the light stays as the map has it.
   if(!renderer.extensions.has('EXT_color_buffer_float')&&!renderer.extensions.has('EXT_color_buffer_half_float'))return
   source=[geometry,atlas]
   architecture?.removeFromParent();architecture=new T.Mesh(geometry,solid);architecture.frustumCulled=false
   const props=still.children.slice()
   still.clear();still.add(architecture);frame(geometry);drawStill()
   u.plainLight.value=separate(renderer,geometry,atlas,map,into);u.sunReady.value=1
   still.add(...props);stale=true
  },
  // The browser may take the graphics memory away and give it back empty. Everything drawn into it is drawn again.
  restore(){
   if(!source)return
   movingMap=undefined;u.sunMoving.value=stillMap.depthTexture;u.movingOn.value=0
   this.separate(...source)
  },
  // A prop is somewhere else now, or without `at` back where it belongs. While it is away it casts with whatever moves.
  move(index,at){
   if(!resting.has(index))return
   const away=!!at,parts=moved.get(index)
   if(away&&parts){for(const p of parts)p.matrixWorld.copy(at);return}
   if(!away&&!parts)return
   if(away)moved.set(index,resting.get(index).map(({mesh})=>{
    const p=new T.Mesh(mesh.geometry,solid);p.matrixAutoUpdate=p.matrixWorldAutoUpdate=p.frustumCulled=false
    p.matrixWorld.copy(at);p.layers.set(CAST);return p
   }))
   else{for(const p of parts)p.removeFromParent();moved.delete(index)}
   for(const {mesh,i,matrix} of resting.get(index)){mesh.setMatrixAt(i,away?gone:matrix);mesh.instanceMatrix.needsUpdate=true}
   stirred=true
  },
  // `casters` are the roots of what moves. Hidden ones cast nothing. A slow device
  // is not made to draw the whole map again for every prop that is pushed: the shadow of that one stays behind.
  draw(scene,camera,casters,live,quick,now){
   if((stale||stirred&&quick)&&now-drawnAt>120){drawStill();drawnAt=now}
   u.movingOn.value=0
   if(!live||!casters.length&&!moved.size)return
   for(const parts of moved.values())for(const p of parts)if(p.parent!==scene)scene.add(p)
   if(!movingMap){
    movingMap=depthMap(movingSize);u.sunMoving.value=movingMap.depthTexture
    u.sunCell.value.z=2*reach/movingSize;u.sunCell.value.w=1/movingSize
   }
   for(const root of casters)root.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.layers.enable(CAST)})
   // Ahead of the camera, in steps of one cell so that edges do not crawl.
   const at=camera.getWorldDirection(new T.Vector3()).setZ(0).normalize().multiplyScalar(reach*.55).add(camera.position).applyMatrix4(near.matrixWorldInverse),cell=2*reach/movingSize
   const x=Math.round(at.x/cell)*cell,y=Math.round(at.y/cell)*cell
   Object.assign(near,{left:x-reach,right:x+reach,bottom:y-reach,top:y+reach,near:-at.z-1100,far:-at.z+1100})
   look(near,u.movingAt)
   const {overrideMaterial,background,fog}=scene
   scene.overrideMaterial=solid;scene.background=null;scene.fog=null
   into(movingMap,scene,near)
   Object.assign(scene,{overrideMaterial,background,fog})
   u.movingOn.value=1
  }
 }
}
// Which way each face looks: its corners go round clockwise as one sees it, as in the original map files.
export function facings(position){
 const n=position.count,ways=new Float32Array(n*3),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 for(let i=0;i<n;i+=3){
  a.fromBufferAttribute(position,i);b.fromBufferAttribute(position,i+1).sub(a);c.fromBufferAttribute(position,i+2).sub(a)
  b.cross(c).normalize().negate();for(let k=0;k<3;k++)b.toArray(ways,(i+k)*3)
 }
 return ways
}
// The map's light without the sun, for every place in the picture of it. Alpha says two things: up to one half, how
// sure it is that the sun ever gets there, and above that, how much of the sky's side is open.
function separate(renderer,geometry,atlas,map,into){
 const {width:size}=atlas.image,flat=new T.Camera(),scene=new T.Scene()
 const target=(type,filter=T.NearestFilter)=>new T.WebGLRenderTarget(size,size,{type,depthBuffer:false,generateMipmaps:false,minFilter:filter,magFilter:filter})
 const {position}=geometry.attributes,ways=facings(position)
 const chart=new T.BufferGeometry()
 chart.setAttribute('position',position);chart.setAttribute('bakedUV',geometry.attributes.bakedUV);chart.setAttribute('way',new T.BufferAttribute(ways,3))
 const spread=`attribute vec2 bakedUV;attribute vec3 way;varying vec3 pos,facing;
  void main(){pos=position;facing=way;gl_Position=vec4(bakedUV*2.-1.,0.,1.);}`
 const common={...sunUniforms,sun:{value:new T.Vector3(...map.sun).normalize()},sunlight:{value:new T.Vector3(...map.sunlight)},light:{value:atlas},shade:{value:new T.Vector3(...(map.shade??[0,0,0]))},solid:{value:map.solid??0}}
 const draw=(shader,uniforms,to,geo=chart,vertexShader=spread)=>{
  const mesh=new T.Mesh(geo,new T.ShaderMaterial({vertexShader,fragmentShader:shader,uniforms:{...common,...uniforms},side:T.DoubleSide,depthTest:false,depthWrite:false,blending:T.NoBlending}))
  mesh.frustumCulled=false;scene.add(mesh);into(to,scene,flat);scene.remove(mesh);mesh.material.dispose()
 }
 const clear=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha()
 renderer.setClearColor(0,0)
 // First, where each patch is, and how much of it the walls leave in the sun.
 const places=target(T.HalfFloatType),rough=target(T.UnsignedByteType),done=target(T.UnsignedByteType,T.LinearFilter)
 const ready=sunUniforms.sunReady.value;sunUniforms.sunReady.value=1
 draw(`#define ONCE // many places in every patch, so one look from each will do
  varying vec3 pos,facing;uniform vec3 sun;
  ${sunVisible}
  void main(){
   vec3 n=normalize(facing),du=dFdx(pos),dv=dFdy(pos);float seen=0.;
   for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++)seen+=sunVisible(pos+du*float(x)*.42+dv*float(y)*.42,n,sun);
   gl_FragColor=vec4(pos,seen/25.+1.);
  }`,{},places)
 // Then the light less the sun. On the edge of a shadow the patch itself cannot tell, so its neighbours do.
 draw(`varying vec3 pos,facing;uniform vec3 sun,sunlight,shade;uniform float solid;uniform sampler2D light,places;
  ${curve}
  float bright(vec3 e){return dot(e,vec3(.3,.55,.15));}
  void main(){
   ivec2 at=ivec2(gl_FragCoord.xy);vec3 n=normalize(facing),du=dFdx(pos),dv=dFdy(pos);
   float seen=texelFetch(places,at,0).w-1.;
   vec3 whole=energyOf(texelFetch(light,at,0).rgb),direct=sunlight*max(0.,dot(n,sun));
   float sure=smoothstep(.45,.85,bright(whole)/max(1.,bright(direct)));
   vec3 rest=whole-direct*seen*sure;
   if(seen>.04&&seen<.96){
    vec3 sum=vec3(0.);float weight=0.,trust=0.;
    for(int y=-4;y<=4;y++)for(int x=-4;x<=4;x++){
     ivec2 to=at+ivec2(x,y);
     vec4 q=texelFetch(places,clamp(to,ivec2(0),textureSize(places,0)-1),0);
     // Another wall's light may lie right next to this one's.
     if(q.w<.5||distance(q.xyz,pos+du*float(x)+dv*float(y))>14.)continue;
     float s=q.w-1.;if(s>.04&&s<.96)continue;
     vec3 e=energyOf(texelFetch(light,to,0).rgb);
     float ok=s<.5?1.:smoothstep(.45,.85,bright(e)/max(1.,bright(direct))),w=exp(-float(x*x+y*y)*.16)*ok;
     sum+=w*(s<.5?e:max(e-direct,e*.12));weight+=w;trust+=s<.5?0.:w;
    }
    // With no sunny place around it, this is only the dark corner of a room.
    if(weight>.001){rest=sum/weight;if(trust>.0001)sure=1.;}
   }
   // Where the sun was, at least the light of a shaded place is left. Less would turn violet, as the sun is yellow.
   rest=max(rest,max(whole*.12,min(whole,energyOf(shade)*.85)*step(.04,seen*sure)));
   // A soft shadow of something that casts a sharp one now goes: the sky lights that place like the ground around it.
   // Rooms are far darker than any shadow outside, and no sun may creep in at their corners.
   float outside=solid*smoothstep(.08,.16,bright(whole)/bright(sunlight));
   rest=mix(rest,max(rest,direct*.35),outside*seen*(1.-sure));sure=max(sure,outside);
   gl_FragColor=vec4(storedAs(rest),1./255.+(sure*.5+.5*sure*seen)*254./255.);
  }`,{places:{value:places.texture}},rough)
 // Last, a border round every piece: the light already there, less what its neighbours lost, so that pieces of one
 // wall still meet without a seam.
 draw(`uniform sampler2D light,rough;
  ${curve}
  void main(){
   ivec2 at=ivec2(gl_FragCoord.xy);vec4 v=texelFetch(rough,at,0);
   if(v.a==0.){
    vec3 lost=vec3(0.),whole=energyOf(texelFetch(light,at,0).rgb);float open=0.,n=0.;
    for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
     ivec2 to=clamp(at+ivec2(x,y),ivec2(0),textureSize(rough,0)-1);vec4 q=texelFetch(rough,to,0);
     if(q.a>0.){float w=1./float(max(1,x*x+y*y));w*=w;lost+=(energyOf(texelFetch(light,to,0).rgb)-energyOf(q.rgb))*w;open+=q.a*w;n+=w;}
    }
    v=n>0.?vec4(storedAs(max(whole-lost/n,whole*.12)),open/n):vec4(texelFetch(light,at,0).rgb,0.);
   }
   gl_FragColor=v;
  }`,{rough:{value:rough.texture}},done,new T.PlaneGeometry(2,2),'void main(){gl_Position=vec4(position.xy,0.,1.);}')
 sunUniforms.sunReady.value=ready;renderer.setClearColor(clear,alpha)
 places.dispose();rough.dispose()
 return done.texture
}
