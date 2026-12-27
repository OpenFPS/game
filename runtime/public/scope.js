import * as T from './three.module.min.js'

// Looking through a scope. The zoomed picture fills the glass at full size and stays untouched in
// the middle. Around the tube is what the other eye sees: the same place without zoom, dark and out
// of focus. It is drawn small, and left out where that would cost too much.
const reticles={awp:1,scout:2,g3sg1:3,sg550:4,aug:5,sg552:6}
// The others a player can choose for all of them. `original` is the thin cross of the sniper rifles,
// and on the two rifles the player's own crosshair.
const chosen={original:8,dots:2,ticks:4,chevron:9,circle:10,dot:11,ring:12}
const rifles=['aug','sg552']
export const ownCrosshair=(code,style)=>rifles.includes(code)&&style.scope==='original'
const wide=new T.PerspectiveCamera(74,1,4,10000)
const narrow=new T.PerspectiveCamera(6,1,4,10000)
const corner=new T.Vector2(),full=new T.Vector2()
// The glass at the back of each scope on the first-person guns: bone, center and radius in the space
// the model is bound in, where the barrel points along -y and z is up.
const glasses={
 awp:[3,[-.01,-1.58,11.13],.635],scout:[3,[0,-5.55,10.75],.7],g3sg1:[3,[.02,-9.27,9.31],.955],
 sg550:[51,[-.02,7.17,14.95],.685],aug:[3,[-.1,3.24,6.41],.415],sg552:[55,[-.12,-3.45,7.29],.71]
}
const shared={seen:{value:null}}
let pane
// A pane for the glass of this gun, to add to its model.
export function eyepiece(code){
 if(!glasses[code])return
 const [bone,center,radius]=glasses[code]
 pane??=new T.ShaderMaterial({uniforms:shared,side:T.DoubleSide,
  vertexShader:'varying vec2 at;void main(){at=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`
  varying vec2 at;
  uniform sampler2D seen;
  void main(){
   float r=length(at),soft=fwidth(r);
   // Strongest in the middle. Toward the rim more and more is squeezed in, as in a thick lens,
   // and the picture gets softer.
   vec2 p=at*(.42+.2*r*r+.38*r*r*r*r*r*r);
   vec3 color=texture2D(seen,p*.5+.5).rgb*2.;
   vec2 blur=vec2(.004+.03*r*r*r,0.);
   color+=texture2D(seen,p*.5+.5+blur.xy).rgb+texture2D(seen,p*.5+.5-blur.xy).rgb+texture2D(seen,p*.5+.5+blur.yx).rgb+texture2D(seen,p*.5+.5-blur.yx).rgb;
   // Coated glass lets less light through, and the most in the middle.
   color*=(.74-.14*r*r)/6.;
   // The inside of the tube around the picture, and light on the curved glass.
   color*=1.-.97*smoothstep(.74,.95,r);
   float glint=exp(-90.*pow(length(at-vec2(.12,-.16))-.86,2.))*smoothstep(.25,1.,dot(at,vec2(-.6,.8)));
   color+=glint*.22+.02;
   gl_FragColor=vec4(color,1.);
   if(r>1.+soft)discard;
  }`})
 const mesh=new T.Mesh(new T.PlaneGeometry(2.1,2.1),pane)
 // Upright and the right way round for the eye behind it.
 mesh.userData={bone,level:new T.Quaternion(),place:new T.Matrix4().set(-radius,0,0,center[0], 0,0,radius,center[1], 0,radius,0,center[2], 0,0,0,1)}
 mesh.matrixAutoUpdate=false;mesh.frustumCulled=false;mesh.visible=false
 return mesh
}
// Sights without zoom: clear glass with a lit dot in it. `panes` are the parts of the first-person model made of
// glass, `lamps` the ones that only stood in for the light, and the dot sits in the pane closest to the eye.
// `world` is where it goes on the model that others see. Another gun with such a sight needs one more line here.
export const sights={
 p90:{bone:3,center:[0,-10.24,8.565],radius:.31,panes:[2],lamps:[4],world:{center:[.46,-10.9,8.62],radius:.36}}
}
let clear,lit
export const clearGlass=()=>clear??=new T.MeshStandardMaterial({color:0x9cc4c8,transparent:true,opacity:.2,roughness:.12,metalness:.3,side:T.DoubleSide,depthWrite:false})
// Its lens in a thin frame, for the model that others see and the armory shows.
export function reflex(code){
 const at=sights[code]?.world
 if(!at)return
 const lens=new T.Group(),{radius}=at,frame=new T.MeshStandardMaterial({color:0x17191b,roughness:.55,metalness:.45})
 const ring=new T.Mesh(new T.TorusGeometry(radius,.07,8,28),frame),foot=new T.Mesh(new T.BoxGeometry(radius*1.5,.12,.34),frame),pane=new T.Mesh(new T.CircleGeometry(radius,28),clearGlass()),dot=redDot(code)
 // Built facing the shooter behind it, who looks along -y.
 ring.rotation.x=pane.rotation.x=Math.PI/2;foot.rotation.x=Math.PI/2;foot.position.z=-radius-.06
 dot.matrix.copy(dot.userData.place).setPosition(0,.02,0);dot.frustumCulled=true
 lens.add(ring,foot,pane,dot);lens.position.set(...at.center)
 return lens
}
// The dot, facing the shooter, to add to the model of this gun.
export function redDot(code){
 if(!sights[code])return
 const {bone,center,radius}=sights[code]
 lit??=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,side:T.DoubleSide,
  vertexShader:'varying vec2 at;void main(){at=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`
  varying vec2 at;
  void main(){
   float r=length(at),soft=max(fwidth(r),.02);
   float core=1.-smoothstep(.15-soft,.15+soft,r),glow=.42*exp(-r*r*16.);
   // A faint sheen of the coating along the upper rim.
   float sheen=.10*exp(-70.*pow(r-.86,2.))*smoothstep(.2,1.,dot(at,vec2(-.6,.8)));
   gl_FragColor=vec4(vec3(1.,.09,.05)*(core+glow)+vec3(.55,.75,1.)*sheen,core);
   if(r>1.)discard;
  }`})
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),lit)
 mesh.userData={bone,place:new T.Matrix4().set(-radius,0,0,center[0], 0,0,radius,center[1], 0,radius,0,center[2], 0,0,0,1)}
 mesh.matrixAutoUpdate=false;mesh.frustumCulled=false;mesh.renderOrder=2
 return mesh
}
export function createScope(renderer,fov,style){
 const uniforms={around:{value:null},seen:{value:0},aspect:{value:1},pixel:{value:.002},kind:{value:1},rifle:{value:0},tint:{value:new T.Color()},weight:{value:1},open:{value:0},lean:{value:new T.Vector2()}}
 const lens=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,transparent:true,premultipliedAlpha:true,depthTest:false,depthWrite:false,
  blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
  vertexShader:'varying vec2 at;void main(){at=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`
  varying vec2 at;
  uniform sampler2D around;
  uniform float seen,aspect,pixel,open,rifle,weight;
  uniform vec3 tint;
  uniform int kind;
  uniform vec2 lean;
  float stroke(float d,float w){return 1.-smoothstep(w,w+pixel,abs(d));}
  float span(float x,float from,float to){return step(from,x)*step(x,to);}
  void main(){
   // One unit is half of the shorter side of the screen.
   vec2 p=at*vec2(max(aspect,1.),max(1./aspect,1.));
   float r=length(p),edge=mix(.965,.9,rifle)*open;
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
    float turn=dot(way,vec2(-.6,.8));
    float glint=smoothstep(.72,.8,r/edge)*(1.-smoothstep(.8,.94,r/edge))*pow(max(0.,turn),7.);
    color=vec3(glint*.07);
    cover=shade;
    color*=1.-shade*.6;
    // Reticle. The lines are as thin as before, and the middle is always on the aim.
    vec2 q=abs(p);
    float thin=pixel*.55*weight,far=edge,ink=0.,red=0.;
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
    if(kind==8)ink=cross;
    if(kind==9)ink=stroke(p.y+q.x,.0045+thin)*step(q.x,.075);
    if(kind==10)ink=max(stroke(r-.17,.001+thin),1.-smoothstep(.009+thin,.009+thin+pixel,r));
    if(kind==11)ink=1.-smoothstep(.005+thin,.005+thin+pixel,r);
    if(kind==12)ink=max(stroke(r-.085,.0025+thin),1.-smoothstep(.009+thin,.009+thin+pixel,r));
    ink*=.93;
    color=mix(color,tint,ink);cover=max(cover,ink);
    color=mix(color,vec3(1.,.13,.06),red);cover=max(cover,red);
   }
   gl_FragColor=vec4(color,cover);
  }`}))
 lens.frustumCulled=false
 const stage=new T.Scene(),eye=new T.Camera()
 stage.add(lens)
 let texture,since=0,turns=0,last=0,aim=[0,0]
 let small,looks=0,shown
 const placed=new T.Matrix4(),spun=new T.Quaternion(),spot=new T.Vector3(),size=new T.Vector3()
 // Draw what a camera sees into a corner of the screen and keep it as a texture.
 function capture(scene,eye,kept,width,height){
  if(kept?.image.width!==width||kept.image.height!==height){
   kept?.dispose()
   kept=new T.FramebufferTexture(width,height)
   kept.minFilter=kept.magFilter=T.LinearFilter
  }
  renderer.getSize(full)
  renderer.setViewport(0,0,width,height);renderer.setScissor(0,0,width,height);renderer.setScissorTest(true)
  renderer.clear();renderer.render(scene,eye)
  renderer.copyFramebufferToTexture(kept,corner)
  renderer.setScissorTest(false);renderer.setViewport(0,0,full.x,full.y)
  return kept
 }
 return {
  ready(){
   const pane=new T.Scene();pane.add(eyepiece('awp'));pane.children[0].visible=true
   return Promise.all([renderer.compileAsync(stage,eye),renderer.compileAsync(pane,eye)])
  },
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
   const {scope,scopeColor,scopeWidth}=style(),kind=chosen[scope]
   uniforms.kind.value=ownCrosshair(code,style())?0:kind||reticles[code]
   uniforms.rifle.value=+rifles.includes(code)
   uniforms.weight.value=kind&&Number(scopeWidth)||1
   // The colors on the screen are written as they are.
   if(kind)uniforms.tint.value.setStyle(scopeColor,T.LinearSRGBColorSpace)
   else uniforms.tint.value.setScalar(.02)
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
   uniforms.around.value=texture=capture(scene,wide,texture,width,height)
   uniforms.seen.value=1
  },
  // The live picture in the glass of the gun in hand. It looks where the gun points, so it swings
  // away during a reload. `view` is the camera for the hands.
  through(scene,camera,view,glass,allowed){
   if(shown&&shown!==glass)shown.visible=false
   shown=glass
   if(!glass)return
   if(!allowed)return glass.visible=false
   placed.multiplyMatrices(glass.parent.matrix,glass.matrix)
   placed.decompose(spot,spun,size)
   if(glass.visible&&looks++&1)return
   narrow.quaternion.copy(camera.quaternion).multiply(spun).multiply(glass.userData.level)
   narrow.position.copy(camera.position)
   // The middle is twice as large as without the scope.
   const apparent=size.x/Math.max(1,-spot.z)*Math.tan(camera.fov*Math.PI/360)/Math.tan(view.fov*Math.PI/360)
   narrow.fov=2*Math.atan(apparent/2/.42)*180/Math.PI
   narrow.updateProjectionMatrix();narrow.updateMatrixWorld()
   renderer.getSize(full)
   const width=Math.min(256,full.x,full.y)
   shared.seen.value=small=capture(scene,narrow,small,width,width)
   glass.visible=true
  },
  front(){
   if(!since)return
   renderer.getSize(full)
   uniforms.pixel.value=2/Math.min(full.x,full.y)
   renderer.render(stage,eye)
  }
 }
}
