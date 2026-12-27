"""What one bumps into: every fixed or movable prop as boxes and other convex pieces, sized like the original's."""
import numpy as np
from scipy.spatial import ConvexHull
box=lambda *b:np.array([[b[3*((i>>k)&1)+k] for k in range(3)] for i in range(8)],float)
def turned(yaw,at,h,z,Z):
 a=np.radians(yaw);c,s=np.cos(a),np.sin(a);return np.array([[at[0]+c*x*h-s*y*h,at[1]+s*x*h+c*y*h,q] for x in(-1,1) for y in(-1,1) for q in(z,Z)])
def round_(x,y,r,z,Z,R=None,n=8):
 a=(np.arange(n)+.5)*2*np.pi/n;return np.vstack([np.c_[x+q*np.cos(a),y+q*np.sin(a),np.full(n,h)] for h,q in((z,r),(Z,r if R is None else R))])
def cut(hx,hy,c,z,Z,x=0,y=0):return np.array([[x+a,y+b,q] for q in(z,Z) for a,b in((hx,hy-c),(hx-c,hy),(c-hx,hy),(-hx,hy-c),(-hx,c-hy),(c-hx,-hy),(hx-c,-hy),(hx,c-hy))])
crates=[turned(-30,(62.9,-7.8),32,-80,-16),box(-48.2,-23.8,-80,15.9,40.2,-16),box(-42.4,-67.3,-80,-2.4,-27.3,-39.9),box(11.1,-6.4,-16,51.1,33.6,24)]
def seats(w):
 a=w-13.8;return [box(-20.7,-w,0,21.3,-a,31.6),box(-20.7,a,0,21.3,w,31.6),box(-4.8,-a,0,22.3,a,23.6),np.array([[x,y,z] for y in(-a-3,a+3) for x,z in((-20.8,0),(-4.8,0),(-4.8,23),(-10.6,40),(-14.4,44.2),(-20.8,44.2))])]
HULLS={
 'address':[box(-95,-7.5,-24,94.4,0,18.8)],
 'awning_long':[box(-112.6,-45.6,-16.1,120.9,0,-8)],'awning_short':[box(-63.2,-45.6,-16.1,64.7,0,-8)],
 **{'bookshelf%d'%k:[box(-6.7,-26.3,0,6.7,26.3,84.2)] for k in(1,2,3)},
 'bench_indoor001a':[box(-7.5,-43,-6.4,15.4,43,-1.7),np.array([[x,y,z] for y in(-43,43) for x,z in((-15.8,17.4),(-13.4,17.4),(-7.4,-1.7),(-10.8,-1.7))]),box(-10,-37,-18.5,13.5,-33,-6),box(-10,33,-18.5,13.5,37,-6)],
 'car002a':[np.array([[x,y,z] for x,z in((-79,-17),(-79,11),(72.6,-17),(72.6,8)) for y in(-36.8,36.8)]),np.array([[x,y,z] for x,y,z in[(a,s*b,c) for s in(-1,1) for a,b,c in((-74,31,11),(28,31,11),(-64,26,33),(15,25,33))]]),np.array([[x,s*36,z] for s in(-1,1) for x,z in((22,14),(38,14),(71,9),(71,4),(22,4))]),box(-55,-35,-23.5,-29,35,-4),box(37,-36,-23.5,62,36,-4)],
 'crates_indoor':crates,'crates_outdoor':[np.where(np.isclose(q,np.max(q[:,2])),q+(5 if j<2 else 2.6),q) if j!=3 else q+0 for j,q in enumerate(crates[:3])]+[box(11.1,-6.4,-16,51.1,33.6,26.6)],
 'exit_ceiling':[box(-1.2,-9.7,-15.7,1.2,9.7,-2.9),box(-2.7,-4.9,-2.9,2.7,4.9,0)],'exit_wall':[box(-1.2,2.3,-6.5,1.2,21.6,6.3),box(-2.8,0,-4.8,2.8,2.4,5.2)],
 'handrail04_long':[box(-1,-64.8,18.2,1,63.6,20),box(-.6,-62.5,-1.2,.6,63.6,0)]+[box(-.8,y-.8,-20,.8,y+.8,18.4) for y in(-63.3,-32,-.8,30.4)],
 'lamppost03a_on':[box(-10,-10,0,10,10,3),round_(0,0,7,3,389,3),np.array([[x,y,z] for x in(-9.6,9.6) for y,z in((70,441),(105,441),(105,449),(70,449))])],
 'light_ceiling':[box(-32,-16,.6,32,16,6)],'light_inset':[round_(0,0,5.6,-1.6,0)],'light_security':[box(0,-9,0,9,9.2,15)],'light_shop':[box(-32.9,-7.7,0,32.3,7.9,7.2)],
 'paperbox_pile_01':[box(-27.7,y-8.6,0,18.9,y+8.4,12.55*n) for y,n in((-48.6,2),(-31.6,3),(2.4,4),(36.4,3))]+[box(-27.7,-23.1,0,18.9,27.8,50.3),turned(8,(-13.6,0),10.4,50.2,62.7),box(-12.7,46.1,0,10.3,62.8,12.6)],
 'projector':[box(-7.4,-11.2,0,7.4,11.3,7.7)],
 'shelves_metal':[box(-13.9,-31.8,z,13.9,31.8,z+1.7) for z in(3.7,29.6,55.5,77.6)]+[box(x-.8,y-.8,0,x+.8,y+.8,79.3) for x in(-13.2,13.2) for y in(-31.1,31.1)],
 'snowman_body':[round_(0,0,18.6,-21.7,-14,15.8),round_(0,0,15.8,-14,8,11),round_(0,0,10.8,8,21.7,8)],
 'sofa':seats(52.4),'sofa_chair':seats(28),
 'trashdumpster01a':[np.vstack([box(-24,-34.8,-26.7,20.3,34.8,-24),box(-26,-36.8,16,22.3,36.7,23.4)]),box(-25.6,-36.6,20,-22.6,36.6,26.6),box(20,-36.7,13,26.1,36.8,20.5)],
 # Open at the top: four sides and a floor.
 'trashdumpster02':[box(-90.7,-63.4,-51.6,90.7,-56,59.8),box(-90.7,56,-51.6,90.7,63.4,59.8),box(-90.7,-56,-51.6,-84,56,59.8),box(84,-56,-51.6,90.7,56,59.8),box(-90,-62.5,-51.6,90,62.5,-45)]+[box(x-12.2,y-5,-63,x+12.2,y+5,-51.3) for x in(-69.3,69.2) for y in(-55,55.6)],
 'tree_deciduous_01a':[round_(0,0,10,0,150,7)],
 'utilitypole01a':[round_(0,0,4.7,0,486,3.7),round_(0,-8.3,2.2,0,324),box(3.6,-47.3,452,6.6,46.4,460),round_(10.3,-16,7.6,388,417),round_(12.9,14.8,7.6,388,417)],
 'vending_machine':[box(-24,-18.2,0,24,18,84),cut(22,10.6,6,0,84,-1,-11)],
 'pipeset08d_128_001a':[box(-64,-6,-14,64,6,14)],'pipeset08d_64_001a':[box(-32,-6,-14,32,6,14)],
 'pipeset08d_corner128r_001a':[box(-62,-62.6,-13,64,-53.4,13.6),box(-62,-62.6,-13,-52.6,64,13.6)],'pipeset08d_corner128u_001a':[box(-62.7,-6,-62.7,64,6,-36.4),box(-62.7,-6,-62.7,-36.4,6,64)],
 'pipeset32d_128_001a':[box(-64,-15,-24.4,64,17.8,21),box(60,-19,-25,64,19,25)],'pipeset32d_256_001a':[box(-128,-15,-24.4,128,17.8,21),box(124,-19,-25,128,19,25)],
 'pipeset32d_corner128d_001a':[box(-40,-15,15,64,17,60),box(-60.4,-15,-64,-15.4,17,36),np.array([[x,y,z] for y in(-15,17) for x,z in((-60.4,30),(-52,50),(-36,60),(-20,60),(-20,15),(-60.4,15))])],
 # What moves. A chair is stood on by its seat.
 'chair_office':[box(-7,-10.4,0,13,10.4,19.3),box(-13.1,-10.2,17,-5.4,10.2,47.4)],
 'cardboard_box01':[box(-12.6,-11.7,0,12.3,11.7,18.6)],'cardboard_box02':[box(-6.3,-7.1,0,6.3,6.7,10)],'cardboard_box03':[box(-6.4,-12.6,0,6.3,12.4,13.2)],
 'file_box':[box(-13.1,-6.9,0,13.1,6.9,16)],'file_cabinet1':[box(-13.7,-10.5,0,12.7,10.5,63)],'file_cabinet2':[box(-10.1,-8,0,9.5,8,63)],'file_cabinet3':[box(-10,-9.9,0,10.1,9.9,46.5)],
 'computer_caseb':[box(-13.1,-5.6,0,13.2,5.5,24)],'computer_monitor':[box(.4,-11.2,7.9,3.3,11.2,25.5),box(-5.5,-7.7,0,5.5,7.7,2),box(-5.3,-2.8,1,.5,2.8,20.2)],'microwave':[box(-15.5,-11.7,0,15.5,10.6,16.5)],
 'plant01':[box(-7.9,-7.9,0,7.9,7.9,12.8)],'table_coffee':[box(-16.3,-32.5,0,16.3,32.5,24.1)],'wood_pallet001a':[box(-32.3,-37.5,-3.9,32.3,37.5,3.7)],'tv_plasma':[box(0,-29.9,0,6.5,29.9,37.8)],
 'trash_can':[box(-10.5,-7.8,0,10.8,6.8,22.3)],'plasticcrate01a':[box(-8.9,-12.9,-7.5,8.9,12.9,7.5)],'metalbucket01a':[box(-7.6,-7.6,-8,7.6,7.6,8)]}
def hull(name,points):
 name={'car001a_hatchback':'car002a'}.get(name,name)
 if name in HULLS:return HULLS[name]
 # The table's own outline, down to the floor.
 if name=='table_meeting':
  top=points[points[:,2]>25][:,:2];o_=top[ConvexHull(top).vertices];keep=[o_[0]]
  for q in o_[1:]:
   if np.hypot(*(q-keep[-1]))>9:keep.append(q)
  return [np.array([[x,y,z] for z in(0,30) for x,y in keep])]
 if name in('oildrum001','carparts_tire01a'):return [points]
 raise SystemExit('no shape for '+name)
def planes_of(q):
 """Outward directions of a convex piece."""
 n=ConvexHull(q).equations[:,:3];keep=[]
 for a in n:
  if not any(a@b>.9999 for b in keep):keep.append(a)
 return np.array(keep)
