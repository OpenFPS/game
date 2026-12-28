// The sky of a map without pictures of one: two colors, with clouds that drift slowly in the wind.
import * as T from './three.module.min.js'
const SIDE=256
// Soft noise that repeats without a seam. The same everywhere, as it takes no random numbers.
export function billows(side=SIDE){
 const out=new Uint8Array(side*side),sum=new Float32Array(side*side)
 const at=(x,y,n,k)=>{let h=Math.imul(x%n+(y%n)*n+k*7919+1,0x9e3779b1);h=Math.imul(h^h>>>15,0x85ebca6b);return ((h^h>>>13)>>>0)/2**32}
 const ease=t=>t*t*(3-2*t)
 for(let n=4,k=0,size=.5;n<side;n*=2,k++,size*=.52)for(let y=0;y<side;y++){
  const v=y*n/side,b=v|0,q=ease(v-b)
  for(let x=0;x<side;x++){
   const u=x*n/side,a=u|0,p=ease(u-a)
   const top=at(a,b,n,k)*(1-p)+at(a+1,b,n,k)*p,low=at(a,b+1,n,k)*(1-p)+at(a+1,b+1,n,k)*p
   sum[y*side+x]+=size*(top*(1-q)+low*q)
  }
 }
 let least=Infinity,most=-Infinity
 for(const s of sum){least=Math.min(least,s);most=Math.max(most,s)}
 for(let i=0;i<out.length;i++)out[i]=Math.round(255*(sum[i]-least)/(most-least))
 return out
}
export function skyDome(map){
 const [low,high]=(map.skyColors??[[.99,.89,.73],[.27,.57,.81]]).map(c=>new T.Vector3(...c))
 const noise=new T.DataTexture(billows(),SIDE,SIDE,T.RedFormat)
 noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.magFilter=T.LinearFilter;noise.minFilter=T.LinearMipmapLinearFilter
 noise.generateMipmaps=true;noise.unpackAlignment=1;noise.needsUpdate=true
 const sun=new T.Vector3(...(map.sun??[0,0,1]))
 const material=new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  uniforms:{low:{value:low},high:{value:high},noise:{value:noise},wind:{value:0},sun:{value:sun},cover:{value:map.clouds??.5}},
  vertexShader:'varying vec3 way;void main(){way=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform vec3 low,high,sun;uniform sampler2D noise;uniform float wind,cover;varying vec3 way;
  // Broad shapes, with a finer layer that moves a little faster and frays their edges.
  float thick(vec2 p){
   float n=texture2D(noise,p*.17+vec2(wind,wind*.4)).r*.64+texture2D(noise,p*.61+vec2(wind*1.7,-wind*.3)).r*.36;
   return smoothstep(.72-.42*cover,1.02-.42*cover,n);
  }
  void main(){
   vec3 d=normalize(way);
   vec3 color=mix(low,high,pow(clamp(d.z+.035,0.,1.),.55));
   if(cover>0.&&d.z>0.){
    // A flat layer of cloud overhead, bent down a little towards the horizon, where it melts into the haze.
    vec2 p=d.xy/(d.z+.22);
    float here=thick(p),there=thick(p+sun.xy*.3);
    float glow=pow(max(0.,dot(d,normalize(sun))),12.);
    // Bright where the light comes in, grey where there is more cloud on the way to the sun.
    vec3 white=mix(vec3(.98,.985,1.),mix(low,vec3(.58,.64,.72),.75),clamp(there*.8+here*.3-.18,0.,1.));
    white+=glow*(1.-here)*.12;
    color=mix(color,min(white,vec3(1.)),here*.9*smoothstep(.02,.3,d.z));
   }
   gl_FragColor=vec4(color,1.);
  }`})
 const dome=new T.Mesh(new T.SphereGeometry(7000,32,16),material)
 // The broad clouds need twelve minutes to come round again.
 dome.userData.drift=now=>{material.uniforms.wind.value=now/72e4%1e3}
 return dome
}
