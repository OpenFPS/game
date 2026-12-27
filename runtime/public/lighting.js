import * as T from './three.module.min.js'

// BSP UVs are already expressed in original texture repeats, including the
// replacement pack's 4x resolution increase. Irradiance is linear, albedo sRGB.
export const pulse=new T.Vector4(0,0,0,0)
export const feet=Array.from({length:10},()=>new T.Vector3(0,0,-5000))
export const contact=feet.map(v=>v.clone())
export const heads=feet.map(()=>new T.Vector4(0,0,-5000,0))
export const muzzles=feet.map(v=>v.clone())
export const castStart=Array.from({length:10},()=>new T.Vector4(0,0,-5000,0))
export const castEnd=castStart.map(v=>v.clone())
const vertexShader=`
attribute vec2 bakedUV;
attribute float paint;
varying vec2 base, luxel;
varying vec3 pos;
varying float sand;
void main(){
 base=uv;luxel=bakedUV;pos=position;sand=paint;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const bakedLight=`
vec3 wallLight(vec3 light){
 vec3 irradiance=light*vec3(1.73,1.67,1.58)+vec3(.023,.04,.068);
 float indoors=1.-smoothstep(.035,.235,light.r);
 irradiance+=indoors*vec3(.060,.063,.067);
 irradiance*=mix(vec3(1.),vec3(1.035,1.005,.965),smoothstep(.28,.72,light.r));
 return irradiance;
}`
const shadowUniforms={castStart:{value:castStart},castEnd:{value:castEnd},feet:{value:feet},contact:{value:contact},heads:{value:heads},muzzles:{value:muzzles}}
const shadows=`
uniform vec3 feet[10],contact[10],muzzles[10];
uniform vec4 heads[10],castStart[10],castEnd[10];
float segment(vec2 a,vec2 b){
 vec2 ab=b-a;
 return length(a+ab*clamp(-dot(a,ab)/max(.001,dot(ab,ab)),0.,1.));
}
float shadowFactor(vec3 pos,vec3 sun,float direct,float floorMask){
 // A short contact shadow between the actual soles. Fallen actors
 // use the pelvis and chest instead. Limit darkening when actors overlap.
 if(floorMask>0.){
  float shadow=0.;
  for(int i=0;i<10;i++){
   vec3 r=pos-feet[i];
   if(dot(r.xy,r.xy)>6400.||abs(r.z)>60.)continue;
   vec3 span=contact[i]-feet[i];
   float t=clamp(dot(r.xy,span.xy)/max(.01,dot(span.xy,span.xy)),0.,1.);
   vec3 local=r-t*span;
   float ground=1.-smoothstep(4.,24.,abs(local.z));
   float soft=1.-smoothstep(0.,21.,length(local.xy-vec2(2.)*direct));
   float core=1.-smoothstep(1.,9.,length(local.xy));
   shadow=max(shadow,ground*(.35*soft+.20*core));
   if(heads[i].w>.5&&direct>.001&&r.z<8.){
    vec2 base=-r.xy+r.z*sun.xy/sun.z;
    vec2 toe=base+span.xy-span.z*sun.xy/sun.z;
    vec3 h=heads[i].xyz-pos,m=muzzles[i]-pos;
    vec2 head=h.xy-h.z*sun.xy/sun.z,hand=m.xy-m.z*sun.xy/sun.z;
    vec2 hip=mix((base+toe)*.5,head,.46),chest=mix(hip,head,.62);
    float body=min(segment(hip,chest)-10.,length(head)-6.);
    float legs=min(segment(hip,base),segment(hip,toe))-4.5;
    float arms=segment(chest,hand)-4.;
    float silhouette=1.-smoothstep(-2.,3.,min(body,min(legs,arms)));
    shadow=max(shadow,silhouette*.58*direct*(1.-smoothstep(15.,60.,-r.z)));
   }
  }
  // Project the moving barrel axes onto the receiver along the sun.
  for(int i=0;i<10;i++){
   if(castStart[i].w<=0.)break;
   vec3 start=castStart[i].xyz-pos,end=castEnd[i].xyz-pos;
   if(dot(start.xy,start.xy)>14400.||max(start.z,end.z)<-2.)continue;
   vec2 a=start.xy-start.z*sun.xy/sun.z;
   vec2 span=end.xy-end.z*sun.xy/sun.z-a;
   float t=clamp(-dot(a,span)/max(.001,dot(span,span)),0.,1.);
   float z=mix(start.z,end.z,t);
   float width=castStart[i].w;
   float mask=1.-smoothstep(width-3.,width+4.,length(a+span*t));
   // A projected silhouette needs direct light. Keep only short contact
   // shading in cover and reject receivers above the projected section.
   float ground=1.-smoothstep(3.,width+6.,abs(start.z));
   float contactMask=1.-smoothstep(width*.5,width+5.,length(start.xy));
   float projectedMask=mask*.55*direct*smoothstep(-3.,0.,z)*(1.-smoothstep(40.,85.,z));
   shadow=max(shadow,max(projectedMask,.28*ground*contactMask)*castEnd[i].w);
  }
  return 1.-floorMask*shadow;
 }
 return 1.;
}`
const fragmentShader=`
varying vec2 base,luxel;
varying vec3 pos;
varying float sand;
uniform sampler2D diffuseMap, lightAtlas, detailNormal, directionalAtlas;
uniform vec3 tint, sun, field, haze;
${bakedLight}
uniform float relief;
#ifdef TERRAIN
uniform sampler2D layer;
#endif
uniform sampler2D heightMap;
${shadows}
uniform vec4 pulse;
float visibility(vec2 coord,float z){
 float top=textureLod(heightMap,coord,0.).g*1275.+field.z;
 return smoothstep(-13.,-5.,z-top);
}
void main(){
 vec3 albedo=texture2D(diffuseMap,base).rgb*tint;
 #ifdef TERRAIN
 float mixAmount=smoothstep(.02,.98,sand);
 vec3 sandy=texture2D(layer,base).rgb;
 #ifdef ROCK
 // Project along the dominant face axes to avoid vertical UV stretching.
 vec3 slopesN=abs(normalize(cross(dFdx(pos),dFdy(pos))));
 vec3 weights=pow(slopesN,vec3(4.));
 weights/=max(.001,dot(weights,vec3(1.)));
 albedo=texture2D(diffuseMap,pos.yz/280.).rgb*weights.x+
        texture2D(diffuseMap,pos.xz/280.).rgb*weights.y+
        texture2D(diffuseMap,pos.xy/280.).rgb*weights.z;
 sandy=texture2D(layer,-pos.yx/128.).rgb;
 #endif
 albedo=mix(albedo,sandy,mixAmount);
 #endif
 vec3 light=texture2D(lightAtlas,luxel).rgb;
 // Local bump basis from the supplied mathlib/bumpvects.h. Project
 // tangent-space detail into the three baked lighting directions.
 vec3 N=normalize(cross(dFdx(pos),dFdy(pos)));
 float modulation=1.;
 #ifdef BUMP
 vec2 xy=(texture2D(detailNormal,base).xy*2.-1.)*relief;
 vec3 n=normalize(vec3(xy,sqrt(max(.001,1.-dot(xy,xy)))));
 vec3 bumpWeights=max(vec3(0.),vec3(.81649658*n.x,-.40824829*n.x+.70710678*n.y,
                              -.40824829*n.x-.70710678*n.y)+.57735027*n.z);
 bumpWeights*=bumpWeights;
 vec3 energy=texture2D(directionalAtlas,luxel).rgb*(255./128.);
 float response=dot(energy,bumpWeights)/max(.001,dot(bumpWeights,vec3(1.)));
 modulation=clamp(1.+response-dot(energy,vec3(1./3.)),.55,1.55);
 #endif
 vec3 irradiance=wallLight(light);
 vec3 color=albedo*irradiance*modulation;
 // Walls and ceilings have zero floor contribution. Skip all four sun
 // samples there. The height field has a single mip level.
 #ifndef FAR
 float floorMask=smoothstep(.35,.88,N.z);
 if(floorMask>0.){
  // Sun-space depth also contains the replacement props missing from the BSP.
  vec2 projected=(pos.xy-pos.z*sun.xy/sun.z+field.xy)/6144.;
  vec2 stepUV=vec2(.45,-.45)/2048.;
  float direct=.25*(visibility(projected+stepUV,pos.z)+visibility(projected-stepUV,pos.z)
   +visibility(projected+stepUV.xx,pos.z)+visibility(projected-stepUV.xx,pos.z));
  color*=mix(vec3(1.),mix(vec3(.55,.63,.72),vec3(1.05,1.03,1.),direct),floorMask*smoothstep(.19,.5,light.r));
  color*=shadowFactor(pos,sun,direct*smoothstep(.08,.35,light.r),floorMask);
 }
 #endif
 if(pulse.w>0.){
  vec3 d=pulse.xyz-pos;
  float lightFalloff=max(0.,1.-dot(d,d)/27000.);
  color+=albedo*vec3(2.7,1.4,.52)*pulse.w*lightFalloff*lightFalloff*max(.08,dot(N,normalize(d)));
 }
 // Gentle shoulder preserves texture on sunlit plaster.
 color/=1.+.34*max(0.,max(color.r,max(color.g,color.b))-.52);
 float mist=smoothstep(500.,4900.,length(cameraPosition-pos))*.28;
 #ifdef FAR
 mist=.34;
 #endif
 gl_FragColor=vec4(mix(color,haze,mist),1.);
 #include <colorspace_fragment>
}`
// How the sun reaches a map: which way it is, and where the picture of what it reaches begins.
const daylight=map=>({sun:{value:new T.Vector3(...(map.sun??[-.366,-.341,.866]))},field:{value:new T.Vector3(...(map.sunField??[3584,1792,-320]))},haze:{value:new T.Vector3(...(map.haze??[.86,.77,.62]))}})
export function world(geo,map,tex,far=false){
 const atlas=tex(map.lightmap,true)
 atlas.generateMipmaps=false;atlas.minFilter=T.LinearFilter
 atlas.wrapS=atlas.wrapT=T.ClampToEdgeWrapping
 const directional=tex(map.directional,true)
 if(directional){
  directional.generateMipmaps=false;directional.minFilter=T.LinearFilter
  directional.wrapS=directional.wrapT=T.ClampToEdgeWrapping
 }
 const height=tex(map.sunmap,true)
 height.generateMipmaps=false;height.minFilter=T.LinearFilter
 const white=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1)
 white.needsUpdate=true
 let start=0
 const materials=map.ranges.map(([name,count,file],i)=>{
  geo.addGroup(start,count,i);start+=count
  const normal=map.normals[name]
  const rock=name.includes('rockwall_blend')
  const defines=rock?{TERRAIN:1,ROCK:1}:name.includes('groundsand_blend')||map.layers?.[name]?{TERRAIN:1}:{}
  if(far)defines.FAR=1
  if(normal&&directional)defines.BUMP=1
  return new T.ShaderMaterial({defines,vertexShader,fragmentShader,side:T.DoubleSide,uniforms:{
   layer:{value:tex(map.layers?.[name]??map.blend)},heightMap:{value:height},...shadowUniforms,pulse:{value:pulse},diffuseMap:{value:tex(file)||white},lightAtlas:{value:atlas},directionalAtlas:{value:directional||white},
   detailNormal:{value:normal?tex(normal,true):white},relief:{value:normal?.85:0},
   tint:{value:new T.Color(file?0xffffff:0xbfa989)},...daylight(map)
  }})
 })
 return new T.Mesh(geo,materials)
}

// The same sun-space depth field shades instanced cover and the map around it.
export function propMaterial(map,tex,file,cliff,facade,receiver){
 return new T.ShaderMaterial({
  side:T.DoubleSide,
  defines:{...(map.cutout?.includes(file)?{CUTOUT:1}:{}),...(facade?{FACADE:1}:{}),...(receiver?{RECEIVER:1}:{})},
  uniforms:{...shadowUniforms,...daylight(map),pulse:{value:pulse},skin:{value:tex(cliff?map.ranges.find(r=>r[0].includes('rockwall_blend'))?.[2]||file:file)},sandLayer:{value:tex(map.blend)},depthField:{value:tex(map.sunmap,true)},cliff:{value:cliff}},
  vertexShader:`
  varying vec3 wp,wn;
  #ifdef FACADE
  varying vec3 baked,front;
  #endif
  varying vec2 st;
  void main(){
   mat4 m=modelMatrix*instanceMatrix;
   wp=(m*vec4(position,1.)).xyz;
   wn=normalize(transpose(inverse(mat3(m)))*normal);
   #ifdef FACADE
   baked=instanceColor;
   front=normalize(m[0].xyz);
   #endif
   st=uv;
   gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  }`,
  fragmentShader:`
  varying vec3 wp,wn;
  #ifdef FACADE
  varying vec3 baked,front;
  #endif
  varying vec2 st;
  uniform sampler2D skin,depthField,sandLayer;
  uniform vec4 pulse;
  uniform bool cliff;
  uniform vec3 sun,field,haze;
  #ifdef RECEIVER
  ${shadows}
  #endif
  ${bakedLight}
  void main(){
   vec3 n=normalize(wn);
   vec2 uv=(wp.xy-wp.z*sun.xy/sun.z+field.xy)/6144.;
   float z=texture2D(depthField,uv).r*1275.+field.z;
   float lit=smoothstep(-18.,-4.,wp.z-z);
   vec4 sampleColor=texture2D(skin,st);
   #ifdef CUTOUT
   if(sampleColor.a<.3)discard;
   #endif
   vec3 base=sampleColor.rgb;
   if(cliff){
    vec3 w=pow(abs(n),vec3(4.));w/=max(.001,dot(w,vec3(1.)));
    base=texture2D(skin,wp.yz/280.).rgb*w.x+texture2D(skin,wp.xz/280.).rgb*w.y+texture2D(skin,wp.xy/280.).rgb*w.z;
    // Match the adjacent displacement projection. Sand gathers on ledges.
    base=mix(base,texture2D(sandLayer,-wp.yx/128.).rgb,.38*smoothstep(.55,.97,n.z));
   }
   vec3 sky=mix(vec3(.29,.28,.27),vec3(.76,.75,.73),.5+.5*n.z);
   vec3 color=base*(sky*mix(.69,1.,lit)+lit*max(0.,dot(n,sun))*vec3(.86,.78,.63));
   #ifdef FACADE
   // Keep the window plane on the same exposure as the surrounding plaster.
   // Only relief gets directional shading. Baked light already includes sun.
   float facing=max(0.,dot(n,sun))-max(0.,dot(front,sun));
   float relief=1.+.19*n.z+.32*facing*lit;
   color=base*wallLight(baked)*clamp(relief,.55,1.35);
   color/=1.+.34*max(0.,max(color.r,max(color.g,color.b))-.52);
   #endif
   #ifdef RECEIVER
   color*=shadowFactor(wp,sun,lit,smoothstep(.35,.88,n.z));
   #endif
   if(pulse.w>0.){
    vec3 d=pulse.xyz-wp;
    float falloff=max(0.,1.-dot(d,d)/27000.);
    color+=base*vec3(2.7,1.4,.52)*pulse.w*falloff*falloff*max(0.,dot(n,normalize(d)));
   }
   float mist=smoothstep(500.,4900.,distance(wp,cameraPosition))*.28;
   gl_FragColor=vec4(mix(color,haze,mist),1.);
   #include <colorspace_fragment>
  }`
 })
}
