"""Builds Office from the layout of the original map plus our own textures and furniture:

   MAP_SOURCE=<folder with maps/cs_office.bsp> python3 tools/maps/office/pack.py && node runtime/oph-build.mjs

props.py shapes the furniture, walls.py and paint.py draw the surfaces, hulls.py says what one bumps into.
"""
import sys;sys.dont_write_bytecode=True
from pathlib import Path
HERE=Path(__file__).resolve().parent;sys.path.append(str(HERE.parent))
from original import *
from original import lit as lamp_light
import io,json,math,tempfile
from PIL import Image
from scipy.spatial.transform import Rotation
import runpy,pickle
def shaped(q):
 """The furniture at one level of detail. Shading its corners takes a while, so the result is kept."""
 key=hashlib.sha256(b''.join(Path(f).read_bytes() for f in(HERE/'props.py',HERE/'finish.py'))+bytes([q])).hexdigest()[:16];f=Path(tempfile.gettempdir())/('office-props-%s.pickle'%key)
 if not f.exists():d=runpy.run_path(str(HERE/'props.py'),init_globals={'Q':q},run_name='props');f.write_bytes(pickle.dumps((d['models'],d['sheet'])))
 return pickle.loads(f.read_bytes())
from concurrent.futures import ProcessPoolExecutor
import multiprocessing
with ProcessPoolExecutor(3,mp_context=multiprocessing.get_context('fork')) as pool:(FINE,big),(MID,_),(PLAIN,_)=pool.map(shaped,(2,1,0))
import grain
from hulls import hull,planes_of
from walls import make
from paint import ruts
game=HERE.parents[2]/'runtime';out=game/'public';last=json.loads((out/'office.json').read_text())
dust=json.loads((out/'map.json').read_text())
made=set()
def save(data,ext):
 f=hashlib.sha256(data).hexdigest()[:20]+'.'+ext;(out/f).write_bytes(data);made.add(f);return f
def jpg(im,q=84):
 o=io.BytesIO();im.save(o,'JPEG',quality=q);return save(o.getvalue(),'jpg')
def png(a):
 o=io.BytesIO();Image.fromarray(a).save(o,'PNG',optimize=True);return save(o.getvalue(),'png')
irradiance=lambda rgb:.048+.94*rgb/(rgb+340)
# --- surfaces -------------------------------------------------------------
SKY=np.array([-196,1380,13051.5])
size=2048
atlas=np.zeros((size,size,3),'u1');basis=np.full_like(atlas,128);x=y=row=0
groups={};backdrop={};gate={};ground=[];luxels=[]
def add(face,at=(0,0,0),into=None):
 global x,y,row
 plane,side,_,start,n,ti,di,_,styles,ofs,area,lx,ly,w,h,*_=face
 info=infos[ti];mat=materials[info[-1]];name=names[mat[3]]
 if name.startswith('tools/') or info[-2]&0x86:return
 p=polygon(face)
 if di>=0:
  desc=disp[di];num=2**desc[5]+1
  a,b1,c,d=np.roll(p,-np.argmin(np.linalg.norm(p-desc[:3],axis=1)),axis=0)
  u,v=np.meshgrid(np.linspace(0,1,num),np.linspace(0,1,num));u=u.reshape(-1,1);v=v.reshape(-1,1)
  flat=(a*(1-u)+d*u)*(1-v)+(b1*(1-u)+c*u)*v;delta=dv[desc[3]:desc[3]+len(flat)];p=flat+delta[:,:3]*delta[:,3:4]
  ids=np.arange(num*num).reshape(num,num)[:-1,:-1].flatten()[:,None];parity=(ids[:,0]//num+ids[:,0]%num)%2
  idx=(ids+np.where(parity[:,None],[0,1,num,1,num+1,num],[0,1,num+1,0,num+1,num]))
  idx=idx[:,[0,2,1,3,5,4]].flatten() # corners go round clockwise, as on every other face
 else:flat=p;idx=[i for j in range(1,n-1) for i in (0,j,j+1)]
 far=p[:,2].min()>5000
 if di>=0 and not far:
  for tri in p[idx].reshape(-1,3,3)[:,[0,2,1]]:
   if np.linalg.norm(np.cross(tri[1]-tri[0],tri[2]-tri[0]))>1e-5:ground.append(tri)
 uv=np.c_[flat,np.ones(len(p))]@np.array(info[:16]).reshape(4,4).T
 uv[:,:2]/=mat[4:6];uv[:,:2]-=np.floor(uv[:,:2].min(0))
 if di<0 and FOOTED.match(name) and abs(planes[plane][2])<.1 and upper(p,uv[:,1],np.array(planes[plane][:3])):name+='~upper'
 w+=1;h+=1
 if ofs<0:w=h=1;light=145
 else:
  raw_=np.frombuffer(L[8],'u1',w*h*4,ofs).reshape(h,w,4);light=np.rint(255*irradiance(raw_[:,:,:3]*np.exp2(raw_[:,:,3:].view('i1').astype(float))))
 if name in('glass/offlightcover','glass/blinds_illuminated','plaster/slide'):light=np.maximum(light,205)
 if x+w+2>size:x=0;y+=row;row=0
 assert y+h+2<=size,'light atlas is full'
 atlas[y:y+h+2,x:x+w+2]=np.pad(light,((1,1),(1,1),(0,0)),'edge') if ofs>=0 else light
 if ofs>=0 and info[-2]&0x800:
  q=np.frombuffer(L[8],'u1',3*w*h*4,ofs+w*h*4).reshape(3,h,w,4);e=(q[:,:,:,:3]@[.2126,.7152,.0722])*np.exp2(q[:,:,:,3].view('i1').astype(float))
  basis[y:y+h+2,x:x+w+2]=np.pad(np.clip(np.rint(128*(e+2)/(e.mean(0)+2)),0,255).astype('u1').transpose(1,2,0),((1,1),(1,1),(0,0)),'edge')
 # Where every patch of light on the floors and yards is, to take the props' smudged shadows out of it later.
 if ofs>=0 and not far and w>1 and h>1:
  if di>=0:
   gu,gv=np.meshgrid(np.linspace(0,num-1,w),np.linspace(0,num-1,h));from scipy.ndimage import map_coordinates as at_
   spot=np.dstack([at_(p[:,q_].reshape(num,num),[gv,gu],order=1) for q_ in range(3)]);nz=np.cross(np.gradient(spot,axis=1),np.gradient(spot,axis=0));nz/=np.maximum(np.linalg.norm(nz,axis=2),1e-9)[...,None];nz*=np.sign(nz[...,2:]+1e-9)
  else:
   nn=np.array(planes[plane][:3]);A_=np.array([info[8:11],info[12:15],planes[plane][:3]]);gu,gv=np.meshgrid(np.arange(w)+lx-info[11],np.arange(h)+ly-info[15])
   spot=np.dstack([gu,gv,np.full(gu.shape,planes[plane][3])])@np.linalg.inv(A_).T+at;nz=np.broadcast_to(nn,spot.shape)
  if nz[...,2].mean()>.35:luxels.append((x+1,y+1,w,h,spot,nz))
 lux=np.hstack((u*(w-1),v*(h-1))) if di>=0 else np.clip(uv[:,2:]-[lx,ly],0,[w-1,h-1])
 uv[:,2:]=([x+1.5,y+1.5]+lux)/size;x+=w+2;row=max(row,h+2)
 alpha=delta[:,4]/255 if di>=0 else np.zeros(len(p))
 (into if into is not None else backdrop if far else groups).setdefault(name,[]).append(np.c_[p-SKY if far else p+at,uv,alpha][idx])
# Some walls have dirt painted along their foot. Where the map stacks two pictures, only the lower one stands on a floor.
FOOTED=re.compile(r'brick/offwlld$|concrete/concretewall0(41|1|6)')
floors=[]
for f in faces[models[0][10]:models[0][10]+models[0][11]]:
 if planes[f[0]][2]>.7 and not names[materials[infos[f[5]][-1]][3]].startswith('tools/'):q=polygon(f);floors.append((q[:,:2].min(0),q[:,:2].max(0),planes[f[0]][:4]))
def upper(p,v,n):
 """Whether the lower edge of the picture (v is 1 there) hangs in the air instead of standing on a floor."""
 if v.max()<.86:return False
 low=p[v>v.max()-.02];hits=0
 for k in(.2,.5,.8):
  x,y,z=low[0]*(1-k)+low[-1]*k+np.array([n[0],n[1],0])*6
  hits+=any((lo<=[x,y]).all() and (hi>=[x,y]).all() and abs((q[3]-q[0]*x-q[1]*y)/q[2]-z)<18 for lo,hi,q in floors)
 return not hits
for f in faces[models[0][10]:models[0][10]+models[0][11]]:add(f)
for e in entities:
 # Panes are drawn by the game. Trims, dust covers and slides are only for show.
 if e.get('classname')=='func_illusionary':
  m=models[int(e['model'][1:])]
  for f in faces[m[10]:m[10]+m[11]]:add(f,np.array([*map(float,e.get('origin','0 0 0').split())]))
door=next(e for e in entities if e.get('classname')=='func_door');door_at=np.array([*map(float,door['origin'].split())]);door_model=models[int(door['model'][1:])]
for f in faces[door_model[10]:door_model[10]+door_model[11]]:add(f,door_at,gate)
print('atlas rows',y+row)
info={}
for m in materials:info.setdefault(names[m[3]],(m[4],m[5],[255*max(0,v)**(1/2.2) for v in m[:3]]))
normals={};textures={}
for name in dict.fromkeys([*groups,*backdrop,*gate]):
 # Snow is snow, whatever shows through it elsewhere, so that where two kinds meet there is no seam.
 if name.startswith('ground/'):name_='ground/snow01'
 else:name_=name
 im,n=make(name_,*info[name_.partition('~')[0]]);textures[name]=jpg(im,76 if im.width*im.height>600000 else 84)
 if n:normals[name]=jpg(n,78)
# Grain without a direction, for the close-ups of plaster and concrete.
plain=textures['ground/plain']=jpg(make('ground/plain',*info['ground/snow01'])[0],76)
layers={'ground/blendsnow_conc':textures.get('concrete/concretefloor006a'),
 'ground/blendsnow_asphault':jpg(make('concrete/asphalt',512,512,(74,76,80))[0]),
 'ground/blendsnow_tracks':jpg(ruts(make('ground/snow01',*info['ground/snow01'])[0]))}
# The original turns and mirrors the snow from one piece of ground to the next. Lay it one way: a repeat is this long.
laid={k:128 for k in groups if k.startswith('ground/')}
def geometry(g):
 a=[np.concatenate(v).astype('<f4') for v in g.values()]
 return a,save(np.concatenate(a).tobytes(),'bin'),[[k,len(v),textures[k]] for k,v in zip(g,a)]
# Windows that never break are drawn last, because one sees through them.
clear={k:groups.pop(k) for k in('glass/offwndwc',)}
geom,geo,ranges=geometry(groups);_,clearGeo,clearRanges=geometry(clear);_,far,farRanges=geometry(backdrop);_,gateGeo,gateRanges=geometry(gate)
# --- solids -----------------------------------------------------------------
code=lambda name:-2-['concrete','wood','metal','metalpanel','grate','glass','plastic','cardboard','tile','brick','rock','plaster'].index(name)
used=set()
def visit(i):
 if i<0:
  a,n=leaves[-1-i];used.update(refs[a:a+n].tolist())
 else:
  for k in nodes[i][1:]:visit(k)
visit(models[0][9])
flat=[]
spans={} # solid -> bounds, where the first six planes do not say
def solid(ps,kind=0):flat.append([len(ps),kind,*np.array(ps,float).flatten()]);return len(flat)-1
def crate(lo,hi):return [[-1,0,0,-lo[0]],[1,0,0,hi[0]],[0,-1,0,-lo[1]],[0,1,0,hi[1]],[0,0,-1,-lo[2]],[0,0,1,hi[2]]]
def brush_planes(j):a,n,_=brushes[j];return [planes[q[0]][:4] for q in sides[a:a+n]]
for j in sorted(used):
 a,n,f=brushes[j]
 if f&0x20000000:solid(brush_planes(j),131072);continue # a ladder
 if not f&0x1000b or n<6:continue
 seen=[names[materials[infos[t][-1]][3]] for _,t,*_ in sides[a:a+n] if t>=0];seen=[s for s in seen if not s.startswith('tools')]
 kind=0
 if f&0x10000:kind=65536
 elif seen:
  s=max(dict.fromkeys(seen),key=seen.count).split('/')
  kind=code({'wood':'wood','metal':'metal','glass':'glass','plaster':'plaster','tile':'tile','brick':'brick'}.get(s[0],'concrete'))
  if kind==code('concrete'):kind=0
 solid(brush_planes(j),kind)
# Panes stop players until something breaks them. The garage gate rises out of the way.
panes=[]
for e in entities:
 if e.get('classname')=='func_breakable_surf':
  m=models[int(e['model'][1:])];lo,hi=np.array(m[:3])+1,np.array(m[3:6])-1;panes.append([solid(crate(lo,hi),65536),*[round(float(v),2) for v in [*lo,*hi]]])
RISE=128
lo,hi=door_at+np.array(door_model[:3])+1,door_at+np.array(door_model[3:6])-1
gate_solid=solid(crate(lo,hi),code('metal'));spans[gate_solid]=[*lo,*hi[:2],hi[2]+RISE]
# --- props --------------------------------------------------------------------
sheet=jpg(big.resize((2048,1536),Image.LANCZOS),88);sheetHigh=jpg(big,86);o=io.BytesIO();grain.sheet().save(o,'JPEG',quality=88,subsampling=0);closeUp=save(o.getvalue(),'jpg')
A={'models/props_c17/oildrum001':'models/props/de_dust/dust_rusty_barrel','models/props_vehicles/carparts_tire01a':'models/props_vehicles/carparts_tire01a',
 'models/props_vehicles/car001a_hatchback':'models/props_vehicles/car002a','models/props_junk/plasticcrate01a':'models/props_junk/plasticcrate01a',
 'models/props_junk/garbage_metalcan002a':'models/props_junk/garbage_metalcan002a','models/props_junk/garbage_milkcarton002a':'models/props_junk/garbage_milkcarton002a'}
packed=(out/dust['propBundle']).read_bytes()
o='models/props/cs_office/'
drop={'clouds','hostage'}
base=lambda k:k.split('/')[-1]
loose_=set('cardboard_box01 cardboard_box02 cardboard_box03 chair_office coffee_mug computer_caseb computer_keyboard computer_monitor computer_mouse file_box fire_extinguisher paper_towels phone projector_remote radio trash_can water_bottle'.split())
# The original lets props of 15 units and 8 kg or more block a player and be pushed about. In kg, and what it is made of.
# Weights are the original's, but for the cardboard boxes: at 3 kg nobody could stand on them.
MOVE=dict(oildrum001=(30,None),carparts_tire01a=(15,None),chair_office=(15,'plastic'),cardboard_box01=(12,'cardboard'),cardboard_box02=(8,'cardboard'),cardboard_box03=(10,'cardboard'),file_box=(25,'cardboard'),
 computer_caseb=(40,'metal'),computer_monitor=(15,'plastic'),microwave=(20,'metal'),file_cabinet1=(50,'metal'),file_cabinet2=(50,'metal'),file_cabinet3=(50,'metal'),plant01=(60,'plastic'),table_coffee=(15,'wood'),wood_pallet001a=(20,'wood'),tv_plasma=(100,'plastic'),
 trash_can=(15,'plastic'),plasticcrate01a=(10,'plastic'),metalbucket01a=(8,'metal'))
mobile=lambda k:base(k) in MOVE
placements=[]
SODA=[[505,631,-124,503,610,-141],[505,576,-124,503,555,-141]];CANS=5
for k,*q,s in statics:
 if q[2]<5000 and base(k[:-4]) not in drop:placements.append([k[:-4],*q,s])
for e in entities:
 if not e.get('classname','').startswith('prop_'):continue
 k=e['model'].lower().replace('\\','/')[:-4]
 if base(k) in drop:continue
 light=not mobile(k) and (base(k) in loose_ or '/props_junk/' in k)
 placements.append([k,*map(float,e['origin'].split()),*map(float,e.get('angles','0 0 0').split()),0 if light else 6])
for j in range(CANS*len(SODA)):placements.append(['models/props_junk/garbage_metalcan002a',-1800-20*j,-1900,-9000,0,0,0,0])
# Health, and what its pieces look and sound like.
BREAK={**{k:(10,'cardboard') for k in('cardboard_box01','cardboard_box02','cardboard_box03','file_box')},**{k:(10,'plastic') for k in('computer_monitor','phone','radio')},'plant01':(20,'pottery'),'coffee_mug':(5,'pottery'),'glassjug01':(5,'glass'),'wood_pallet001a':(50,'wood')}
# These stay where they hang until something hits them this hard.
HANG=lambda b_:0 if b_.startswith(('offpaint','offinsp','offcert','offcork','snowman_arm','snowman_hat')) else dict(tv_plasma=50,snowman_face=100,fire_extinguisher=2250).get(b_)
# Not solid in the original, but people climb on everything that looks like a box.
STAND={'paperbox_pile_01'}
bundle=bytearray();offsets={};scenery={};meshes={};levels={}
def store(name,parts):
 rows_=[]
 for tex,data in parts:
  key=hashlib.sha256(data).hexdigest()[:20]+'.bin'
  if key not in offsets:offsets[key]=[len(bundle),len(data)];bundle.extend(data)
  rows_.append([tex,key])
 return rows_
def put(name,parts):
 rows_=store(name,parts)
 scenery[name]=rows_;meshes[name]=np.concatenate([np.frombuffer(d,'<f4').reshape(-1,8) for _,d in parts])
final=[];shadows=[];standing=[];casts={};lights=[];loose=[];movers=[];fragile=[];hung=[]
stuff_of=lambda b_:'wood' if b_.startswith(('book','table','crates','sofa','bench','wood_')) else 'metal' if b_.startswith(('file_','vend','trashd','car','shelves','light_','exit_','awning','pipeset','address','handrail')) else 'plaster' if b_.startswith('snowman') else 'cardboard' if b_.startswith('paperbox') else None
CASTS=('car0','trashd','crates_out','bench','awning','snowman','lamppost','utility','tree','shrub','handrail','railing','ladder')
STANDS=('car0','trashd','crates','bench','snowman_b','lamppost','utility','tree','sofa','bookshelf','shelves','vending','table_meeting','paperbox')
for i,p in enumerate(placements):
 k=p[0];b_=base(k);name=k+'.mdl'
 # Dust's car stands 4 units higher on its wheels than the one the map was made with.
 if b_=='car001a_hatchback':p[3]-=4.3
 if k in A:
  name=A[k]+'.mdl'
  if name not in scenery:put(name,[(t,packed[dust['propOffsets'][f][0]:sum(dust['propOffsets'][f])]) for t,f in dust['scenery'][name]])
 elif name not in scenery:
  put(name,[(sheet,FINE[k].tobytes())]);levels[scenery[name][0][1]]=[store(name,[(sheet,M_[k].tobytes())])[0][1] for M_ in(MID,PLAIN)]
 v=meshes[name];R=Rotation.from_euler('ZYX',[p[5],p[4],p[6]],degrees=True).as_matrix();at=np.array(p[1:4]);world=v[:,:3]@R.T+at
 center=(world.min(0)+world.max(0))/2
 # Light at the prop: from the leaf it hangs in, a little off the wall behind it.
 for step in([0,0,0],R@[0,8,0],R@[8,0,0],[0,0,12],[0,0,-12]):
  leaf=leaf_at(center+step);cube=cubes[leaf]
  if cube.max()>0:break
 # The leaf holds what bounces about, at 255 to one of the light map. The lamps themselves come on top.
 seen=center+step if leaf_at(center+step) is not None else center
 lit=irradiance(np.array(cube)*255+lamp_light(seen)*200)
 if b_.startswith(('light_','exit_')):lit=np.maximum(lit,[.62,.62,.6])
 # Six colours, each packed into one whole number.
 lit=[int(v) for v in np.rint(np.clip(lit,0,1)*255).astype(int)@[65536,256,1]]
 parts=hull(b_,v[:,:3]) if mobile(k) or p[7]==6 and HANG(b_) is None or b_ in STAND else []
 kind=6 if parts else 0
 lights.append(lit);final.append([name,*[round(q,3) for q in p[1:7]],kind,[1,1,1]])
 if kind!=6 and (b_ in loose_ or HANG(b_) is not None or '/props_junk/' in k and 'garbage256' not in k):loose.append([len(final)-1,*[round(q,3) for q in p[1:4]],round(float(np.median(np.ptp(v[:,:3],axis=0))/2),3)])
 if b_ in BREAK:fragile.append([len(final)-1,*BREAK[b_]])
 if HANG(b_) is not None:hung.append([len(final)-1,HANG(b_)])
 tris=world.reshape(-1,3,3)
 if b_.startswith(CASTS) and at[2]>-1000:shadows.append(tris)
 if b_.startswith(STANDS) and at[2]>-1000:standing.append(tris)
 if kind!=6:continue
 axes=np.array([[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]],float)
 if mobile(k):
  # What a moving one is to a shadow: from here to there along its own upright, and this wide.
  casts[name]=[round(float(q),1) for q in (v[:,2].min()+1,v[:,2].max()-1,.5*np.sqrt(np.prod(np.ptp(v[:,:2],axis=0))))]
  kg,stuff=MOVE[b_]
  if stuff:
   # Several boxes may make up one thing: a chair has a seat to stand on, and a back.
   for q_ in parts:
    lo,hi=q_.min(0),q_.max(0)
    # World axes first, then the box itself. The game keeps the first six up to date as the prop turns.
    c=np.array([[q[j][l] for l,j in enumerate(ix)] for q in [(lo,hi)] for ix in np.ndindex(2,2,2)])@R.T+at;pl=np.vstack([axes,axes@R.T,axes@R.T,axes@R.T])
    movers.append([len(final)-1,solid(np.c_[pl,(c@pl.T).max(0)],code(stuff)),kg,[round(float(q),3) for q in (lo+hi)/2],1])
  else:
   ang=np.arange(8)*np.pi/4;ring=np.c_[np.cos(ang),np.sin(ang),np.zeros(8)];local=np.vstack([ring,ring+[0,0,1],[0,0,1],[0,0,-1]]);local/=np.linalg.norm(local,axis=1)[:,None]
   pl=np.vstack([axes,local@R.T]);lo,hi=v[:,:3].min(0),v[:,:3].max(0);movers.append([len(final)-1,solid(np.c_[pl,(world@pl.T).max(0)],-1),kg,[round(float(q),3) for q in (lo+hi)/2],0])
  continue
 for q_ in parts:
  c=q_@R.T+at;pl=np.vstack([axes,planes_of(q_)@R.T]);solid(np.c_[pl,(c@pl.T).max(0)],code(stuff_of(b_)) if stuff_of(b_) else 0)
propBundle=save(bytes(bundle),'bin')
def box_of(b_):
 q=np.array(b_[2:]).reshape(-1,4);return [-next(d for *n,d in q if n[j]==-1) for j in range(3)]+[next(d for *n,d in q if n[j]==1) for j in range(3)]
places=[]
def tree_data():
 values=[0];bounds=[];ref=places
 for b_ in flat:
  p=b_[2:];bounds.append(spans.get(len(ref)) or ([-p[3],-p[11],-p[19],p[7],p[15],p[23]] if b_[1]!=131072 else box_of(b_)));ref.append(len(values));values.extend(b_)
 for tri in ground:bounds.append([*tri.min(0),*tri.max(0)]);ref.append(-len(values));values.extend(tri.flatten())
 B=np.array(bounds);C=(B[:,:3]+B[:,3:])/2;values[0]=len(values)
 assert (B[:,3:]>=B[:,:3]-1e-6).all()
 def node(ids):
  at=len(values);values.extend([*B[ids][:,:3].min(0),*B[ids][:,3:].max(0),0,0])
  if len(ids)==1:values[at+7]=ref[ids[0]]
  else:
   c=C[ids];order=ids[np.argsort(c[:,np.ptp(c,axis=0).argmax()],kind='stable')];mid=len(ids)//2;node(order[:mid]);node(order[mid:])
  values[at+6]=len(values)
 node(np.arange(len(ref)));assert len(values)<1000000;return np.array(values,'<f4').tobytes()
collision=save(tree_data(),'bin')
for p in panes:p[0]=places[p[0]]
for m in movers:m[1]=places[m[1]]
boxes_of=lambda i:[round(float(v),2) for v in models[i][:6]]
def trigger(e):
 m=models[int(e['model'][1:])];o=[*map(float,e['origin'].split())];return [round(o[j%3]+m[j],2) for j in range(6)]
door_=dict(ref=places[gate_solid],rise=RISE,speed=float(door['speed']),at=[584,-1872,-252],near=[trigger(e) for e in entities if e.get('classname')=='trigger_once'],geo=gateGeo,ranges=gateRanges)
# --- sun ------------------------------------------------------------------------
yaw,pitch=math.radians(17),math.radians(60)
sun=[-math.cos(pitch)*math.cos(yaw),-math.cos(pitch)*math.sin(yaw),math.sin(pitch)]
from shadows import Sun
light_of=Sun(sun,np.concatenate(geom)[:,:3].reshape(-1,3,3),np.concatenate(shadows),standing)
# Every patch of light on the ground: where it is in the picture, where in the world, and which way it looks.
spots=np.concatenate([np.stack(np.mgrid[y:y+h,x:x+w],2).reshape(-1,2) for x,y,w,h,_,_ in luxels])
light_of.clean(atlas,spots,np.concatenate([q[4].reshape(-1,3) for q in luxels]),np.concatenate([q[5].reshape(-1,3) for q in luxels]),dark=lambda C,P:(C[:,2]>1.25*C[:,0])&(P[:,2]<-100))
for x,y,w,h,_,_ in luxels:atlas[y-1:y+h+1,x-1:x+w+1]=np.pad(atlas[y:y+h,x:x+w].copy(),((1,1),(1,1),(0,0)),'edge')
lightmap,directional,sunmap=png(atlas),png(basis),png(light_of.picture())
# --- navigation -------------------------------------------------------------------
nav=(root/'maps/cs_office.nav').read_bytes();pos=0
def take(f='I'):
 global pos
 v=struct.unpack_from('<'+f,nav,pos);pos+=struct.calcsize('<'+f);return v[0] if len(v)==1 else v
assert take('IIII')==(0xfeedface,16,0,len(b));take('B')
for _ in range(take('H')):
 n=take('H');pos+=n
take('B');areas={}
for _ in range(take()):
 aid,flags=take('II');corners=take('8f');adj=[]
 for side in range(4):adj.extend(take() for _ in range(take()))
 pos+=17*nav[pos]+1
 for j in range(take()):pos+=10;pos+=1+5*nav[pos]
 take('H')
 for j in range(2):n=take();pos+=4*n
 pos+=24;n=take();pos+=5*n+4;areas[aid]=[corners,adj]
(game/'office-nav.json').write_text(json.dumps(areas))
spot=lambda c:[[*map(float,e['origin'].split()),float(e.get('angles','0 0 0').split()[1])] for e in entities if e.get('classname')==c]
zone=lambda i:list(models[i][:6])
# The weapons, players and sounds are the ones in map.json. Pack the images they need with ours.
names_=set(json.dumps({k:dust[k] for k in('actors',)}).replace('"',' ').split())|{v for k,v in dust['normals'].items() if k.startswith('bare/')}
own=[f for f in dust['slices'] if f in {q.strip(',[]') for q in names_}]
old=(out/dust['images']).read_bytes();images=bytearray();slices={}
for f in dict.fromkeys([*textures.values(),*normals.values(),*layers.values(),sheet,closeUp,*own]):
 d=(out/f).read_bytes() if f not in dust['slices'] else old[dust['slices'][f][0]:sum(dust['slices'][f])];slices[f]=[len(images),len(d)];images.extend(d)
# The hostages stay as they are.
people=last['people'];made.add(people['file']);packed_=(out/last['images']).read_bytes()
for f,_ in people['list']:a,n=last['slices'][f];slices[f]=[len(images),n];images.extend(packed_[a:a+n])
pack=save(bytes(images),'bin')
# These are inside the pack.
for f in {*textures.values(),*normals.values(),*layers.values(),sheet,closeUp}:(out/f).unlink();made.discard(f)
# Which pictures may slide along themselves so that nobody sees them repeat: steps across, steps down (whole bricks,
# tiles or panels), and how far down the picture that goes. None for doors and windows, which only share the tone.
SLIDE=[(r'plaster/offw(llc|llg|lld|lle|ndwa)',None),(r'plaster/offwll[fh]',None),(r'plaster/offw',(64,0,1)),(r'brick/offwll(d|b|bedge)$',(5,0,1)),(r'concrete/concretewall041',(5,0,1)),(r'brick/offwll[ac]',(11,0,1)),
 (r'concrete/(concretewall021|offwll)',(64,0,1)),(r'concrete/concretewall',(2,0,1)),(r'concrete/(concretefloor|offflr)',(16,16,1)),(r'concrete/offceilinga',(2,0,1)),(r'concrete/offceiling',(16,16,1)),(r'carpet/offflra',(6,6,1)),(r'carpet',(16,16,1)),(r'ground',(16,16,1)),(r'.*ceilingtile',(4,4,1))]
def slide(name):
 if name=='plaster/offwllc':return [64,0,.68]
 for q,v in SLIDE:
  if re.match(q,name):return list(v or (0,0,0))
vary={k:v for k in groups if (v:=slide(k))};print('vary',vary)
# How much of the close-up grain shows. Painted walls are smooth.
def grit(k):
 if re.match(r'(ground|carpet/offflrb|concrete/(offflr|concretefloor|offwllat)|wood/offpart)',k):return k
 return [k,plain,.8 if k.startswith('plaster') else 1.3 if '041' in k or k=='brick/offwlld' else 2]
m=dict(name='Classic Office',geo=geo,renderGeo=geo,lightmap=lightmap,directional=directional,ranges=ranges,normals={**{k:v for k,v in dust['normals'].items() if k.startswith('bare/')},**normals},layers=layers,
 far=dict(geo=far,ranges=farRanges),panes=dict(geo=clearGeo,ranges=clearRanges),vary=vary,laid=laid,images=pack,slices=slices,props=final,scenery=scenery,propBundle=propBundle,propOffsets=offsets,decor={},cutout=[],lights={},sides=lights,levels=levels,sheet=sheet,sheetHigh=sheetHigh,grain=closeUp,sunlight=[325,308,247],fine=[grit(k) for k in groups if re.match(r'(plaster/offw|concrete/(concrete|offwll|offceil|offflr|base)|brick|ground|carpet|wood/offpart)',k)],loose=loose,
 collision=collision,baseCollision=None,sunmap=sunmap,sun=[round(q,5) for q in sun],sunField=light_of.field,sunSpan=[light_of.span,light_of.range],shade=light_of.shade,casts=casts,sky=None,skyColors=[[.80,.85,.90],[.42,.56,.72]],haze=[.74,.79,.84],blend=layers['ground/blendsnow_conc'],
 spawns=[spot('info_player_terrorist'),spot('info_player_counterterrorist')],zones={'*3':zone(20),'*4':zone(21)},movers=movers,fragile=fragile,hung=hung,glass=panes,gate=door_,soda=[[*q,[l[0] for l in loose if l[3]==-9000][j*CANS:(j+1)*CANS]] for j,q in enumerate(SODA)],rescue=[zone(22),zone(23)],hostages=spot('hostage_entity'),people=people)
(out/'office.json').write_text(json.dumps(m,separators=(',',':')))
(out/'office-radar.json').write_text(json.dumps([[round(v) for v in a[0][:5]] for a in areas.values()]))
print('spawns',[len(s) for s in m['spawns']],'props',len(final),'loose',len(loose),'solids',len(flat),'ground',len(ground),'areas',len(areas),'pos',pos,len(nav))
print({f:(out/f).stat().st_size for f in sorted(made)},'office.json',(out/'office.json').stat().st_size)
# Remove files of earlier runs only.
record=HERE/'made.json'
for f in set(json.loads(record.read_text()) if record.exists() else [])-made:(out/f).unlink(missing_ok=True)
record.write_text(json.dumps(sorted(made))+'\n')
