import * as T from './three.module.min.js'

import {manifest} from './payload.js'
import {phase,livingInk} from './living.js'
import {finishes,unpackStyle,validStyle} from './collection.js'
const [masks,cloudFile]=await Promise.all([manifest('parts.json'),manifest('motion.json')])

// Decode once per shared geometry, including clones in the armory and drops.
function addMask(part){
 const g=part.geometry
 if(g.attributes.coating)return g.userData.paintFlags||0
 const count=g.attributes.position.count
 const entry=masks[[part.isSkinnedMesh?1:0,part.userData.texture,count,g.index.count].join('/')]
 if(!entry)return 0
 const [flags,encoded,inherit=0]=entry
 g.userData.paintParents=inherit
 const bits=atob(encoded),values=new Uint8Array(count)
 for(let i=0;i<count;i++)values[i]=(bits.charCodeAt(i>>1)>>(4*(i&1)))&15
 g.setAttribute('coating',new T.BufferAttribute(values,1))
 return g.userData.paintFlags=flags
}

// Integral stocks and pistol frames need a division within a single shell.
// [Y, Z, offset] defines the signed distance to a pinstriped seam.
const seams={
 'caeff':[0,-1,1.35],'10ed6':[0,-1,.5],
 'cf443':[0,-1,1.16],
 '22895':[0,-1,1.47],'cff76':[0,-1,4.35],'d77ea':[0,-1,1.33],'f38c1':[0,-1,2.94],
 '2e159':[1,.32,2.25],'62692':[1,.32,2.25],'bff92':[1,.28,-5],'2e294':[1,.28,-5],
 '80b3e':[1,.28,1.8],'291fd':[1,.28,1.4],'52bc1':[1,.25,.8],'92f0d':[1,.25,-1],
 '50454':[1,.25,2.2],'fac3b':[1,.2,-1.3],'a1648':[1,.25,-1.5],
 '4a77d':[1,.25,-1.5],'33fe8':[1,.25,-12]
}
// Register first-person coordinates at the receiver so the seam and
// print phase stay put across the separate view and inspection meshes.
const offsets={
 '62692':[.44,-10,2.1], 'd79c0':[.44,-10,2.1],
 '4a77d':[.08,1.45,-4.55], 'b6fdf':[0,-2.1,-6],
 'f25e7':[.12,11.2,-2.1], '5f8d8':[0,1.1,.24], 'f4d92':[0,1.1,.24],
 '76263':[0,1.1,.24], '2553d':[.23,-1.7,.95]
}
// Lower edge of optic and the two inner bezel planes in registered space.
// Preserve both end caps, including the lens image and its original gloss.
const optics={
 '10026':[7.35,-17.9,-7.3], '62692':[7.35,-17.9,-7.3],
 '4a77d':[5.55,-16,-4.9], '50454':[3.7,-18.8,-5.6], 'b6fdf':[3.7,-19.2,-4.6],
 'f25e7':[6,-13.8,1.3], '4af19':[5.25,-11,-2.65], '33fe8':[13.9,-8.8,5.6],
 '99d2c':[5.95,-10.2,-5.55], '5f8d8':[5.7,-11.1,-3.15]
}
// CS:GO Web supplies channel masks, not ready-to-display color textures.
// Palette order is substrate, red mask, green mask, blue mask, repeat length.
const palettes=[
 null,
 null,
 [0x063951,0x69eeea,0x1296b0,0xe6f3d4,12],
 [0x231d25,0xb62018,0xf86b25,0xffca73,9],
 [0x211731,0x844cc5,0xcf96fe,0x57319e,7],
 [0x37281b,0xa35e18,0xfac354,0xffeb9a,5],
 [0x163858,0x91dcff,0xf1fafc,0x227398,3.2],
 [0x102923,0x58b996,0xb77949,0xb2f4bc,6.8],
 [0x240d20,0x821845,0xf34768,0xffb4a5,4.8],
 [0xe4edfa,0x144377,0x4078c2,0xffc269,5.2],
 [0x16101e,0x661317,0xff5512,0xffed92,3.7]
]
const variants=new WeakMap(),original=new WeakMap(),applied=new WeakMap()
let patterns=[],cloud
export function loadPatterns(names,tex){
 cloud=tex(cloudFile,true)
 patterns=names.map(name=>tex(name,true))
}
// Share the same material definitions across slides, grips and magazines.
// The slots update in place, so browsing never accumulates programs.
const recipes=finishes.map((f,id)=>{
 const p=palettes[f.print]
 // Negative gloss raises roughness above the base coating without adding metal.
 const gloss=f.matte?-.24:!id?0:f.effect===4 ? .43 : f.effect ? .26 : id===5 ? .37 : .18
 const mode=!id?0:f.metal?2:f.weave?3:f.grain?4:p?5:f.effect?6:1
 return {
  tone:new T.Vector4(...new T.Color(f.paint).toArray(),mode),
  spec:new T.Vector4(p?1/p[4]:0,f.effect||0,gloss,id),
  colors:(p||palettes[2]).slice(0,4).map(c=>new T.Color(c)),
  map:((f.print||1)-1)%5
 }
})
function tinted(part,base,...ids){
 if(!ids.some(Boolean))return base
 let variant=variants.get(part)
 if(!variant){
  variant=makeVariant(part,base)
  variants.set(part,variant)
 }
 ids.forEach((id,i)=>{
  const r=recipes[id],slot=variant.slots[i]
  slot.tone.value=r.tone;slot.spec.value=r.spec
  slot.colors.value=r.colors;slot.mask.value=patterns[r.map]
 })
 return variant.material
}
function makeVariant(part,base){
 const texture=part.userData.texture.slice(0,5),blade=texture==='0af73'
 const fabric=gloveTextures.has(texture)
 const extended=!!(part.geometry.userData.paintFlags&56)
 const slots=Array.from({length:extended?6:3},()=>({tone:{},spec:{},colors:{},mask:{}}))
 const material=base.clone()
 const seam=seams[texture]||(texture==='f25e7'?(part.isSkinnedMesh?[1,.2,-5.8]:[1,.2,-5]):null)
 const aug=texture==='2e159'||texture==='62692'
 const mode=blade?3:aug?4:seam?(seam[0]===0?2:1):0
 material.customProgramCacheKey=()=>fabric?'glove46':blade?'blade45':extended?'components50':'shell45'
 material.onBeforeCompile=shader=>{
  const u=shader.uniforms
  slots.forEach((slot,i)=>{for(const key in slot)u[key+i]=slot[key]})
  u.division={value:new T.Vector4(...(seam||[0,0,0]),mode)}
  u.registration={value:new T.Vector3(...(part.isSkinnedMesh&&offsets[texture]||[0,0,0]))}
  u.optic={value:new T.Vector3(...(optics[texture]||[1000,0,0]))}
  u.phase=phase;u.cloudMap={value:cloud}
  // Use the original position so the finish moves with each bone.
  shader.vertexShader=`attribute float coating;
   uniform vec3 registration;
   varying vec3 vBind;
   varying vec3 vCoat;
   ${extended?'varying float vPart;':''}
   `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    vBind=${fabric?'vec3(0.,uv.x*15.,uv.y*15.)':'position+registration'};
    vCoat=mod(floor(coating/vec3(1.,2.,4.)),2.);
    ${extended?'vPart=coating;if(coating>=8.)vCoat=vec3(1.,0.,0.);':''}`)
  shader.fragmentShader=`
   varying vec3 vBind;
   varying vec3 vCoat;
   ${extended?'varying float vPart;':''}
   ${livingInk}
   uniform vec4 division;
   uniform vec3 optic;
   ${slots.map((_,i)=>`uniform vec4 tone${i},spec${i};
   uniform vec3 colors${i}[4];
   uniform sampler2D mask${i};`).join('\n')}
   vec3 pigmentAt(vec4 tone,vec4 spec,sampler2D tex,vec3 colors[4],vec3 w,float grain,float weave,bool blade,vec2 vMapUv){
    if(tone.a==6.)return finishInk(blade?vec3(0.,vMapUv.y*11.,abs(vMapUv.x-.789)*12.):vBind,int(spec.y));
    if(tone.a!=5.)return tone.rgb*(tone.a==4.?grain:tone.a==3.?weave:1.);
    vec3 p=vBind*spec.x;
    vec3 layers;
    if(blade)layers=texture2D(tex,vec2(abs(vMapUv.x-.789),vMapUv.y)*14.*spec.x).rgb;
    else layers=texture2D(tex,p.yz).rgb*w.x+texture2D(tex,p.xz).rgb*w.y+texture2D(tex,p.yx).rgb*w.z;
    // The second print family combines the masks with bind-space detail.
    if(spec.w>=21.){
     vec2 uv=blade?vec2(vMapUv.y,abs(vMapUv.x-.789))*13.:vBind.yz+vec2(.43,.71)*vBind.x;
     if(spec.w==21.){
      float facet=abs(fract(.31*uv.x+.62*uv.y+.18*layers.r)-.5);
      layers.g=max(layers.g,(1.-smoothstep(.01,.035+fwidth(facet),facet))*.68);
     }else if(spec.w==22.){
      float patina=texture2D(cloudMap,uv*.23).r;
      layers.g*=smoothstep(.08,.5,patina);
      layers.r=max(layers.r,.8*smoothstep(.26,.7,patina));
     }else if(spec.w==23.){
      float wave=2.2*uv.y+.55*sin(uv.x*1.2)+layers.r;
      float ribbon=pow(.5+.5*cos(wave*3.),6.);
      layers.g=max(layers.g,.6*ribbon*(1.-smoothstep(.2,.8,fwidth(wave))));
     }else if(spec.w==24.){
      layers=layers.brg*vec3(.95,.88,.29);
     }else{
      float heat=texture2D(cloudMap,uv*.17).r;
      layers.gb*=.22+.78*smoothstep(.12,.54,heat);
     }
    }
    vec3 c=mix(colors[0],colors[1],layers.r);
    return mix(mix(c,colors[2],layers.g),colors[3],layers.b);
   }
   `+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   vec4 bodyTone=tone0,primaryTone=tone1,trimTone=tone2;
   vec4 bodySpec=spec0;
   ${extended?`if(vPart==8.){bodyTone=tone3;bodySpec=spec3;}
   if(vPart==9.){bodyTone=tone4;bodySpec=spec4;}
   if(vPart==10.){bodyTone=tone5;bodySpec=spec5;}`:''}
   float value=dot(diffuseColor.rgb,vec3(.299,.587,.114));
   float detail=clamp(sqrt(value)*2.32+.18,.18,1.24);
   // Polished shells follow the authored mask. Thresholding the compressed
   // base map here would amplify block boundaries in the darkest texels.
   float coat=vCoat.x;
   if(bodyTone.a==0.)coat=0.;
   else if(bodyTone.a!=2.)coat*=1.-smoothstep(.55,.95,value);
   ${blade?`
   // Retain the polished grind, teeth and highlights along the cutting edge.
   coat*=1.-smoothstep(.14,.44,value);
   `:''}
   ${fabric?`// Retain seams, panel shadows and wear from the leather.
   detail=clamp(.24+sqrt(value)*3.8,.26,1.15);
   `:''}
   vec3 surface=diffuseColor.rgb;
   if(vBind.z>optic.x){
    float ring=min(vBind.y-optic.y,optic.z-vBind.y);
    coat*=smoothstep(0.,max(.035,fwidth(ring)),ring);
   }
   float a=vCoat.y*min(1.,primaryTone.a);
   float b=vCoat.z*min(1.,trimTone.a);
   float edge=dot(vBind.yz,division.xy)+division.z;

   float feather=max(.015,fwidth(edge)*.65);
   float split=smoothstep(-feather,feather,edge);
   float stripe=1.-smoothstep(.038,.038+feather,abs(edge-.16));
   // A separate grip uses its whole shell. Only divide integral stocks.
   if((division.w==1.&&vCoat.x>.5)||(division.w==4.&&vBind.y> -17.6))a*=max(split*(1.-stripe),0.);
   if(division.w==2.){
    a*=1.-split*(1.-stripe);
    b*=split*(1.-stripe);
   }
   if(division.w==3.){
    // Both sides of the handle share the same texture strip.
    float guard=1.-smoothstep(.18,.235,vMapUv.y);
    a*=1.-guard;b*=guard;
   }
   // Adjacent part masks partition the same surface. Blend the two colors
   // at their boundary without exposing the base print or its glow.
   float coverage=min(a+b,1.);
   float trimWeight=b/max(coverage,.00001);
   vec2 uv=vec2(vBind.y+.43*vBind.x,vBind.z+.71*vBind.x);
   float footprint=length(fwidth(uv));
   float grain=1.,weave=1.;
   if(bodyTone.a==4.||primaryTone.a==4.||trimTone.a==4.){
    float bend=.18*sin(.83*uv.x+uv.y)+.055*sin(2.1*uv.x-1.6*uv.y);
    float rings=uv.y+bend+.12*sin(3.*uv.y+.35*uv.x);
    float coarse=sin(10.*rings+.63*sin(uv.x*1.6));
    float fine=sin(37.*rings+1.7*coarse);
    grain+=.21*coarse*(1.-smoothstep(.07,.23,footprint))
          +.12*fine*(1.-smoothstep(.025,.068,footprint));
   }
   if(bodyTone.a==3.||primaryTone.a==3.||trimTone.a==3.){
    // Two offset diagonal tows with fine, distance-filtered highlights.
    vec2 fiber=vec2(uv.x+.72*uv.y,uv.y-.72*uv.x);
    float braid=sin(21.*fiber.x+.72*sin(11.*fiber.y));
    weave=1.38+.48*braid*(1.-smoothstep(.035,.12,footprint))
         +.23*sin(65.*fiber.x)*(1.-smoothstep(.014,.04,footprint));
   }
   vec3 w=${fabric?'vec3(1.,0.,0.)':'normalize(cross(dFdx(vBind),dFdy(vBind)))'};
   w*=w;w*=w;
   w/=max(dot(w,vec3(1.)),.00001);
   vec3 ink=pigmentAt(bodyTone,spec0,mask0,colors0,w,grain,weave,${blade},vMapUv);
   ${extended?`if(vPart==8.)ink=pigmentAt(bodyTone,spec3,mask3,colors3,w,grain,weave,false,vMapUv);
   if(vPart==9.)ink=pigmentAt(bodyTone,spec4,mask4,colors4,w,grain,weave,false,vMapUv);
   if(vPart==10.)ink=pigmentAt(bodyTone,spec5,mask5,colors5,w,grain,weave,false,vMapUv);`:''}
   vec3 first=spec1.w==bodySpec.w&&!${blade}?ink:pigmentAt(primaryTone,spec1,mask1,colors1,w,grain,weave,false,vMapUv);
   vec3 second=spec2.w==spec1.w?first:spec2.w==bodySpec.w&&!${blade}?ink:pigmentAt(trimTone,spec2,mask2,colors2,w,grain,weave,false,vMapUv);
   vec3 tone=mix(first,second,trimWeight);
   vec3 pigment=mix(ink,tone,coverage);
   float relief=.48+.64*smoothstep(0.,.46,sqrt(value));
   float polish=mix(coat*(bodyTone.a==2.?1.:0.),mix(primaryTone.a==2.?1.:0.,trimTone.a==2.?1.:0.,trimWeight),coverage);
   float shine=mix(bodySpec.z,mix(spec1.z,spec2.z,trimWeight),coverage);
   vec3 glow=(bodyTone.a==6.?ink*coat:vec3(0.));
   glow=mix(glow,mix(primaryTone.a==6.?first:vec3(0.),trimTone.a==6.?second:vec3(0.),trimWeight),coverage);
   totalEmissiveRadiance+=glow*.075;
   // Resolve overlapping masks once. A matching part and receiver should
   // have identical saturation and never tint each other across a seam.
   // Use luminance for relief on solid colors, carbon and wood. The
   // original olive polymer otherwise shows through dark custom stocks.
   float solid=1.-step(4.5,bodyTone.a);
   float solidPart=1.-mix(step(4.5,primaryTone.a),step(4.5,trimTone.a),trimWeight);
   vec3 undercoat=mix(surface*.27,vec3(value*.095),solid);
   vec3 underPart=mix(surface*.27,vec3(value*.095),solidPart);
   vec3 basePaint=mix(surface,ink*detail+undercoat,coat*mix(.82,.98,solid));
   vec3 partPaint=mix(surface,tone*detail+underPart,mix(.82,.98,solidPart));
   diffuseColor.rgb=mix(basePaint,partPaint,coverage);
   coat=max(coat,coverage);
   diffuseColor.rgb=mix(diffuseColor.rgb,pigment*relief,polish);
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,mix(.68-shine,.29,polish),coat);`).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    metalnessFactor=mix(metalnessFactor,mix(max(shine,0.),.65,polish),coat);`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    // Broad studio reflections keep polished edges readable in the unlit
    // environment map fallback. Highlights follow the camera as it rotates.
    if(polish>0.){
     vec3 eye=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
     vec3 r=reflect(-eye,normal);
     float h=dot(r,normalize(vec3(.29,.88,.37)));
     float sky=smoothstep(-.22,.66,h);
     float band=exp(-20.*(h-.48)*(h-.48));
     float bounce=exp(-27.*(h+.52)*(h+.52));
     float rim=pow(1.-clamp(abs(dot(normal,eye)),0.,1.),3.);
     totalEmissiveRadiance+=polish*(pigment*relief*(.093+.12*sky+.23*band+.09*bounce)+
        mix(pigment,vec3(1.),.6)*(.21*rim+.13*band));
    }`)
 }
 return {material,slots}
}
// Only dedicated glove meshes use these materials. Fingers and sleeves
// are separate draw calls, even on the split first-person hand atlas.
const gloveTextures=new Set(['71641','ecd4c','99849','e28da','f5f87'])
const gloveState=new WeakMap()
export function dressGloves(group,id=0,model=0){
 const key=model*32+id
 if(gloveState.get(group)===key)return
 gloveState.set(group,key)
 for(const part of group.children){
  if(!part.isSkinnedMesh||!gloveTextures.has(part.userData.texture?.slice(0,5)))continue
  if(!original.has(part))original.set(part,part.material)
  const g=part.geometry
  if(!g.attributes.coating)g.setAttribute('coating',new T.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(1),1))
  part.material=tinted(part,original.get(part),finishes[id]?id:0,0,0)
 }
}
export function paint(group,index=0){
 if(!group||applied.get(group)===index)return
 if(!validStyle(index))index=0
 const [body,primary,trim,barrel=0,silencer=0,guard=0]=unpackStyle(index)
 for(const part of group.children){
  if(!part.material?.map||(!index&&!original.has(part)))continue
  const flags=addMask(part)
  if(!flags)continue
  if(!original.has(part))original.set(part,part.material)
  const frame=/^(3b9bf|fe20b)/.test(part.userData.texture)
  const ids=[flags&1?body:0,flags&2?(frame?primary||trim:primary):0,flags&4&&!frame?trim:0]
  if(flags&56){
   // A new slot left on Default follows its former parent on this shell.
   const parents=part.geometry.userData.paintParents
   const extras=[barrel,silencer,guard]
   for(let i=0;i<3;i++){
    const parent=(parents>>(2*i))&3
    const fallback=parent===2?primary:parent===1?body:0
    ids.push(flags&(8<<i)?extras[i]||fallback:0)
   }
  }
  part.material=tinted(part,original.get(part),...ids)
 }
 applied.set(group,index)
}

// Dropped weapons are short-lived. Only dispose their private variants,
// since the original materials and geometries belong to the model library.
export function releasePaint(group){
 for(const part of group.children){
  variants.get(part)?.material.dispose()
  variants.delete(part)
 }
}
