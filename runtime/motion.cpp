// Player movement and collision for the game, compiled to motion.wasm.
// Units are map units (about an inch), seconds and radians.
#include <math.h>
#include <emscripten/emscripten.h>
#define API extern "C" EMSCRIPTEN_KEEPALIVE
struct Vec3 {
    float x=0,y=0,z=0;
    float operator[](int i)const{return i==0?x:i==1?y:z;}
    float &operator[](int i){return i==0?x:i==1?y:z;}
    Vec3 operator+(Vec3 b)const{return {x+b.x,y+b.y,z+b.z};}
    Vec3 operator-(Vec3 b)const{return {x-b.x,y-b.y,z-b.z};}
    Vec3 operator*(float f)const{return {x*f,y*f,z*f};}
};
static float dot(Vec3 a,Vec3 b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static float size(Vec3 a){return sqrtf(dot(a,a));}
#include "movement.inc"
static float data[1000000],state[16];
API float* buffer(){return data;}
API float* actor(){return state;}
static int end;
API void init(int n){end=n;}
// Clip a segment to each convex brush expanded by the player hull.
static Vec3 normal;
// A brush of this kind is a ladder: solid for players only, and what they last met was one.
static const float LADDER=131072;
static bool rungs=false;
API float hitNormal(int i){return normal[i];}
static inline Vec3 cross(Vec3 u, Vec3 v){
 return {u.y*v.z-u.z*v.y,u.z*v.x-u.x*v.z,u.x*v.y-u.y*v.x};
}
// Test displacement triangles with a two-sided segment intersection.
static void terrainHit(float* t,Vec3 o,Vec3 d,float& best){
 Vec3 a={t[3]-t[0],t[4]-t[1],t[5]-t[2]},b={t[6]-t[0],t[7]-t[1],t[8]-t[2]};
 Vec3 p=cross(d,b),r={o.x-t[0],o.y-t[1],o.z-t[2]};
 float det=dot(a,p);
 if(fabsf(det)<1e-6f)return;
 float u=dot(r,p)/det;
 if(u<0||u>1)return;
 Vec3 q=cross(r,a);
 float v=dot(d,q)/det;
 if(v<0||u+v>1)return;
 float f=dot(b,q)/det;
 if(f<=1e-6f||f>=best)return;
 Vec3 n=cross(a,b);
 normal=n*((det<0?-1.f:1.f)/size(n));best=f;rungs=false;
}
// Snow and sand banks too steep to stand on stop the player like a wall: whichever of the points all over
// their body goes in through the face first. What they can stand on is left to floorAt.
static void bankHit(float* t,Vec3 o,Vec3 d,float h,float r,float& best){
 const Vec3 a={t[3]-t[0],t[4]-t[1],t[5]-t[2]},b={t[6]-t[0],t[7]-t[1],t[8]-t[2]};
 Vec3 n=cross(a,b);
 const float l=size(n);
 if(l<.001f)return;
 n=n*((n.z<0?-1:1)/l);
 if(n.z>.65f||dot(d,n)>=0)return;
 for(int k=0;k<3;k++)for(int j=0;j<9;j++){
  const Vec3 at={o.x+(j%3-1)*r,o.y+(j/3-1)*r,o.z+h*k*.5f};
  const float gap=dot({at.x-t[0],at.y-t[1],at.z-t[2]},n);
  if(gap<-.03125f||gap+dot(d,n)>0)continue;
  float f=2;const Vec3 keep=normal;const bool was=rungs;
  terrainHit(t,at-n*fminf(gap,0),d,f);
  normal=keep;rungs=was;
  if(f>1)continue;
  f=fmaxf(0,f+.03125f/dot(d,n));
  if(f<best){best=f;normal=n;rungs=false;}
 }
}
// Set while a quarter of the player's base is swept, which still counts as a player.
static bool QUARTER=false;
static float worldTrace(float x,float y,float z,float dx,float dy,float dz,float h,float r){
 float best=1;
 rungs=false;
 const bool player=r==16||QUARTER;
 const float xmin=fminf(x,x+dx)-r,xmax=fmaxf(x,x+dx)+r;
 const float ymin=fminf(y,y+dy)-r,ymax=fmaxf(y,y+dy)+r;
 const float zmin=fminf(z,z+dz),zmax=fmaxf(z,z+dz)+h;
 // A long thin ray can also skip the bounds it passes beside, or that lie behind its nearest hit.
 const bool ray=r==0&&h==0&&dx*dx+dy*dy+dz*dz>96*96;
 const float ix=fabsf(dx)>1e-6f?1/dx:0,iy=fabsf(dy)>1e-6f?1/dy:0,iz=fabsf(dz)>1e-6f?1/dz:0;
 const float margin=.125f;
 // Skip whole subtrees whose bounds do not overlap the swept hull.
 for(int i=(int)data[0];i<end;){
  const float* node=data+i;
  if(xmax<node[0]||ymax<node[1]||zmax<node[2]||xmin>node[3]||ymin>node[4]||zmin>node[5]){
   i=(int)node[6];continue;
  }
  if(ray){
   float near=0,far=best;
   if(ix){const float a=(node[0]-margin-x)*ix,b=(node[3]+margin-x)*ix;near=fmaxf(near,fminf(a,b));far=fminf(far,fmaxf(a,b));}
   if(iy){const float a=(node[1]-margin-y)*iy,b=(node[4]+margin-y)*iy;near=fmaxf(near,fminf(a,b));far=fminf(far,fmaxf(a,b));}
   if(iz){const float a=(node[2]-margin-z)*iz,b=(node[5]+margin-z)*iz;near=fmaxf(near,fminf(a,b));far=fminf(far,fmaxf(a,b));}
   if(near>far){i=(int)node[6];continue;}
  }
  i+=8;
  int ref=(int)node[7];
  if(!ref)continue;
  if(ref<0){
   if(!player){
    terrainHit(data-ref,{x,y,z},{dx,dy,dz},best);
    if(r>0)for(int j=0;j<4;j++)
     terrainHit(data-ref,{x+(j&1?r:-r),y+(j&2?r:-r),z+(dz>0?h:0)},{dx,dy,dz},best);
   }else bankHit(data-ref,{x,y,z},{dx,dy,dz},h,r,best);
   continue;
  }
  float* b=data+ref;
  if(!player&&b[1]>0)continue;
  float* p=b+2;b=p+4*(int)b[0];
  float enter=-1,leave=best,near=-1e9f,into=0;Vec3 hit{},side{};
  for(;p<b;p+=4){
   float gap=x*p[0]+y*p[1]+z*p[2]-p[3]-r*(fabsf(p[0])+fabsf(p[1]))+h*fminf(p[2],0);
   float speed=dx*p[0]+dy*p[1]+dz*p[2];
   if(gap>=0&&gap+speed>=0){leave=-2;break;}
   if(player&&gap>near&&p[0]*p[0]+p[1]*p[1]+p[2]*p[2]>.5f){near=gap;into=speed;side={p[0],p[1],p[2]};}
   if(gap<0&&gap+speed<0)continue;
   if(speed<0){
    float t=fmaxf(0,(gap-.03125f)/-speed);
    if(t>enter){enter=t;hit={p[0],p[1],p[2]};}
   }else if(speed>0)leave=fminf(leave,-gap/speed);
  }
  if(leave>enter){
   // Let the player leave a hull that rolled over them between ticks, by its nearest side.
   // They never get any deeper, or a hair's breadth would be enough to walk through it.
   if(enter<0&&player&&data[ref+1]<0){
    if(into>=0)continue;
    rungs=false;best=0;normal=side;continue;
   }
   rungs=data[ref+1]==LADDER;
   if(enter<0){normal={};return 0;}
   best=enter;normal=hit;
  }
 }
 return best;
}
// The 72/54 stance values drive poses. The collision hull is shorter, which
// leaves head clearance at low openings.
static float STANDING=62,CROUCHED=45,WALKABLE=.7f;
static float hullHeight(float pose){return pose<54?pose:pose>58?STANDING:CROUCHED;}
API float trace(float x,float y,float z,float dx,float dy,float dz,float h){
 return worldTrace(x,y,z,dx,dy,dz,hullHeight(h),h?16:0);
}
// `slope` is the square of how level it has to be: by default as steep as somebody can stand on.
float floorAt(float x,float y,float ceiling,float slope=.4225f){
 float top=-9999;
 for(int i=(int)data[0];i<end;){
  float* node=data+i;
  if(x<node[0]||x>node[3]||y<node[1]||y>node[4]||node[2]>ceiling||node[5]<top){
   i=(int)node[6];continue;
  }
  i+=8;
  if(node[7]>=0)continue;
  float* t=data-(int)node[7];
  float a=t[3]-t[0],b=t[4]-t[1],c=t[6]-t[0],d=t[7]-t[1];
  float area=a*d-b*c;
  float nx=b*(t[8]-t[2])-d*(t[5]-t[2]),ny=c*(t[5]-t[2])-a*(t[8]-t[2]);
  if(area*area<=slope*(nx*nx+ny*ny+area*area))continue;
  float u=((x-t[0])*d-(y-t[1])*c)/(a*d-b*c),v=((y-t[1])*a-(x-t[0])*b)/(a*d-b*c);
  if(u>=0&&v>=0&&u+v<=1){
   float f=t[2]+u*(t[5]-t[2])+v*(t[8]-t[2]);
   if(f<=ceiling)top=fmaxf(top,f);
  }
 }
 return top;
}
// Minkowski-expanded living player boxes for movement only. Point traces
// still use the world BVH and the combat code keeps its separate hit regions.
struct Body {float x,y,z,h;};
static Body bodies[10];
static int count;
API void clearBodies(){count=0;}
API void body(float x,float y,float z,float h){
 if(count<10)bodies[count++]={x,y,z,hullHeight(h)};
}
static bool bodyHit;
API int hitBody(){return bodyHit;}
static float sweep(float x,float y,float z,float dx,float dy,float dz,float h,float radius=16){
 if(radius==16)h=hullHeight(h);
 bodyHit=false;
 float best=worldTrace(x,y,z,dx,dy,dz,h,radius);
 const float reach=16+radius;
 Vec3 d={dx,dy,dz};
 for(int i=0;i<count;i++){
  const Body b=bodies[i];
  Vec3 p={x-b.x,y-b.y,z-b.z};
  if(fabsf(p.x)>reach+fabsf(dx)||fabsf(p.y)>reach+fabsf(dy)||p.z>b.h+fabsf(dz)||p.z<-h-fabsf(dz))continue;
  Vec3 lo={-reach,-reach,-h},hi={reach,reach,b.h},n{};
  float enter=-1,leave=best;
  for(int j=0;j<3;j++){
   if(!d[j]){
    if(p[j]<=lo[j]||p[j]>=hi[j]){leave=-2;break;}
    continue;
   }
   float t1=(lo[j]-p[j])/d[j],t2=(hi[j]-p[j])/d[j];
   float t=fminf(t1,t2);
   if(t>enter){enter=t;n={};n[j]=d[j]>0?-1:1;}
   leave=fminf(leave,fmaxf(t1,t2));
  }
  if(leave<=enter||leave<=0)continue;
  if(enter<0){
   // An overlapping spawn must be allowed to walk clear. Block expansion
   // into an occupied head space on a stationary clearance check.
   if(!dx&&!dy&&!dz){normal={};rungs=false;return 0;}
   continue;
  }
  best=fmaxf(0,enter-.03125f/fabsf(dot(d,n)));normal=n;bodyHit=true;rungs=false;
 }
 return best;
}
API float grenadeSweep(float x,float y,float z,float dx,float dy,float dz){
 return sweep(x,y,z-2,dx,dy,dz,4,2);
}
// Set before each tick: many matches with different rules share one instance.
API void rules(float gravity,float grip,float air,float jump,float stamina,int hop,float cap,float top,int game){
 GRAVITY=gravity;GRIP=grip;AIR_GAIN=air;JUMP_HEIGHT=jump;STAMINA=stamina;AUTO_HOP=hop;HOP_CAP=cap;TOP_SPEED=top;CSGO=game;
}
// Speed kept from a hop: at most HOP_CAP times the top speed. 0 is no limit.
static float hopKeep(Vec3 v,float vz,float top){
 float limit=HOP_CAP*top,speed=sqrtf(dot(v,v)+vz*vz);
 return limit>0&&speed>limit?limit/speed:1;
}
static float tickSource(float f,float r,float yaw,int jump,int duck,int walk,float speed);
static float tickCsgo(float f,float r,float yaw,int jump,int duck,int walk,float speed);
API float tick(float f,float r,float yaw,int jump,int duck,int walk,float speed){
 if(!CSGO)return tickSource(f,r,yaw,jump,duck,walk,speed);
 // The real hull is taller here. Restore it so other matches are unaffected.
 STANDING=72;CROUCHED=54;
 float impact=tickCsgo(f,r,yaw,jump,duck,walk,speed);
 STANDING=62;CROUCHED=45;
 return impact;
}
// Slide along whatever is in the way for `dt` seconds. Returns the new speed.
static Vec3 slide(Vec3 v,float h,float dt){
 float &x=state[0],&y=state[1],&z=state[2];
 const Vec3 wanted=v;
 Vec3 last{};bool touched=false;
 for(int i=0;i<4&&dt>0;i++){
  float t=sweep(x,y,z,v.x*dt,v.y*dt,v.z*dt,h);
  x+=v.x*dt*t;y+=v.y*dt*t;z+=v.z*dt*t;
  if(t==1)break;
  dt*=1-t;
  Vec3 wall=normal;
  if(dot(wall,wall)<.01f)return {};
  Vec3 next=v-wall*dot(v,wall);
  if(touched&&t<=0&&dot(next,last)<-.001f){
   // Wedged between two surfaces: only their shared edge is free.
   Vec3 edge=cross(last,wall);
   float n=dot(edge,edge);
   next=n>.00001f?edge*(dot(edge,v)/n):Vec3{};
  }
  if(dot(next,wanted)<=0)return {};
  last=wall;touched=true;v=next;
 }
 return v;
}
// Is there walkable ground within `reach`? A steep contact under one corner
// does not count against flat ground under another.
static float footing(float reach,float h){
 float x=state[0],y=state[1],z=state[2];
 float t=sweep(x,y,z,0,0,-reach,h);
 if(t==1||normal.z>WALKABLE)return t;
 float best=1;
 QUARTER=true;
 for(int j=0;j<4;j++){
  float q=sweep(x+(j&1?8:-8),y+(j&2?8:-8),z,0,0,-reach,hullHeight(h),8);
  if(q<1&&normal.z>WALKABLE)best=fminf(best,q);
 }
 QUARTER=false;
 return best<1?t:1;
}
// Go down by this much or until something is in the way, which may be snow or sand. Returns the share.
static float lower(float by,float h,float rise=.1f){
 float &z=state[2];
 float t=sweep(state[0],state[1],z,0,0,-by,h);
 const float bank=floorAt(state[0],state[1],z+rise)+.04f;
 if(bank>z-by*t){t=fmaxf(0,(z-bank)/by);normal={0,0,1};bodyHit=false;rungs=false;}
 z-=by*t;
 return t;
}
static Vec3 walkOn(Vec3 v,float h){
 float &x=state[0],&y=state[1],&z=state[2];
 const float x0=x,y0=y,z0=z;
 if(sweep(x,y,z,v.x*TICK,v.y*TICK,0,h)==1){x+=v.x*TICK;y+=v.y*TICK;return v;}
 // Take the way along the obstacle or the way over it, whichever goes further.
 Vec3 along=slide(v,h,TICK);
 const float x1=x,y1=y,z1=z;
 x=x0;y=y0;z=z0;
 z+=go::STEP*sweep(x,y,z,0,0,go::STEP,h);
 Vec3 over=slide(v,h,TICK);
 float t=lower(go::STEP,h);
 auto far=[&](float a,float b){return (a-x0)*(a-x0)+(b-y0)*(b-y0);};
 if((t<1&&normal.z<=WALKABLE)||far(x1,y1)>far(x,y)){x=x1;y=y1;z=z1;return along;}
 return over;
}
// A hull that starts a tick a hair inside something could never move again:
// look for the nearest free spot, upwards first.
static void unwedge(float h){
 float &x=state[0],&y=state[1],&z=state[2];
 if(sweep(x,y,z,0,0,0,h)==1)return;
 for(float r=.0625f;r<=4;r*=4)for(int j=0;j<5;j++){
  const float a=x+(j==1?r:j==2?-r:0),b=y+(j==3?r:j==4?-r:0),c=z+(j?0:r);
  if(sweep(a,b,c,0,0,0,h)==1){x=a;y=b;z=c;return;}
 }
 // Between two walls that meet at a sharp angle only a few directions lead out.
 for(float r=.125f;r<=4;r*=2)for(int j=0;j<32;j++){
  const float a=x+r*cosf(j*.19634954f),b=y+r*sinf(j*.19634954f);
  if(sweep(a,b,z,0,0,0,h)==1){x=a;y=b;return;}
 }
}
// Speed on each axis never exceeds this. Surf and speed-run modes may raise it.
static void clampSpeed(Vec3& v){
 v.x=fmaxf(-TOP_SPEED,fminf(TOP_SPEED,v.x));v.y=fmaxf(-TOP_SPEED,fminf(TOP_SPEED,v.y));
 v.z=fmaxf(-TOP_SPEED,fminf(TOP_SPEED,v.z));
}
// Carry the player through the world for one tick, then look for the ground.
static void settle(Vec3 v,float h,bool aloft){
 float &z=state[2],&vz=state[5],&ground=state[6];
 const float startZ=z,startX=state[0],startY=state[1];
 // How far the ground may have come up to meet them: as the steepest slope they can stand on allows.
 auto rise=[&]{return .1f+1.2f*sqrtf((state[0]-startX)*(state[0]-startX)+(state[1]-startY)*(state[1]-startY));};
 if(ground){
  clampSpeed(v);
  v=size(v)<1?Vec3{}:walkOn(v,h);vz=v.z;
  // Stay on the ground down steps and slopes.
  const float before=z;
  if(lower(go::STEP+.04f,h,rise())==1||normal.z<=WALKABLE)z=before;
  ground=footing(go::STEP,h)<1;
 }else{
  vz-=GRAVITY*TICK/2;
  v.z=vz;clampSpeed(v);v=slide(v,h,TICK);vz=v.z;
  if(vz<=go::RISING&&footing(go::REACH,h)<1)ground=1;
 }
 state[3]=v.x;state[4]=v.y;
 // Displacements have no brush below them. Rest on the visible surface.
 const float floor=floorAt(state[0],state[1],startZ+(aloft?rise():go::STEP));
 // A hair of lift needs room as well, or somebody's head creeps into the ceiling.
 const bool fits=z>=floor+.04f||sweep(state[0],state[1],z,0,0,floor+.08f-z,h)==1;
 if(z<=floor+.1f&&vz<=0&&(floor<=z||fits)){if(fits)z=fmaxf(z,floor+.04f);ground=1;}
 // The snow or sand comes up there and leaves no room for them: they stay where they were.
 // Nor does anybody get in under a bank they were outside of.
 else if((floor>z+.1f||floorAt(state[0],state[1],startZ+go::STEP,.01f)>z+1)&&startZ>=floorAt(startX,startY,startZ+go::STEP,.01f)-1){state[0]=startX;state[1]=startY;z=startZ;state[3]=state[4]=0;}
 vz=ground?0:fmaxf(vz-GRAVITY*TICK/2,-TOP_SPEED);
}
// How far up (radians) the player looks: only climbing depends on it. Set before each tick.
static float PITCH=0;
API void look(float pitch){PITCH=pitch;}
// One tick on a ladder, if there is one within reach and the player holds on to it or moves into it.
// Bit 4 of state 12 remembers holding on. False leaves the tick to the usual movement.
// Every number was read off recordings of the original game: test/reference/movement/ladders.json.
static bool leapt=false;
static bool climb(float f,float r,float yaw,int jump,float share,float h){
 float &z=state[2],&ground=state[6];
 const bool held=(int)state[12]&4;
 leapt=false;
 state[12]=(int)state[12]&3;
 const float level=cosf(PITCH),a=cosf(yaw),b=sinf(yaw);
 Vec3 wish={f*a*level+r*b,f*b*level-r*a,f*sinf(PITCH)};
 const float l=size(wish);
 if(!held&&!l)return false;
 Vec3 wall{};bool found=false;
 for(int i=held?-4:0;i<(l?2:0)&&!found;i++){
  // Holding on, feel for it on all four sides. Otherwise where the player goes, and there on the level.
  Vec3 to=i==-4?Vec3{1,0,0}:i==-3?Vec3{-1,0,0}:i==-2?Vec3{0,1,0}:i==-1?Vec3{0,-1,0}:
   i==0?wish*(1/l):Vec3{f*a+r*b,f*b-r*a,0};
  if(i==1){const float n=size(to);if(!n)break;to=to*(1/n);}
  found=sweep(state[0],state[1],z,to.x*climbing::REACH,to.y*climbing::REACH,to.z*climbing::REACH,h)<1&&rungs;
  wall=normal;
 }
 if(!found||dot(wall,wall)<.01f||fabsf(wall.z)>WALKABLE)return false;
 if(jump){
  // Let go. The rest of this tick is a fall.
  state[3]=wall.x*climbing::LEAP;state[4]=wall.y*climbing::LEAP;state[5]=0;ground=0;leapt=true;
  return false;
 }
 Vec3 v{};
 if(l){
  // Into the ladder means up, away from it down. Sideways is slow unless you face along it.
  const float speed=climbing::SPEED*share*(CSGO?climbing::GO_SHARE:1),n=fminf(1,fmaxf(fabsf(f),fabsf(r)))/fmaxf(fabsf(f),fabsf(r));
  wish=wish*(n*speed);
  const float away=dot(wish,wall),whole=size(wish);
  Vec3 aside=wish-wall*away;
  if(away<-.707f*whole){aside.x*=climbing::ASIDE;aside.y*=climbing::ASIDE;}
  v=aside;v.z-=away;
  if(ground&&away>0)v=v+wall*(climbing::SPEED*(CSGO?climbing::GO_SHARE:1));
 }
 v=slide(v,h,TICK);
 ground=v.z<=0&&footing(go::REACH,h)<1;
 if(ground)v.z=0;
 state[3]=v.x;state[4]=v.y;state[5]=v.z;state[12]+=4;
 return true;
}
// Can they stand up here, with their feet this much lower? Not through a floor, and not through snow or sand.
static bool standable(float drop){
 const float z=state[2];
 return sweep(state[0],state[1],z-drop,0,0,0,72)!=0&&!(drop>0&&floorAt(state[0],state[1],z+.1f,.01f)>z-drop);
}
// state: 7 view pose, 8 jump held, 9 fatigue, 10 ticks into a stance change,
// 11 which change (1 down, 2 up), 12 crouched hull.
static float tickSource(float f,float r,float yaw,int jump,int duck,int walk,float speed){
 float &z=state[2],&vz=state[5],&ground=state[6],&pose=state[7],&tired=state[9];
 float &ticks=state[10],&change=state[11];
 bool small=(int)state[12]&1;
 unwedge(small?54:72);
 const bool stood=ground;
 const float fall=stood?0:fmaxf(0,-vz);
 const bool slow=duck||small||change!=0;
 if(!stood&&(duck||change==1)){
  // In the air the feet come up at once, if the key is still held.
  if(!small&&duck)z+=TUCK;
  small=true;change=0;
 }else if(duck){
  if(small)change=0;
  else if(change!=1){change=1;ticks=0;}
  else if(++ticks>=DOWN){small=true;change=0;}
 }else if(small){
  const float drop=stood?0:TUCK;
  if(!standable(drop))change=0;
  else if(!stood){z-=drop;small=false;change=0;}
  else if(change!=2){change=2;ticks=0;}
  else if(++ticks>=UP){small=false;change=0;}
 }else if(change==1&&++ticks>=UP)change=0; // A tap still dips.
 state[12]=small+((int)state[12]&4);
 pose=change==1?72-18*ticks/DOWN:change==2?54+18*ticks/UP:small?54:72;
 const bool crouching=small||change!=0;
 const bool launch=stood&&jump&&(AUTO_HOP||!state[8]);
 if(climb(f,r,yaw,jump&&!launch,slow?CROUCH_SHARE:1,small?54:72)){state[8]=jump;tired=rest(tired);return 0;}
 state[8]=jump;
 tired=rest(tired);
 Vec3 v={state[3],state[4],0};
 float a=cosf(yaw),b=sinf(yaw);
 Vec3 heading={f*a+r*b,f*b-r*a,0};
 float l=size(heading);
 if(l)heading=heading*(1/l);
 const float top=speed*(walk?WALK_SHARE:1)*(slow?CROUCH_SHARE:1),wanted=fminf(1,l)*top;
 // Steering is weaker while drifting up slowly, at the top of a jump.
 const float half=GRAVITY*TICK/2,rise=stood||leapt?0:vz+half;
 const float grip=rise>0&&rise<=go::RISING?.25f:1;
 if(launch){
  const float keep=hopKeep(v,half,speed);v=v*keep;
  // Pushing off from a crouch goes a little higher.
  vz=(sqrtf(2*GRAVITY*JUMP_HEIGHT)-(crouching?0:half*keep))*(1-tired*FATIGUE_LOSS);
  tired=JUMP_FATIGUE*STAMINA;ground=0;
 }
 if(ground){
  v=v*(groundGrip(size(v))*fatigueDrag(tired));
  v=v+heading*gain(dot(v,heading),wanted,GROUND_GAIN*fmaxf(top,SLOW_SPEED));
 }else v=v+heading*gain(dot(v,heading),fminf(wanted,AIR_REACH),AIR_GAIN*wanted*grip);
 settle(v,small?54:72,fall>0||launch);
 return ground?fall:0;
}
// state: 7 view pose, 8 jump held, 9 fatigue, 10 how far crouched (0-1),
// 11 missing crouch speed, 12 crouched hull + 2 if crouch is held,
// 13 seconds until the next crouch, 14-15 where crouch speed was last full.
static float tickCsgo(float f,float r,float yaw,int jump,int duck,int walk,float speed){
 using namespace go;
 unwedge((int)state[12]&1?54:72);
 float &z=state[2],&vz=state[5],&ground=state[6],&pose=state[7],&tired=state[9];
 float &low=state[10],&ease=state[11],&wait=state[13];
 bool small=(int)state[12]&1;const bool held=(int)state[12]&2;
 if(pose<72&&low==0&&!small){low=1;small=true;}
 if(!ease){state[14]=state[0];state[15]=state[1];}
 float quick=QUICK-ease;
 if((duck!=0)!=held)quick=fmaxf(0,quick-PRESS);
 const bool want=duck&&(small||(quick>LEAST-.001f&&wait<.001f));
 wait=fmaxf(0,wait-TICK);
 float mx=state[0]-state[14],my=state[1]-state[15];
 quick+=((low<=0||low>=1)&&mx*mx+my*my>=MOVED*MOVED?REFILL_MOVED:REFILL)*TICK;
 ease=fmaxf(0,QUICK-quick);quick=QUICK-ease;
 const bool before=small||low>0,tall=!small,air=!ground;
 const float fall=air?fmaxf(0,-vz):0;
 if(want){
  if(low<1)low=ground?fminf(1,low+quick*.8f*TICK):1;
  if(low>=1&&!small){
   // Off the ground the hull shrinks towards its middle.
   if(!ground)z+=9;
   small=true;wait=AGAIN;
  }
 }else if(low>0&&!small&&!ground){
  // Leaving the ground half crouched completes the crouch first.
  low=1;small=true;
 }else if(low>0){
  float drop=ground?0:9;
  if(small&&!standable(drop))low=1;
  else{
   low=ground?fmaxf(0,low-fmaxf(quick,LEAST)*TICK):0;
   if(small&&low<=.75f){small=false;z-=drop;}
  }
 }
 state[12]=small+2*(duck!=0)+((int)state[12]&4);pose=72-18*low;
 // Changing stance in the air looks for the ground again. Standing up onto it
 // this way costs no fatigue.
 const bool turned=air&&small==tall;
 if(turned&&vz<=RISING&&footing(REACH,small?54:72)<1){ground=1;vz=0;}
 const bool stood=ground,launch=stood&&jump&&(AUTO_HOP||!state[8]);
 if(climb(f,r,yaw,jump&&!launch,1-(1-CROUCH)*low,small?54:72)){state[8]=jump;tired=fmaxf(0,tired-RECOVERY*TICK);return 0;}
 state[8]=jump;
 const float fit=vigour(tired);
 tired=fmaxf(0,tired-RECOVERY*TICK);
 Vec3 v={state[3],state[4],0};
 float a=cosf(yaw),b=sinf(yaw);
 Vec3 heading={f*a+r*b,f*b-r*a,0};
 float l=size(heading);
 if(l)heading=heading*(1/l);
 const bool crouching=want||low>0;
 const float top=speed*fit*fit*(1-(1-CROUCH)*low)*(walk&&!before&&!want?WALK:1);
 const float wanted=fminf(1,l)*top;
 // Steering is weaker while drifting up slowly, at the top of a jump.
 const float rise=ground||leapt?0:turned?vz:vz+GRAVITY*TICK/2;
 const float grip=rise>0&&rise<=RISING?.25f:1;
 if(launch){
  const float half=GRAVITY*TICK/2;
  const float keep=hopKeep(v,half,speed);v=v*keep;
  vz=(sqrtf(2*GRAVITY*JUMP_HEIGHT)-(crouching?0:half*keep))*vigour(tired);
  tired=tire(tired,vz*JUMP_COST);ground=0;
 }
 if(ground){
  float now=size(v);
  if(now>=.1f)v=v*(fmaxf(0,now-fmaxf(now,STOP)*GRIP*TICK)/now);
  v=v+heading*gain(dot(v,heading),wanted,GAIN*(crouching?BASE*CROUCH:walk?BASE*WALK:speed));
  now=size(v);
  if(now>top)v=v*(top/now);
 }else v=v+heading*gain(dot(v,heading),fminf(wanted,AIR_REACH),AIR_GAIN*wanted*grip);
 settle(v,small?54:72,fall>0||launch);
 if(ground&&!stood)tired=tire(tired,fall*LAND_COST);
 return ground?fall:0;
}
