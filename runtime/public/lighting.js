import * as T from './three.module.min.js'
import {curve,sunUniforms,sunVisible} from './sunlight.js'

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
#ifdef LAID
uniform float laid;
#endif
varying vec2 own;
void main(){
 base=own=uv;
 #ifdef LAID
 base=vec2(position.x,-position.y)/laid;
 #endif
 luxel=bakedUV;pos=position;sand=paint;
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
// How much of the sun comes past the walls, and how much past the props. Heights are compared one by one and then
// blended, as blending the heights themselves would draw outlines of things that are not there. A height this far
// above, from `none` to `all` of it, keeps the sun out.
const sunlit=`
vec2 sunlit(sampler2D heights,vec2 at,float z,vec2 none,vec2 all){
 vec2 low=at*2048.-1.,f=fract(low),s=vec2(0.);
 ivec2 cell=ivec2(floor(low));
 for(int y=0;y<3;y++)for(int x=0;x<3;x++){
  vec2 top=texelFetch(heights,clamp(cell+ivec2(x,y),ivec2(0),ivec2(2047)),0).bg*span.y+field.z;
  float w=(x==0?1.-f.x:x==2?f.x:1.)*(y==0?1.-f.y:y==2?f.y:1.)*.25;
  s+=w*smoothstep(-all,-none,z-top);
 }
 return s;
}`
const fragmentShader=`
varying vec2 base,luxel,own;
varying vec3 pos;
varying float sand;
#ifdef CLOSE
uniform sampler2D closeMap;
uniform float closeness;
#endif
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
#ifdef SUN
uniform sampler2D plainLight;
uniform vec3 sunlight,shade;
uniform float solid;
uniform vec2 span;
${curve}
${sunVisible}
#elif defined(SHADE)
uniform vec2 span;
uniform vec3 shade;
${sunlit}
#endif
float visibility(vec2 coord,float z){
 float top=textureLod(heightMap,coord,0.).g*1275.+field.z;
 return smoothstep(-13.,-5.,z-top);
}
#ifdef VARY
// How far a picture may slide along itself without its joints falling out of line, as steps in one repeat, and how
// far down it that goes. A map says so for each picture that would otherwise be seen to repeat.
uniform vec3 vary;
#endif
#if defined(VARY)||defined(TONE)
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
#endif
void main(){
 vec2 other=base;
 vec3 face=cross(dFdx(pos),dFdy(pos));
 float part=0.;
 #if defined(VARY)||defined(TONE)
 vec2 along=abs(face.z)>.7*length(face)?pos.xy:vec2(pos.x+pos.y,pos.z+37.);
 #endif
 vec2 place=base;
 #ifdef VARY
 // Slid pieces lie next to others in the picture, which says nothing about how far away the wall is.
 vec2 wideX=dFdx(base),wideY=dFdy(base);
 // Two copies of the picture, each slid by a number of whole steps that changes slowly along the wall. One slides at
 // every second step and the other in between, each while it cannot be seen, so that neither ever tears.
 float where=noise(along/vec2(150.,190.)+7.)*7.,cell=floor(where),down=step(fract(base.y),vary.z),odd=mod(cell,2.);
 part=abs(odd-smoothstep(.3,.7,where-cell));
 vec2 steps=vary.xy,even=vec2(cell+odd,3.),uneven=vec2(cell+1.-odd,3.);
 place+=down*floor(vec2(hash(even),hash(even+vec2(0.,8.)))*steps)/max(steps,1.);
 other+=down*floor(vec2(hash(uneven),hash(uneven+vec2(0.,8.)))*steps)/max(steps,1.);
 vec3 albedo=mix(textureGrad(diffuseMap,place,wideX,wideY).rgb,textureGrad(diffuseMap,other,wideX,wideY).rgb,part)*tint;
 #else
 vec3 albedo=texture2D(diffuseMap,base).rgb*tint;
 #endif
 #ifdef TONE
 // Paint, brick and snow are never quite the same colour across a room.
 float wide=noise(along/210.)-.5,less=noise(along/67.+19.)-.5;
 albedo*=1.+vec3(.15,.14,.12)*wide+.07*less;
 #endif
 #ifdef TERRAIN
 float mixAmount=smoothstep(.02,.98,sand);
 vec3 sandy=texture2D(layer,own).rgb;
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
 #ifdef CLOSE
 // Close by, a picture at a sixth of its size stands in for the grain that this one is too coarse to hold:
 // the same one if it is plain, or another with nothing on it that one would recognise.
 vec2 fine=base*5.7,fx=dFdx(fine),fy=dFdy(fine);
 float near=1.-smoothstep(.004,.02,max(length(fx),length(fy)));
 if(near>0.){
  vec3 plain=textureLod(closeMap,fine,4.).rgb,grit=textureGrad(closeMap,fine,fx,fy).rgb-plain;
  albedo*=clamp(1.+near*closeness*dot(grit,vec3(.33))/max(.06,dot(plain,vec3(.33))),.6,1.45);
 }
 #endif
 vec3 light=texture2D(lightAtlas,luxel).rgb;
 // Local bump basis from the supplied mathlib/bumpvects.h. Project
 // tangent-space detail into the three baked lighting directions.
 vec3 N=normalize(face);
 float modulation=1.;
 #ifdef BUMP
 #ifdef VARY
 vec2 xy=(mix(textureGrad(detailNormal,place,wideX,wideY).xy,textureGrad(detailNormal,other,wideX,wideY).xy,part)*2.-1.)*relief;
 #else
 vec2 xy=(texture2D(detailNormal,base).xy*2.-1.)*relief;
 #endif
 vec3 n=normalize(vec3(xy,sqrt(max(.001,1.-dot(xy,xy)))));
 vec3 bumpWeights=max(vec3(0.),vec3(.81649658*n.x,-.40824829*n.x+.70710678*n.y,
                              -.40824829*n.x-.70710678*n.y)+.57735027*n.z);
 bumpWeights*=bumpWeights;
 vec3 energy=texture2D(directionalAtlas,luxel).rgb*(255./128.);
 float response=dot(energy,bumpWeights)/max(.001,dot(bumpWeights,vec3(1.)));
 modulation=clamp(1.+response-dot(energy,vec3(1./3.)),.55,1.55);
 #endif
 #ifdef SUN
 // The light of the sky and the lamps, and the sun on top of it wherever it gets.
 vec4 plain=texture2D(plainLight,luxel);
 float facing=max(0.,dot(N,sun)),sure=min(1.,plain.a*2.),lit=0.;
 vec3 rest=energyOf(sunReady>.5?plain.rgb:light);
 if(sunReady>.5){
  if(facing>0.&&sure>.01)lit=sunVisible(pos,N,sun);
  // Whatever keeps the sun out keeps out a good part of the sky around it as well. On a map with solid shadows that
  // goes for every place in the shade, even where its light says otherwise.
  vec3 deep=min(rest,mix(energyOf(shade),rest,.12));
  rest=mix(rest,deep,(1.-lit)*max(solid,plain.a*2.-1.)*smoothstep(.02,.3,facing));
  rest+=sunlight*facing*lit*sure;
 }
 vec3 irradiance=wallLight(storedAs(rest));
 irradiance*=mix(1.,texture2D(heightMap,(pos.xy+field.xy)/span.x).r,smoothstep(.35,.88,N.z));
 #else
 vec3 irradiance=wallLight(light);
 #endif
 #if defined(SHADE)&&!defined(SUN)
 float level=smoothstep(.35,.88,N.z);
 vec2 open=vec2(1.);
 if(level>0.){
  open=sunlit(heightMap,(pos.xy-pos.z*sun.xy/sun.z+field.xy)/span.x,pos.z,vec2(6.,1.5),vec2(10.,4.));
  // Whatever the props keep the sun from is as light as the shade of the houses, and no darker where that is already.
  irradiance=mix(irradiance,min(irradiance,wallLight(shade)),level*open.x*(1.-open.y));
  irradiance*=mix(1.,texture2D(heightMap,(pos.xy+field.xy)/span.x).r,level);
 }
 #endif
 vec3 color=albedo*irradiance*modulation;
 // Walls and ceilings have zero floor contribution. Skip all four sun
 // samples there. The height field has a single mip level.
 #ifndef FAR
 float floorMask=smoothstep(.35,.88,N.z);
 #ifdef SUN
 // Where moving shadows are not drawn live, players still cast a plain one.
 if(floorMask>0.)color*=shadowFactor(pos,sun,lit*(1.-movingOn),floorMask);
 #elif defined(SHADE)
 // Nobody casts a shadow of the sun where the roof keeps it out.
 if(floorMask>0.)color*=shadowFactor(pos,sun,open.x*open.y*smoothstep(.08,.35,light.r),floorMask);
 #else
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
 #ifdef GLASS
 // The paler the glass is painted, the less one sees through it.
 gl_FragColor.a=.38+.7*dot(albedo,vec3(.33))+.35*pow(1.-abs(dot(N,normalize(cameraPosition-pos))),4.);
 #endif
 #include <colorspace_fragment>
}`
// How the sun reaches a map: which way it is, and where the picture of what it reaches begins.
const daylight=map=>({sun:{value:new T.Vector3(...(map.sun??[-.366,-.341,.866]))},field:{value:new T.Vector3(...(map.sunField??[3584,1792,-320]))},haze:{value:new T.Vector3(...(map.haze??[.86,.77,.62]))}})
export function world(geo,map,tex,far=false,glass=false){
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
  else if(map.sunSpan)defines[map.sunlight?'SUN':'SHADE']=1
  if(matchMedia('(pointer:coarse)').matches)defines.FEW=1
  if(glass)defines.GLASS=1
  // Ground whose picture is laid one way over the whole map, however the pieces of it are turned.
  const laid=!far&&map.laid?.[name]
  if(laid)defines.LAID=1
  const vary=!far&&map.vary?.[name]
  if(vary)defines.VARY=defines.TONE=1
  if(normal&&directional)defines.BUMP=1
  const close=!far&&map.fine?.find(q=>q===name||q[0]===name),grain=Array.isArray(close)?map.ranges.find(q=>q[0]===close[1])?.[2]??(map.slices[close[1]]&&close[1]):file
  if(close&&grain)defines.CLOSE=1
  return new T.ShaderMaterial({defines,vertexShader,fragmentShader,side:T.DoubleSide,transparent:glass,depthWrite:!glass,uniforms:{
   layer:{value:tex(map.layers?.[name]??map.blend)},heightMap:{value:height},...shadowUniforms,pulse:{value:pulse},diffuseMap:{value:tex(file)||white},lightAtlas:{value:atlas},directionalAtlas:{value:directional||white},
   ...(defines.CLOSE?{closeMap:{value:tex(grain)},closeness:{value:Array.isArray(close)&&close[2]||(grain===file?2.2:3.4)}}:{}),
   ...(defines.SUN?{...sunUniforms,sunlight:{value:new T.Vector3(...map.sunlight)},solid:{value:map.solid??0}}:{}),
   ...(defines.SHADE||defines.SUN?{span:{value:new T.Vector2(...map.sunSpan)},shade:{value:new T.Vector3(...map.shade)}}:{}),
   ...(laid?{laid:{value:laid}}:{}),
   ...(vary?{vary:{value:new T.Vector3(...vary)}}:{}),
   detailNormal:{value:normal?tex(normal,true):white},relief:{value:normal?.85:0},
   tint:{value:new T.Color(file?0xffffff:0xbfa989)},...daylight(map)
  }})
 })
 return new T.Mesh(geo,materials)
}

// The same sun-space depth field shades instanced cover and the map around it.
// The light around a prop comes from its six sides, as the map has it, and the sun is added where it reaches.
// The first number of a place on the sheet also says how open that spot is and what it is made of: `grain` is its close-up.
const lamps=`
vec3 side(float three){return mod(floor(vec3(three/65536.,three/256.,three)),256.)/255.;}
vec3 energy(vec3 v){vec3 t=clamp((v-.048)/.94,0.,.97);return 340.*t/(1.-t);}
vec3 around(vec3 n){
 vec3 q=n*n;
 return energy(side(n.x>0.?sidesA.x:sidesA.y))*q.x+energy(side(n.y>0.?sidesA.z:sidesB.x))*q.y+energy(side(n.z>0.?sidesB.y:sidesB.z))*q.z;
}
vec3 shown(vec3 e){return wallLight(.048+.94*e/(e+340.));}`
const surface=`
// How many units one tile of the close-up covers, how much it shows and how much the surface shines.
const vec3 MADE[15]=vec3[15](vec3(1.,0.,.12),vec3(44.,.6,.3),vec3(44.,.6,.3),vec3(44.,.6,.3),vec3(13.,.8,.5),vec3(20.,.9,.14),vec3(14.,.8,1.),vec3(6.,.7,.35),vec3(11.,.9,.02),
 vec3(13.,.9,.45),vec3(17.,.9,.05),vec3(26.,1.,.02),vec3(30.,.9,.1),vec3(40.,1.,1.3),vec3(9.,.9,.3));
vec4 closeUp(int kind,vec3 p,vec3 n,out vec3 tilt){
 vec3 a=abs(n);int up=a.x>a.y&&a.x>a.z?0:a.y>a.z?1:2;
 int u=up==0?1:0,v=up==2?1:2;
 if(kind>0&&kind<4&&v==kind-1){int w=u;u=v;v=w;}
 vec2 at=vec2(p[u],p[v])/MADE[kind].x,dx=dFdx(at),dy=dFdy(at);
 float wide=max(length(dx),length(dy)),fade=1.-smoothstep(.02,.06,wide);
 tilt=vec3(0.);
 if(fade<=0.)return vec4(1.,0.,0.,0.);
 vec2 cell=vec2(float(kind%4),float(kind/4))+(16.+224.*fract(at))/256.;
 vec3 s=textureGrad(grain,cell/4.,dx*224./1024.,dy*224./1024.).rgb*2.-1.;
 s*=MADE[kind].y*fade;tilt[u]=s.x;tilt[v]=s.y;
 return vec4(1.+s.z,0.,0.,0.);
}`
export function propMaterial(map,tex,file,cliff,facade,receiver,lit){
 const own=lit&&map.grain&&file===map.sheet
 return new T.ShaderMaterial({
  side:T.DoubleSide,
  defines:{...(map.sunlight?{SUN:1}:{}),...(matchMedia('(pointer:coarse)').matches?{FEW:1}:{}),...(map.cutout?.includes(file)?{CUTOUT:1}:{}),...(facade?{FACADE:1}:{}),...(receiver?{RECEIVER:1}:{}),...(lit?{SIDES:1}:{}),...(own?{GRAIN:1}:{})},
  uniforms:{...shadowUniforms,...sunUniforms,...daylight(map),span:{value:new T.Vector2(...(map.sunSpan??[6144,1275]))},pulse:{value:pulse},skin:{value:tex(cliff?map.ranges.find(r=>r[0].includes('rockwall_blend'))?.[2]||file:file)},sandLayer:{value:tex(map.blend)},depthField:{value:tex(map.sunmap,true)},cliff:{value:cliff},grain:{value:own?tex(map.grain,true):null},sunlight:{value:new T.Vector3(...(map.sunlight??[0,0,0]))}},
  vertexShader:`
  varying vec3 wp,wn;
  #ifdef FACADE
  varying vec3 baked,front;
  #endif
  #ifdef SIDES
  attribute vec3 lightA,lightB;
  flat varying vec3 sidesA,sidesB;
  varying float clear;
  #endif
  #ifdef GRAIN
  varying vec3 lp,ln;
  flat varying vec3 mx,my;
  flat varying int kind;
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
   #ifdef SIDES
   sidesA=lightA;sidesB=lightB;clear=1.;
   #endif
   #ifdef GRAIN
   float told=floor(uv.x);st.x-=told;clear=told<16.?1.:floor(told/16.)/15.;kind=int(mod(told,16.));lp=position;ln=normal;mx=normalize(m[0].xyz);my=normalize(m[1].xyz);
   #endif
   gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  }`,
  fragmentShader:`
  varying vec3 wp,wn;
  #ifdef FACADE
  varying vec3 baked,front;
  #endif
  varying vec2 st;
  uniform sampler2D skin,depthField,sandLayer,grain;
  uniform vec4 pulse;
  uniform vec3 sunlight;
  uniform bool cliff;
  uniform vec3 sun,field,haze;
  uniform vec2 span;
  #ifdef SUN
  ${curve}
  ${sunVisible}
  #endif
  #ifdef RECEIVER
  ${shadows}
  #endif
  ${bakedLight}
  #ifdef SIDES
  flat varying vec3 sidesA,sidesB;
  varying float clear;
  ${lamps}
  ${sunlit}
  #endif
  #ifdef GRAIN
  varying vec3 lp,ln;
  flat varying vec3 mx,my;
  flat varying int kind;
  ${surface}
  #endif
  void main(){
   vec3 n=normalize(wn);
   vec2 uv=(wp.xy-wp.z*sun.xy/sun.z+field.xy)/span.x;
   #ifdef SUN
   float lit=sunVisible(wp,dot(n,cameraPosition-wp)<0.?-n:n,sun);
   #elif defined(SIDES)
   // A prop is in the picture itself, so what is just above does not count.
   vec2 open=sunlit(depthField,uv,wp.z,vec2(5.),vec2(14.));
   float lit=open.x*open.y;
   #else
   float z=texture2D(depthField,uv).r*span.y+field.z;
   float lit=smoothstep(-18.,-4.,wp.z-z);
   #endif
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
   #ifdef SIDES
   float gloss=.1;
   #ifdef GRAIN
   vec3 tilt;
   base*=closeUp(kind,lp,normalize(ln),tilt).x;gloss=MADE[kind].z;
   n=normalize(n+mx*tilt.x+my*tilt.y+cross(mx,my)*tilt.z);
   #endif
   vec3 look=normalize(cameraPosition-wp),back=reflect(-look,n);
   if(dot(n,look)<0.)n=normalize(n-1.02*dot(n,look)*look);
   float crease=mix(.36,1.,smoothstep(0.,1.,clear));
   color=base*shown(around(n)*crease+sunlight*lit*max(0.,dot(n,sun)));
   // A soft picture of the room on whatever is polished, and the sun's own glint.
   float rim=pow(1.-max(0.,dot(n,look)),5.);
   color+=mix(vec3(1.),base*1.6,step(.95,gloss)*step(gloss,1.05))*shown(around(back)*crease)*gloss*(.05+.4*rim);
   color+=sunlight/340.*lit*gloss*.55*pow(max(0.,dot(back,sun)),28.);
   color/=1.+.34*max(0.,max(color.r,max(color.g,color.b))-.52);
   #endif
   #ifdef FACADE
   // Keep the window plane on the same exposure as the surrounding plaster.
   // Only relief gets directional shading. Baked light already includes sun.
   float facing=max(0.,dot(n,sun))-max(0.,dot(front,sun));
   float relief=1.+.19*n.z+.32*facing*lit;
   #ifdef SUN
   // The sun is in the baked light already: take it out where something is in the way.
   vec3 whole=energyOf(baked),direct=sunlight*max(0.,dot(front,sun));
   float sure=smoothstep(.45,.85,dot(whole,vec3(.33))/max(1.,dot(direct,vec3(.33))));
   color=base*wallLight(storedAs(max(whole-direct*sure*(1.-lit),whole*.25)))*clamp(relief,.55,1.35);
   #else
   color=base*wallLight(baked)*clamp(relief,.55,1.35);
   #endif
   color/=1.+.34*max(0.,max(color.r,max(color.g,color.b))-.52);
   #endif
   #ifdef RECEIVER
   #ifdef SUN
   color*=shadowFactor(wp,sun,lit*(1.-movingOn),smoothstep(.35,.88,n.z));
   #else
   color*=shadowFactor(wp,sun,lit,smoothstep(.35,.88,n.z));
   #endif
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
