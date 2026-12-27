import * as T from './three.module.min.js'

// Looking through a scope. The zoomed picture fills the glass at full size and stays untouched in
// the middle. Around the tube is what the other eye sees: the same place without zoom, dark and out
// of focus. It is drawn small, and left out where that would cost too much.
const reticles={awp:1,scout:2,g3sg1:3,sg550:4,aug:5,sg552:6}
const wide=new T.PerspectiveCamera(74,1,4,10000)
const corner=new T.Vector2(),full=new T.Vector2()
export function createScope(renderer,fov){
 const uniforms={around:{value:null},seen:{value:0},aspect:{value:1},pixel:{value:.002},kind:{value:1},open:{value:0},lean:{value:new T.Vector2()}}
 const lens=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,transparent:true,premultipliedAlpha:true,depthTest:false,depthWrite:false,
  blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
  vertexShader:'varying vec2 at;void main(){at=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`
  varying vec2 at;
  uniform sampler2D around;
  uniform float seen,aspect,pixel,open;
  uniform int kind;
  uniform vec2 lean;
  float stroke(float d,float w){return 1.-smoothstep(w,w+pixel,abs(d));}
  float span(float x,float from,float to){return step(from,x)*step(x,to);}
  void main(){
   // One unit is half of the shorter side of the screen.
   vec2 p=at*vec2(max(aspect,1.),max(1./aspect,1.));
   float r=length(p),rifle=step(5.,float(kind)),edge=mix(.965,.9,rifle)*open;
   vec2 way=p/max(r,.001);
   vec3 color;
   float cover;
   if(r>edge){
    // A machined ring, lit from the upper left, then the room around it.
    float ring=(r-edge)/.055,light=max(0.,dot(way,vec2(-.6,.8)));
    float bevel=exp(-60.*(ring-.3)*(ring-.3))+.5*exp(-90.*(ring-.85)*(ring-.85));
    vec3 metal=vec3(.018,.02,.023)+bevel*(.03+.42*light*light*light+.1*max(0.,-dot(way,vec2(-.6,.8))))*vec3(.92,.97,1.);
    vec3 room=vec3(.012,.014,.017);
    if(seen>.5){
     vec2 uv=at*.5+.5;
     vec3 sum=texture2D(around,uv).rgb;
     float n=1.;
     for(int i=0;i<16;i++){
      float a=float(i)*2.39996,d=sqrt(float(i)+.7)*mix(.0105,.0065,rifle);
      sum+=texture2D(around,uv+vec2(cos(a)*d/aspect,sin(a)*d)).rgb;n++;
     }
     room=sum/n*mix(.2,.5,rifle)*(.45+.55*smoothstep(.0,.35,r-edge-.05));
    }else if(rifle>.5){color=vec3(0.);room=color;}
    float solid=1.-smoothstep(.94,1.,ring);
    color=mix(room,metal,solid);
    cover=seen<.5&&rifle>.5?mix(.62,1.,solid):1.;
   }else{
    // The shadow at the rim slides across as the eye trails behind a turn.
    float near=length(p-lean*.11)/edge;
    float shade=smoothstep(.84,1.02,near);
    shade=max(shade*shade*.96,smoothstep(edge-.018,edge,r));
    float coat=smoothstep(.86,.97,r/edge)*(1.-smoothstep(.97,1.,r/edge));
    float turn=dot(way,vec2(-.6,.8));
    vec3 tint=mix(vec3(.42,.2,.95),vec3(.08,.75,.85),.5+.5*turn);
    float glint=smoothstep(.72,.8,r/edge)*(1.-smoothstep(.8,.94,r/edge))*pow(max(0.,turn),7.);
    color=tint*coat*.3*(.25+.75*abs(turn))+vec3(.8,.9,1.)*glint*.075;
    cover=shade;
    color*=1.-shade*.6;
    // Reticle. The lines are as thin as before, and the middle is always on the aim.
    vec2 q=abs(p);
    float thin=pixel*.55,far=edge,ink=0.,red=0.;
    float cross=max(stroke(p.x,thin),stroke(p.y,thin));
    if(kind==1)ink=max(cross,max(stroke(p.y,.0055)*step(.42,q.x),stroke(p.x,.0055)*step(.42,q.y)));
    if(kind==2){
     vec2 g=abs(fract(p/.1+.5)-.5)*.1;
     float dots=(1.-smoothstep(.007,.007+pixel,length(vec2(g.x,p.y))))*span(q.x,.05,.55)+(1.-smoothstep(.007,.007+pixel,length(vec2(g.y,p.x))))*span(q.y,.05,.55);
     ink=max(cross,dots);
    }
    if(kind==3)ink=max(max(cross,stroke(r-.17,thin)),max(stroke(p.y,.009)*step(.36,q.x),stroke(p.x,.009)*step(p.y,-.36)));
    if(kind==4){
     vec2 g=abs(fract(p/.08+.5)-.5)*.08;
     vec2 fifth=mod(floor(q/.08+.5),5.);
     float ticks=stroke(g.x,thin)*step(q.y,fifth.x<.5?.026:.013)*span(q.x,.04,.6)+stroke(g.y,thin)*step(q.x,fifth.y<.5?.026:.013)*span(q.y,.04,.6);
     ink=max(cross,ticks);
    }
    if(kind==5){
     ink=max(stroke(r-.085,.0045),max(stroke(p.y,thin)*step(.3,q.x),stroke(p.x,thin)*step(.3,q.y)));
     red=1.-smoothstep(.0065,.0065+pixel,r);
    }
    if(kind==6){
     // The tip of the arrow is the aim.
     float arrow=stroke(q.x*.82+p.y,.0085)*step(q.x,.052);
     ink=stroke(p.x,thin)*step(p.y,-.1);
     for(int i=1;i<4;i++)ink=max(ink,stroke(p.y+.1+.09*float(i),thin)*step(q.x,.062-.014*float(i)));
     ink=max(ink,stroke(p.y,thin)*step(.34,q.x));
     red=arrow;
    }
    ink*=.93;
    color=mix(color,vec3(.02),ink);cover=max(cover,ink);
    color=mix(color,vec3(1.,.13,.06),red);cover=max(cover,red);
   }
   gl_FragColor=vec4(color,cover);
  }`}))
 lens.frustumCulled=false
 const stage=new T.Scene(),eye=new T.Camera()
 stage.add(lens)
 let texture,since=0,turns=0,last=0,aim=[0,0]
 return {
  ready:()=>renderer.compileAsync(stage,eye),
  // Call before the scenery is culled. Returns the camera that sees the most this frame.
  begin(code,camera,surroundings,now,yaw,pitch){
   if(!reticles[code])return since=0,camera
   if(!since){since=now;uniforms.lean.value.set(0,0);aim=[yaw,pitch];last=now;turns=0;uniforms.seen.value=0}
   const dt=Math.min(.1,(now-last)/1000);last=now
   const lean=uniforms.lean.value,clamp=v=>Math.max(-1,Math.min(1,v))
   if(dt>0){
    const ease=1-Math.exp(-dt*11),dx=Math.atan2(Math.sin(yaw-aim[0]),Math.cos(yaw-aim[0]))/dt,dy=(pitch-aim[1])/dt
    lean.x+=(clamp(dx*1.1)-lean.x)*ease;lean.y+=(clamp(-dy*1.1)-lean.y)*ease
   }
   aim=[yaw,pitch]
   // The tube comes up to the eye from outside the picture, so it never covers the target.
   uniforms.open.value=1+.3*Math.max(0,1-(now-since)/130)**2
   uniforms.kind.value=reticles[code]
   uniforms.aspect.value=camera.aspect
   if(!surroundings){uniforms.seen.value=0;return camera}
   wide.fov=fov;wide.aspect=camera.aspect;wide.updateProjectionMatrix()
   wide.position.copy(camera.position);wide.quaternion.copy(camera.quaternion);wide.updateMatrixWorld()
   return wide
  },
  // Every other frame is enough for what is out of focus.
  behind(scene,surroundings){
   if(!since||!surroundings||turns++&1)return
   renderer.getSize(full)
   const width=Math.min(320,Math.round(full.x/3)),height=Math.max(1,Math.round(width*full.y/full.x))
   if(texture?.image.width!==width||texture.image.height!==height){
    texture?.dispose()
    texture=new T.FramebufferTexture(width,height)
    texture.minFilter=texture.magFilter=T.LinearFilter
    uniforms.around.value=texture
   }
   renderer.setViewport(0,0,width,height);renderer.setScissor(0,0,width,height);renderer.setScissorTest(true)
   renderer.clear();renderer.render(scene,wide)
   renderer.copyFramebufferToTexture(texture,corner)
   renderer.setScissorTest(false);renderer.setViewport(0,0,full.x,full.y)
   uniforms.seen.value=1
  },
  front(){
   if(!since)return
   renderer.getSize(full)
   uniforms.pixel.value=2/Math.min(full.x,full.y)
   renderer.render(stage,eye)
  }
 }
}
