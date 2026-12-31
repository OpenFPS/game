"""What Dust2 gets on top of its packed map: battlements, domes and rocks at their true size, and crates and buckets one
can bump into. Sizes and places were measured in the original, the shapes are our own. Run it again after changing it:

   python3 tools/maps/dust2.py && node runtime/oph-build.mjs

It starts from the map as it is and replaces what it made before, so it can run any number of times.
"""
import json,math,re
import numpy as np
from scipy.spatial.transform import Rotation
import shapes
from mapfile import Map,Solid,RUNTIME,MOVING,material
m=Map('map.json');props=m['props'];dust='models/props/de_dust/';place=lambda p:(Rotation.from_euler('ZYX',[p[5],p[4],p[6]],degrees=True).as_matrix(),np.array(p[1:4],float))
stem=lambda name:name.split('/')[-1][:-4]
picture=lambda part:next(r[2] for r in m['ranges'] if part in r[0])
before=m.data.setdefault('recipe',{}) # what this file needs to know about its last run
# --- battlements ----------------------------------------------------------------
# A stone every 96.6 units: a block, and a blunt point on it. The number in the name says how many stand in a row.
def stone(x):
 foot=[[a*25.5+x,b*16.8,-5] for a in(-1,1) for b in(-1,1)];shoulder=[[x+a*k,b*l,33.6] for a in(-1,1) for b in(-1,1) for k,l in((24,9.5),(18,15))]
 return np.array(foot+shoulder,float),np.array(shoulder+[[x+a,b,53.8] for a,b in((-4,0),(4,0),(0,-5.5),(0,5.5))],float)
for k in range(1,8):
 tri=np.concatenate([shapes.hull(q) for i in range(k) for q in stone(-96.6*i)]);m.mesh(dust+'dustteeth_%d.mdl'%k,[(picture('sitebwall13'),shapes.cover(tri,128,.02))])
for i,p in enumerate(props):
 if 'dustteeth' in p[0]:m['decor'].pop(str(i),None);props[i]=[*p[:8],[1,1,1]]
# --- domes ----------------------------------------------------------------------
# Name: radius of its rim, how far below its middle the rim and the drum's foot are, and how high its tip.
DOMES=dict(a=(147,-60,-108,88),b=(89,-29,-45,56),c=(402,-130,-212,298),d=(128,-57,-60,78),e=(263,-89,-144,186))
own=np.concatenate([np.frombuffer(m.meshes[f],'<f4').reshape(-1,8) for _,f in m['scenery'][dust+'du_dome_d2a.mdl']]);R0=np.hypot(own[:,0],own[:,1]).max();lo,hi=own[:,2].min(),own[:,2].max();drums=[]
middles=before.setdefault('domes',{str(i):p[3] for i,p in enumerate(props) if 'du_dome_d2' in p[0]}) # where the original has them
for i,p in enumerate(props):
 if 'du_dome_d2' not in p[0]:continue
 r,rim,foot,tip=DOMES[stem(p[0])[-1]];z=middles[str(i)];k=(tip-rim)/(hi-lo)
 props[i]=[p[0],p[1],p[2],round(z+rim-lo*k,2),0,0,0,0,[round(r/R0,4),round(r/R0,4),round(k,4)]];drums.append([p[1],p[2],round(z+foot,1),round(z+rim+2,1),round(r*.95,1)])
m['drums']=drums
# --- rocks ----------------------------------------------------------------------
# Each cluster is a few standing stones. Their places and sizes, in the cluster's own space.
ROCKS={'rockcliff_cluster01b':[((-50,148,-259),(11,222,-66)),((101,-6,-259),(211,125,-2)),((-57,4,-259),(111,135,173)),
  ((-207,32,-259),(-86,194,160)),((248,-199,-258),(443,-72,104)),((94,-171,-259),(345,18,223)),((-339,-219,-259),(-49,69,252)),((-67,-210,-259),(190,69,249))],
 'rockcliff_cluster02c':[((-61,68,-239),(46,237,69)),((32,-238,-239),(98,-155,-61)),((-82,-199,-239),(200,62,218)),((-199,-174,-239),(-69,-44,-8))],
 'rockcliff07e':[((-53,-66,-125),(53,66,126))]}
SPOTS={-568:(-568,2616,12,-1.1234,167.048,-4.8725),-1068:(-1068,2760,224,-1.1234,167.048,-4.8725),-288:(-288,2720,204,0,182,0),-1248:(-1248,2704,3,-12.3172,175.81,-71.0478)}
# They lean into each other: a sixth wider than measured, as the corners are broken off.
def wider(lo,hi):lo,hi=np.array(lo,float),np.array(hi,float);w=(hi-lo)*[.17,.17,0]/2;return lo-w,hi+w
stones={n:[shapes.boulder(*wider(lo,hi),17*j+len(n),.74) for j,(lo,hi) in enumerate(l)] for n,l in ROCKS.items()}
for n,l in stones.items():m.mesh('models/props_wasteland/'+n+'.mdl',[(picture('rockwall_blend'),shapes.cover(shapes.visible(l,[shapes.craggy(q,j,48.) for j,q in enumerate(l)]),280,0,52))])
def around(solid,p):
 b=np.array(solid.box());return (b[:3]-1<=p).all() and (b[3:]+1>=p).all()
if not before.get('solids'):
 # The first run takes out the old stand-ins, which were one piece with 24 sides each around the place they stood at.
 for x,y,z in((-568,2552,-78),(-1068,2730,83),(-288,2640,58),(-1248,2704,17)):
  old=[q for q in m.solids if len(q.planes)==24 and not q.kind and around(q,np.array([x,y,z+20]))];assert len(old)==1,(x,len(old));m.solids.remove(old[0])
MADE=before.get('solids',0);m.solids=m.solids[:len(m.solids)-MADE];made=[]
def rock(i,p):
 p[1:7]=SPOTS[round(p[1])];p[8]=[1,1,1];R,at=place(p)
 for q in stones[stem(p[0])]:made.append(Solid(shapes.solid(q@R.T+at),material('rock')))
for i,p in enumerate(props):
 if 'rockcliff' in p[0]:rock(i,p)
# --- things one can push ----------------------------------------------------------
# Weight and shape of the light ones. Barrels, tyres and the axle keep the solid they had.
LIGHT={'plasticcrate01a':(10,shapes.box(-8.9,-12.9,-7.5,8.9,12.9,7.5)),'plasticbucket001a':(3,shapes.box(-7,-7,-6.1,7,7,8.6))}
HEAVY={'dust_rusty_barrel':(18,[0,0,22.5]),'carparts_tire01a':(15,[0,0,0]),'carparts_axel01a':(100,[0,0,0])}
movers=[];barrels=[(i,p) for i,p in enumerate(props) if stem(p[0]) in HEAVY]
rows=m.data.get('movers')
solids_of=[m.was[row[1]] for row in rows if stem(props[row[0]][0]) in HEAVY] if rows else [q for q in m.solids if len(q.planes)==24][-len(barrels):]
for (i,p),q in zip(barrels,solids_of):
 kg,mid=HEAVY[stem(p[0])];R,at=place(p);b=np.array(q.box());assert np.linalg.norm((b[:3]+b[3:])/2-(R@np.array(mid)+at))<3,i;q.kind=MOVING;movers.append((i,q,kg,mid,0))
for i,p in enumerate(props):
 if stem(p[0]) not in LIGHT:continue
 kg,b=LIGHT[stem(p[0])];R,at=place(p);q=Solid(shapes.crate(b,R,at),material('plastic'));made.append(q);p[7]=6;movers.append((i,q,kg,((b.min(0)+b.max(0))/2).round(3).tolist(),1))
gone={i for i,*_ in movers};m['loose']=[r for r in m['loose'] if r[0] not in gone]
m.solids+=made;before['solids']=len(made)
# --- so that nothing looks like wallpaper --------------------------------------------
# How far each picture may slide along itself, in steps to one repeat. Courses of stone stay level: walls only slide sideways.
names=list(dict.fromkeys(r[0] for r in m['ranges']))
WALL=re.compile(r'(de_dust/(resid|site|temple|stone)b?wall|cs_italy/marketwall)');FLOOR=re.compile(r'(groundsand|tilefloor|dusandcrete)')
m['vary']={n:[64,0,1] if WALL.search(n) else [8,8,1] for n in names if WALL.search(n) or FLOOR.search(n)}
# Close by, sand gives them their grain: anything with stones in it would show small stones on big ones.
sand=next(n for n in names if 'groundsand_blend' in n and 'patch' not in n)
m['fine']=[n if 'groundsand' in n else [n,sand,2.] for n in names if re.search(r'wall|groundsand|stonestep|tilefloor|sandcrete',n) and 'rockwall' not in n]
# --- the sun ----------------------------------------------------------------------
from PIL import Image
from shadows import Sun,patches
from mapfile import PUBLIC
SUN=[-.366,-.341,.866];world=np.fromfile(PUBLIC/m['renderGeo'],'<f4').reshape(-1,8);casts=[];stands=[]
def turned(parts,at,angles,size):
 v=np.concatenate([np.frombuffer(m.meshes[f],'<f4').reshape(-1,8)[:,:3] for _,f in parts]);return ((v*size)@Rotation.from_euler('ZYX',angles,degrees=True).as_matrix().T+at).reshape(-1,3,3)
moving={i for i,*_ in movers}
for i,p in enumerate(props):
 row=m['decor'].get(str(i));n=stem(p[0])
 if i in moving or i in {r[0] for r in m['loose']} or 'window' in n or row and row[3] not in('trunk','bridge') or not row and p[0] not in m['scenery']:continue
 t=turned(row[0],row[1],[row[4] if len(row)>4 else p[5],p[4],p[6]],row[2]) if row else turned(m['scenery'][p[0]],p[1:4],[p[5],p[4],p[6]],p[8]);casts.append(t)
 if p[7]==6 or row and row[3]=='trunk':stands.append(t)
for x,y,lo_,hi_,r in m['drums']:a=np.arange(24)*np.pi/12;casts.append(shapes.hull(np.concatenate([np.c_[x+r*np.cos(a),y+r*np.sin(a),np.full(24,z)] for z in(lo_,hi_)])))
sun=Sun(SUN,world[:,:3].reshape(-1,3,3).astype(float),np.concatenate(casts),stands)
if 'shade' not in m.data: # once is enough: afterwards there is nothing left to take out
 atlas=np.array(Image.open(PUBLIC/m['lightmap']).convert('RGB'));sun.clean(atlas,*patches(world.astype(float),len(atlas)));m.picture('lightmap',atlas);m['shade']=sun.shade
m.picture('sunmap',sun.picture())
m['sun']=SUN;m['sunlight']=[574,531.5,414.7]  # its strength, as the original has it
m['solid']=1  # some shaded ground has sunlight in the original's light, and palms a round smudge: the sun drawn live decides
m['sunField']=sun.field;m['sunSpan']=[sun.span,sun.range]
# --- done -------------------------------------------------------------------------
wood=json.loads((RUNTIME/'wood.json').read_text());wooden=[m.was[r] for r in wood['refs']]
m._tree() # gives every solid its place
m['movers']=[[i,q.ref,kg,mid,box] for i,q,kg,mid,box in movers]
m.save()
(RUNTIME/'wood.json').write_text(json.dumps({'collision':m['collision'],'refs':[q.ref for q in wooden]}))
print('solids',len(m.solids),'of which new',len(made),'movers',len(movers))
