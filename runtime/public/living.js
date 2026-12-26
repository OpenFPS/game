// A shared angle keeps every copy in phase. All scrolls repeat at 60 s.
export const phase={value:0}
export function advanceFinish(now,enabled){
 phase.value=enabled?(now%60000)*Math.PI/30000:0
}

// Coordinates are bind-space inches. Analytic waves use all three axes,
// so the contours wrap continuously from the sides over the top.
export const livingInk=`
 uniform float phase;

 uniform sampler2D cloudMap;

 vec3 finishInk(vec3 p,int effect){
  float x=p.y+.32*p.x;
  float y=p.z+.68*p.x;
  if(effect==1){
   // Aurora: drifting ribbons with a narrow mint crest.
   float a=.83*y+.86*sin(.61*x+phase*4.)+.42*sin(1.26*x-phase*3.+.5*y);
   float f=.5+.5*cos(2.5*a+phase*5.);
   float hue=.5+.5*sin(x*.51+phase*3.+y*.77);
   vec3 bed=mix(vec3(.014,.012,.079),vec3(.128,.027,.37),hue);
   vec3 glow=mix(vec3(.01,.26,.94),vec3(.022,.91,.58),hue);
   return mix(bed,glow,f*f)+vec3(.31,.52,.46)*smoothstep(.94,1.,f);
  }
  if(effect==2){
   // Solar flare: two counter-moving layers of the supplied fire cloud.
   vec2 uv=vec2(x,y)*.155;
   float t=phase/6.2831853;
   float n=texture2D(cloudMap,uv+vec2(t*3.,-t*2.)).r;
   float m=texture2D(cloudMap,uv*1.54+vec2(.43-t*2.,.26-t*4.)).r;
   float heat=min(1.,max(n,m*.85)+.29*m*n);
   vec3 ash=mix(vec3(.023,.009,.033),vec3(.47,.018,.009),smoothstep(.03,.4,heat));
   return mix(ash,vec3(1.18,.21,.009),smoothstep(.31,.72,heat))
         +vec3(.36,.68,.32)*smoothstep(.65,.99,heat);
  }
  if(effect==3){
   // Pulse: alternating blue and pink contour lines on midnight lacquer.
   float wave=2.36*y+.23*x+.94*sin(.89*x+phase*5.)+.65*sin(.61*y-.4*x+phase*3.);
   float v=sin(wave+phase*6.);
   float width=max(.035,fwidth(wave));
   float line=1.-smoothstep(.04,.11+width,abs(v));
   float bloom=1.-smoothstep(.08,.64,abs(v));
   vec3 neon=mix(vec3(.01,.42,1.),vec3(.98,.015,.41),.5+.5*cos(wave+phase*6.));
   return vec3(.031,.011,.088)+neon*(bloom*.55+line*.79)*(1.-.7*smoothstep(.45,1.9,width))+vec3(.34)*line*(1.-smoothstep(.28,1.,width));
  }
  if(effect==5){
   // Refracted light drifting across a deep blue surface.
   vec2 uv=vec2(.82*x,.96*y);
   uv+=.44*sin(uv.yx*1.35+vec2(3.,-4.)*phase);
   float v=sin(uv.x*2.2+phase*4.)+sin(uv.y*2.7-phase*3.);
   float ray=1.-smoothstep(.04,.24+fwidth(v),abs(v));
   float pool=.5+.5*cos(uv.y+uv.x-phase*3.);
   return mix(vec3(.004,.022,.12),vec3(.009,.29,.85),pool)+ray*vec3(.48,.85,1.)*(1.-smoothstep(.33,1.4,fwidth(v)));
  }
  if(effect==6){
   // Iridescent bands that travel along the length of the receiver.
   float t=.85*x+.74*y+1.23*sin(.5*x-.62*y+phase*3.)-phase*4.;
   vec3 hue=.5+.5*cos(vec3(0.,2.1,4.2)+t);
   return vec3(.045,.006,.09)+hue*hue*vec3(.81,.44,.95)+.17*pow(.5+.5*sin(4.*t),8.);
  }
  if(effect==7){
   vec2 uv=vec2(x+.46*y,y-.46*x)*.92;
   vec2 edge=abs(fract(uv)-.5);
   float width=max(fwidth(uv.x),fwidth(uv.y));
   float track=smoothstep(.43-width,.48,max(edge.x,edge.y));
   float scan=pow(.5+.5*cos(1.12*uv.x+.65*uv.y-phase*8.),6.);
   return vec3(.014,.037,.019)+vec3(.42,1.,.036)*(.14*scan+track*(.36+.85*scan)*(1.-smoothstep(.12,.55,width)));
  }
  if(effect==8){
   vec2 uv=vec2(x,y)*.13;
   float dust=texture2D(cloudMap,uv+vec2(.13*sin(phase*3.),.16*cos(phase*2.))).r;
   float arc=.5+.5*sin(1.44*y+.82*x+4.*dust+phase*4.);
   vec3 gas=mix(vec3(.025,.002,.069),vec3(.52,.023,.26),arc);
   float flare=pow(clamp(dust*.64+arc*.59,0.,1.),4.);
   return gas+flare*vec3(1.28,.58,.16)+vec3(.68,.78,1.)*smoothstep(.84,1.,flare);
  }
  // Eclipse: a moving gold caustic over marbled charcoal.
  float vein=sin(.76*x+.84*y+1.12*sin(y*1.3+phase*2.)+.64*sin(x*1.37-phase*3.));
  float span=fwidth(vein);
  float rim=(1.-smoothstep(.015,.11+span,abs(vein-.43)))*(1.-smoothstep(.18,.7,span));
  float light=.5+.5*sin(4.*vein+.55*x+phase*5.);
  vec3 stone=mix(vec3(.009,.014,.022),vec3(.14,.105,.085),light*light);
  vec3 gold=mix(vec3(.36,.096,.009),vec3(1.17,.76,.22),light);
  return mix(stone,gold,smoothstep(.41,.56,vein))+vec3(.96,.7,.34)*rim;
 }
`
