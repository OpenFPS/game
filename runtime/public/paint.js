import * as T from './three.module.min.js'

import {manifest} from './payload.js'
import {phase,livingInk} from './living.js'
import {finishes,unpackParts,validStyle,sizes,turns} from './collection.js'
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
// [Y, Z, offset] defines the signed distance to the seam, which has a pinstripe on stocks.
const seams={
 // Under the trigger guard and up to the web of the hand, so that the guard stays with the frame.
 'caeff':[.35,-1,2.915],'10ed6':[.35,-1,.935],
 'cf443':[.35,-1,1.26],
 '22895':[.35,-1,2.81],'cff76':[.35,-1,4.463],'d77ea':[.35,-1,2.9],'f38c1':[.35,-1,3.525],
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
 '4a77d/view':[5.55,-19.4,-4.9],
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
 [0x07506f,0x69eeea,0x1296b0,0xe6f3d4,12],
 [0x231d25,0xb62018,0xf86b25,0xffca73,9],
 [0x211731,0x844cc5,0xcf96fe,0x57319e,7],
 [0x37281b,0xa35e18,0xfac354,0xffeb9a,5],
 [0x163858,0x91dcff,0xf1fafc,0x227398,3.2],
 [0x102923,0x58b996,0xb77949,0xb2f4bc,6.8],
 [0x240d20,0x821845,0xf34768,0xffb4a5,4.8],
 [0xe4edfa,0x144377,0x4078c2,0xffc269,5.2],
 [0x16101e,0x661317,0xff5512,0xffed92,3.7],
 // Drawn in the shader, from darkest to lightest.
 [0x23291f,0x4b573a,0x87906a,0xc3c2a0,1],
 [0x1c1512,0xe07d16,0xf4a53a,0x3a1f10,1],
 [0x10252b,0x1c4a50,0x57d3c5,0xd9fff4,1]
]
// Coarse sprayed coating as a normal map that tiles every six inches: red and green hold the slope,
// blue the height. It is made here, so there is no file to download. Far away its mipmaps average flat.
function coatingGrain(){
 const n=256,height=new Float32Array(n*n),data=new Uint8Array(n*n*4)
 let seed=7
 const random=()=>(seed=Math.imul(seed,48271)%2147483647,(seed>>>0)%65536/65536)
 // Smooth noise that wraps: lumps, then pebbles, then grit.
 for(const [cells,size] of [[20,.3],[52,.42],[110,.28]]){
  const knots=Float32Array.from({length:cells*cells},random),ease=t=>t*t*(3-2*t)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const u=x*cells/n,v=y*cells/n,i=Math.floor(u),j=Math.floor(v),a=ease(u-i),b=ease(v-j)
   const at=(i,j)=>knots[j%cells*cells+i%cells]
   height[y*n+x]+=size*((at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b)
  }
 }
 const byte=v=>Math.max(0,Math.min(255,Math.round(v*255)))
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const at=(x,y)=>height[(y+n)%n*n+(x+n)%n],k=4*(y*n+x)
  data[k]=byte(.5+1.5*(at(x+1,y)-at(x-1,y)));data[k+1]=byte(.5+1.5*(at(x,y+1)-at(x,y-1)))
  data[k+2]=byte(at(x,y));data[k+3]=255
 }
 const map=new T.DataTexture(data,n,n)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
 map.generateMipmaps=true;map.needsUpdate=true
 return map
}
const grain=coatingGrain()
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
  spec:new T.Vector4(p?1/p[4]:0,f.print>10?f.print:f.effect||0,gloss,id),
  colors:(p||palettes[2]).slice(0,4).map(c=>new T.Color(c)),
  map:((f.print||1)-1)%5
 }
})
// Size and rotation of a texture, as one vector to multiply a coordinate with.
const placed=new Map()
function placement({size,turn}){
 const key=size*turns+turn
 if(!placed.has(key))placed.set(key,new T.Vector2(1,0).rotateAround(new T.Vector2(),turn/turns*Math.PI*2).divideScalar(sizes[size]))
 return placed.get(key)
}
const bare={id:0,size:0,turn:0}
function tinted(part,base,near,...parts){
 if(!parts.some(p=>p.id))return base
 let variant=variants.get(part)
 if(!variant){
  variant=makeVariant(part,base,near)
  variants.set(part,variant)
 }
 parts.forEach((p,i)=>{
  const r=recipes[p.id],slot=variant.slots[i]
  slot.tone.value=r.tone;slot.spec.value=r.spec;slot.turn.value=placement(p)
  slot.colors.value=r.colors;slot.mask.value=patterns[r.map]
 })
 return variant.material
}
function makeVariant(part,base,near){
 const texture=part.userData.texture.slice(0,5),blade=texture==='0af73'
 const fabric=gloveTextures.has(texture)
 const extended=!!(part.geometry.userData.paintFlags&56)
 // A blade is ground steel and stays smooth, and so does the leather of gloves.
 const raised=near&&!blade&&!fabric
 const slots=Array.from({length:extended?6:3},()=>({tone:{},spec:{},turn:{},colors:{},mask:{}}))
 const material=base.clone()
 const seam=seams[texture]||(texture==='f25e7'?(part.isSkinnedMesh?[1,.2,-5.8]:[1,.2,-5]):null)
 const aug=texture==='2e159'||texture==='62692'
 const mode=blade?3:aug?4:seam?(seam[1]===-1?2:1):0
 material.customProgramCacheKey=()=>(fabric?'glove52':blade?'blade52':extended?'components52':'shell52')+(raised?'raised':'')
 material.onBeforeCompile=shader=>{
  const u=shader.uniforms
  slots.forEach((slot,i)=>{for(const key in slot)u[key+i]=slot[key]})
  u.division={value:new T.Vector4(...(seam||[0,0,0]),mode)}
  u.registration={value:new T.Vector3(...(part.isSkinnedMesh&&offsets[texture]||[0,0,0]))}
  u.optic={value:new T.Vector3(...(part.isSkinnedMesh&&optics[texture+'/view']||optics[texture]||[1000,0,0]))}
  u.phase=phase;u.cloudMap={value:cloud};if(raised)u.grainMap={value:grain}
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
   uniform sampler2D grainMap;
   // Set by pigmentAt: how far the pattern stands out, in inches, and how coarse its coating is.
   float rise,grit;
   ${slots.map((_,i)=>`uniform vec4 tone${i},spec${i};
   uniform vec2 turn${i};
   uniform vec3 colors${i}[4];
   uniform sampler2D mask${i};`).join('\n')}
   // Both sides of a gun and its top share one surface, in inches. The knife's texture is laid out
   // evenly, so there it is the place on that, along and across the blade.
   vec3 surfaceAt(vec2 at){
    return ${blade?"vec3(0.,at.y*15.,(at.x>.57?abs(at.x-.789):at.x)*15.)":'vBind'};
   }
   float woodAt(vec2 uv){
    float footprint=length(fwidth(uv));
    float bend=.18*sin(.83*uv.x+uv.y)+.055*sin(2.1*uv.x-1.6*uv.y);
    float rings=uv.y+bend+.12*sin(3.*uv.y+.35*uv.x);
    float coarse=sin(10.*rings+.63*sin(uv.x*1.6));
    float fine=sin(37.*rings+1.7*coarse);
    // The finest lines are only cut in where they are several pixels wide. Thinner ones would break into dots.
    rise=.015*coarse*(1.-smoothstep(.05,.12,footprint))+.0075*fine*(1.-smoothstep(.007,.018,footprint));
    return 1.+.21*coarse*(1.-smoothstep(.07,.23,footprint))
          +.12*fine*(1.-smoothstep(.025,.068,footprint));
   }
   float weaveAt(vec2 uv){
    // Two offset diagonal tows with fine, distance-filtered highlights.
    float footprint=length(fwidth(uv));
    vec2 fiber=vec2(uv.x+.72*uv.y,uv.y-.72*uv.x);
    float braid=sin(21.*fiber.x+.72*sin(11.*fiber.y));
    rise=.0105*braid*(1.-smoothstep(.016,.045,footprint));
    return 1.38+.48*braid*(1.-smoothstep(.035,.12,footprint))
         +.23*sin(65.*fiber.x)*(1.-smoothstep(.014,.04,footprint));
   }
   vec3 drawnAt(vec2 uv,int kind,vec3 colors[4]){
    float footprint=length(fwidth(uv));
    if(kind==11){
     // Square pixels in patches of two sizes. Far away only the large patches are left.
     vec2 cell=floor(uv*3.4),block=floor(uv*1.7);
     // Each pixel is a small plate with a beveled edge.
     vec2 rim=min(fract(uv*3.4),1.-fract(uv*3.4));
     rise=.014*smoothstep(0.,.16,min(rim.x,rim.y))*(1.-smoothstep(.04,.13,footprint));
     float n=.62*mist(block*.42+3.)+.38*mist(cell*.9+17.)*(1.-smoothstep(.12,.4,footprint))+.19*smoothstep(.12,.4,footprint);
     return n<.4?colors[0]:n<.52?colors[1]:n<.63?colors[2]:colors[3];
    }
    if(kind==12){
     // Torn stripes that thin out into points.
     float bend=.75*sin(uv.y*.9+.6*sin(uv.x*.35))+1.1*mist(uv*vec2(.55,1.3));
     float wave=sin((uv.x+bend)*2.3),taper=.95*mist(vec2(floor((uv.x+bend)*.366)*7.3,uv.y*.75))-.28;
     float edge=max(.03,fwidth(wave));
     vec3 coat=mix(colors[1],colors[2],mist(uv*.5+9.));
     rise=.03*smoothstep(-.14,.14,wave-taper)*(1.-smoothstep(.1,.3,fwidth(wave)));
     return mix(coat,mix(colors[0],colors[3],.35*mist(uv*3.)),smoothstep(taper-edge,taper+edge,wave));
    }
    // Contour lines, every fourth one heavier.
    float height=9.*(.68*mist(uv*.34)+.32*mist(uv*.83+5.));
    float width=max(fwidth(height),.02);
    float line=1.-smoothstep(width*.6,width*1.6,abs(fract(height)-.5)-.028);
    // The lines are cut into the surface.
    rise=.011*smoothstep(.02,.12,abs(fract(height)-.5))*(1.-smoothstep(.08,.25,width));
    float heavy=step(3.,mod(floor(height),4.));
    vec3 ground=mix(colors[0],colors[1],height/9.);
    return mix(ground,mix(colors[2],colors[3],heavy),line*(.62+.38*heavy)*(1.-smoothstep(.35,1.1,width)));
   }
   vec3 pigmentAt(vec4 tone,vec4 spec,vec2 turn,sampler2D tex,vec3 colors[4],vec3 w,vec2 at){
    vec3 spot=surfaceAt(at);
    rise=grit=0.;
    if(tone.a==6.)return finishInk(spin(vec2(spot.y+.32*spot.x,spot.z+.68*spot.x),turn),int(spec.y));
    vec2 uv=spin(vec2(spot.y+.43*spot.x,spot.z+.71*spot.x),turn);
    // A pattern made smaller is also shallower, so its slopes stay the same.
    float depth=1./max(length(turn),.001);
    if(tone.a==4.){float wood=woodAt(uv);rise*=depth;grit=.35;return tone.rgb*wood;}
    if(tone.a==3.){float weave=weaveAt(uv);rise*=depth;grit=.2;return tone.rgb*weave;}
    if(tone.a!=5.)return tone.rgb;
    grit=1.;
    if(spec.y>10.){vec3 drawn=drawnAt(uv,int(spec.y),colors);rise*=depth;return drawn;}
    vec2 t=turn*spec.x;
    vec3 layers;
    ${blade?'layers=texture2D(tex,spin(spot.yz,t)).rgb;':
     'layers=texture2D(tex,spin(spot.yz,t)).rgb*w.x+texture2D(tex,spin(spot.xz,t)).rgb*w.y+texture2D(tex,spin(spot.yx,t)).rgb*w.z;'}
    // The second print family combines the masks with bind-space detail.
    if(spec.w>=21.){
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
    rise=.03*depth*dot(layers,vec3(.5,.3,.2));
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
   ${blade?`
   // Only the thin ground edge and the points of the teeth stay bare steel. The factory's drip marks
   // are warmer than the steel around them, so they can be taken out of the shading underneath.
   else coat*=1.-smoothstep(.46,.55,value);
   if(vCoat.x>.5){
    float drip=smoothstep(.0,.035,diffuseColor.r-diffuseColor.b)*coat;
    value=mix(value,.034,drip);
    detail=mix(clamp(sqrt(value)*2.32+.4,.4,1.24),.86,drip);
   }`:'else if(bodyTone.a!=2.)coat*=1.-smoothstep(.55,.95,value);'}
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
    a*=1.-split;
    b*=split;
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
   vec3 w=${fabric?'vec3(1.,0.,0.)':'normalize(cross(dFdx(vBind),dFdy(vBind)))'};
   w*=w;w*=w;
   w/=max(dot(w,vec3(1.)),.00001);
   vec2 bodyTurn=turn0;
   vec3 ink=pigmentAt(bodyTone,spec0,turn0,mask0,colors0,w,vMapUv);
   ${extended?[3,4,5].map(i=>`if(vPart==${i+5}.){bodyTurn=turn${i};ink=pigmentAt(bodyTone,spec${i},turn${i},mask${i},colors${i},w,vMapUv);}`).join('\n   '):''}
   vec2 inkForm=vec2(rise,grit);
   // Parts that look the same share one lookup.
   vec3 first=spec1.w==bodySpec.w&&turn1==bodyTurn?ink:pigmentAt(primaryTone,spec1,turn1,mask1,colors1,w,vMapUv);
   vec2 firstForm=vec2(rise,grit);
   vec3 second=spec2.w==spec1.w&&turn2==turn1?first:spec2.w==bodySpec.w&&turn2==bodyTurn?ink:pigmentAt(trimTone,spec2,turn2,mask2,colors2,w,vMapUv);
   vec2 secondForm=spec2.w==spec1.w&&turn2==turn1?firstForm:spec2.w==bodySpec.w&&turn2==bodyTurn?inkForm:vec2(rise,grit);
   vec2 form=mix(inkForm*coat,mix(firstForm,secondForm,trimWeight),coverage);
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
   // Use luminance for relief. Original wood and olive polymer would
   // otherwise show through dark custom stocks.
   float solid=1.-step(4.5,bodyTone.a);
   float solidPart=1.-mix(step(4.5,primaryTone.a),step(4.5,trimTone.a),trimWeight);
   vec3 undercoat=vec3(value*mix(.13,.095,solid));
   vec3 underPart=vec3(value*mix(.13,.095,solidPart));
   vec3 basePaint=mix(surface,ink*detail+undercoat,coat*mix(.95,.98,solid));
   vec3 partPaint=mix(surface,tone*detail+underPart,mix(.95,.98,solidPart));
   diffuseColor.rgb=mix(basePaint,partPaint,coverage);
   coat=max(coat,coverage);
   diffuseColor.rgb=mix(diffuseColor.rgb,pigment*relief,polish);
   ${raised?`// The grain lies on the same sheared plane as the prints, so one lookup covers sides and top.
   vec3 place=surfaceAt(vMapUv);
   vec3 rough=vec3(0.),bx=dFdx(place),by=dFdy(place);
   // Too fine to see once a pixel covers a tenth of an inch, so a phone's small preview skips all of it.
   float across=dot(bx,bx)+dot(by,by),close=form.y*(1.-smoothstep(.006,.02,across));
   if(close>0.){
    mat3x2 sheet=mat3x2(.43,.71,1.,0.,0.,1.);
    rough=textureGrad(grainMap,sheet*place/6.,sheet*bx/6.,sheet*by/6.).rgb-.5;
    // Paint wears thin on the high spots and gathers in the low ones.
    diffuseColor.rgb*=1.+.5*close*rough.b;
   }`:''}
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,mix(.68-shine,.29,polish),coat);`).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    metalnessFactor=mix(metalnessFactor,mix(max(shine,0.),.65,polish),coat);`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    ${raised?`// Slopes on the surface, seen from the camera. Lengths are compared, so any model scale works.
    vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
    vec2 rising=vec2(dFdx(form.x),dFdy(form.x));
    if(close>0.){
     float scale=sqrt((dot(px,px)+dot(py,py))/max(across,1e-9));
     vec2 cut=.7*close*rough.rg;
     vec3 lean=vec3(.43*cut.x+.71*cut.y,cut);
     vec2 climb=scale*(vec2(dot(lean,bx),dot(lean,by))+rising);
     vec3 r1=cross(py,normal),r2=cross(normal,px);
     float area=dot(px,r1)*faceDirection;
     vec3 slope=sign(area)*(climb.x*r1+climb.y*r2)/max(abs(area),1e-9);
     // Steep steps would sparkle.
     slope*=min(1.,close/max(form.y,.001))*min(1.,.75/max(length(slope),1e-4));
     normal=normalize(normal-slope);
    }`:''}
    // Broad studio reflections keep polished edges readable in the unlit
    // environment map fallback. Highlights follow the camera as it rotates.
    float satin=${blade?'coat*(1.-polish)*.8':'0.'};
    if(polish+satin>0.){
     vec3 eye=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
     vec3 r=reflect(-eye,normal);
     float h=dot(r,normalize(vec3(.29,.88,.37)));
     float sky=smoothstep(-.22,.66,h);
     float band=exp(-20.*(h-.48)*(h-.48));
     float bounce=exp(-27.*(h+.52)*(h+.52));
     float rim=pow(1.-clamp(abs(dot(normal,eye)),0.,1.),3.);
     // The blade is anodized steel, so its flats catch the light in one long streak.
     totalEmissiveRadiance+=satin*(pigment*(.05+.16*sky+.42*band)+vec3(.012*sky+.05*band+.05*rim));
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
 const key=model*64+id
 if(gloveState.get(group)===key)return
 gloveState.set(group,key)
 for(const part of group.children){
  if(!part.isSkinnedMesh||!gloveTextures.has(part.userData.texture?.slice(0,5)))continue
  if(!original.has(part))original.set(part,part.material)
  const g=part.geometry
  if(!g.attributes.coating)g.setAttribute('coating',new T.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(1),1))
  part.material=tinted(part,original.get(part),false,{...bare,id:finishes[id]?id:0},bare,bare)
 }
}
// near: seen up close, in the hands or the loadout. Only there does the pattern stand out from the surface.
export function paint(group,index=0,near=false){
 if(!group||applied.get(group)===index)return
 if(!validStyle(index))index=0
 const [body,primary,trim,...extras]=unpackParts(index),either=(a,b)=>a.id?a:b
 for(const part of group.children){
  if(!part.material?.map||(!index&&!original.has(part)))continue
  const flags=addMask(part)
  if(!flags)continue
  if(!original.has(part))original.set(part,part.material)
  const frame=/^(3b9bf|fe20b)/.test(part.userData.texture)
  const parts=[flags&1?body:bare,flags&2?(frame?either(primary,trim):primary):bare,flags&4&&!frame?trim:bare]
  if(flags&56){
   // A new slot left on Default follows its former parent on this shell.
   const parents=part.geometry.userData.paintParents
   for(let i=0;i<3;i++){
    const parent=(parents>>(2*i))&3
    const fallback=parent===2?primary:parent===1?body:bare
    parts.push(flags&(8<<i)?either(extras[i],fallback):bare)
   }
  }
  part.material=tinted(part,original.get(part),near,...parts)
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
