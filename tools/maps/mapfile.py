"""Opens a packed map, lets a recipe change its props and colliders, and writes it back.

   from mapfile import Map
   m=Map('map.json')                       # or 'office.json'
   m.mesh('models/props/mine/bench.mdl',[('picture.jpg',vertices)])
   m.solids+=[Solid(planes)]
   m.save()

Files are named by what is in them, so only what changed gets a new name. Afterwards run `node runtime/oph-build.mjs`
when props that move have changed, and record the new files in pages/assets.lock.json.
"""
import hashlib,io,json
from pathlib import Path
import numpy as np
from PIL import Image
RUNTIME=Path(__file__).resolve().parents[2]/'runtime';PUBLIC=RUNTIME/'public'
MATERIALS=['concrete','wood','metal','metalpanel','grate','glass','plastic','cardboard','tile','brick','rock','plaster'] # materials.mjs
MOVING=-1 # stops every bullet, like a barrel
def material(name):return -2-MATERIALS.index(name) if name!='concrete' else 0
class Solid:
 """One convex piece of the world. `bounds` is only needed where the first six planes are not the box around it."""
 def __init__(s,planes,kind=0,bounds=None,note=None):s.planes=np.asarray(planes,float).reshape(-1,4);s.kind=kind;s.bounds=bounds;s.note=note
 def box(s):
  if s.bounds is not None:return list(s.bounds)
  d=s.planes[:,3];return [-d[0],-d[2],-d[4],d[1],d[3],d[5]]
class Map:
 def __init__(s,name):
  s.path=PUBLIC/name;s.data=json.loads(s.path.read_text());s.old=[]
  own=s.data;s.bundle=(PUBLIC/own['propBundle']).read_bytes();s.meshes={f:s.bundle[o:o+n] for f,(o,n) in own['propOffsets'].items()}
  s._read(np.frombuffer((PUBLIC/own['collision']).read_bytes(),'<f4'))
 def __getitem__(s,k):return s.data[k]
 def __setitem__(s,k,v):s.data[k]=v
 def _read(s,a):
  s.solids=[];s.ground=[];leaves=[];k=int(a[0])
  while k<len(a):
   if a[k+7]:leaves.append((int(a[k+7]),a[k:k+6].tolist()))
   k+=8
  s.was={}
  for ref,b in sorted((l for l in leaves if l[0]>0)):
   n=int(a[ref]);q=Solid(a[ref+2:ref+2+4*n],float(a[ref+1]),b);s.was[ref]=q;s.solids.append(q)
  for ref,_ in sorted((l for l in leaves if l[0]<0),reverse=True):s.ground.append(a[-ref:-ref+9].reshape(3,3).astype(float))
 def _tree(s):
  v=[0];bounds=[];refs=[]
  for q in s.solids:bounds.append(q.box());q.ref=len(v);refs.append(q.ref);v.extend([len(q.planes),q.kind,*q.planes.flatten()])
  for t in s.ground:bounds.append([*t.min(0),*t.max(0)]);refs.append(-len(v));v.extend(t.flatten())
  B=np.array(bounds);C=(B[:,:3]+B[:,3:])/2;v[0]=len(v);assert (B[:,3:]>=B[:,:3]-1e-3).all()
  def node(ids):
   at=len(v);v.extend([*B[ids][:,:3].min(0),*B[ids][:,3:].max(0),0,0])
   if len(ids)==1:v[at+7]=refs[ids[0]]
   else:
    c=C[ids];order=ids[np.argsort(c[:,np.ptp(c,axis=0).argmax()],kind='stable')];mid=len(ids)//2;node(order[:mid]);node(order[mid:])
   v[at+6]=len(v)
  node(np.arange(len(refs)));assert len(v)<1000000,'the engine has no room for a bigger world';return np.array(v,'<f4').tobytes()
 def _write(s,key,data,ext='bin'):
  name=hashlib.sha256(data).hexdigest()[:20]+'.'+ext;was=s.data.get(key)
  if was!=name:
   (PUBLIC/name).write_bytes(data);s.data[key]=name
   if was:s.old.append(was)
  return name
 def mesh(s,prop,parts,levels=()):
  """What a prop looks like: [(picture, vertices), ...]. `levels` are plainer versions of the first part, for farther off."""
  def keep(v):b=np.asarray(v,'<f4').tobytes();f=hashlib.sha256(b).hexdigest()[:20]+'.bin';s.meshes[f]=b;return f
  s.data['scenery'][prop]=[[picture,keep(v)] for picture,v in parts]
  if levels:s.data.setdefault('levels',{})[s.data['scenery'][prop][0][1]]=[keep(v) for v in levels]
 def picture(s,key,pixels):
  """Replaces one of the map's own pictures, like the light or the sun's."""
  o=io.BytesIO();Image.fromarray(pixels).save(o,'PNG',optimize=True);s._write(key,o.getvalue(),'png')
 def vertices(s,prop):return np.concatenate([np.frombuffer(s.meshes[f],'<f4').reshape(-1,8) for _,f in s.data['scenery'][prop]])
 def save(s):
  d=s.data;used=[f for parts in d['scenery'].values() for _,f in parts]+[f for row in d.get('decor',{}).values() for _,f in row[0]]+[f for l in d.get('levels',{}).values() for f in l]
  bundle=bytearray();d['propOffsets']={}
  for f in dict.fromkeys(used):d['propOffsets'][f]=[len(bundle),len(s.meshes[f])];bundle+=s.meshes[f]
  s._write('propBundle',bytes(bundle));s._write('collision',s._tree());s.path.write_text(json.dumps(d,separators=(',',':'),ensure_ascii=False,default=float))
  text=''.join(p.read_text() for p in PUBLIC.glob('*.json'))
  for f in s.old:
   if f not in text:(PUBLIC/f).unlink(missing_ok=True)
