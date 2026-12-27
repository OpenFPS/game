"""Compares the size of our props with those in your own copy of a Source game, or starts a new prop at the right size.

   python3 tools/maps/measure.py <game folder> office.json            every prop of a map, the worst fit first
   python3 tools/maps/measure.py <game folder> --start props_c17/oildrum001     a first draft to put into a recipe

It only reads the box around each model. No picture, shape or other part of the game is copied anywhere.
The game folder is the one that holds the *_dir.vpk files or a folder called models.
"""
import json,struct,sys
from pathlib import Path
import numpy as np
from mapfile import PUBLIC
def packed(folder):
 """Where each model lies in the game's archives: name -> (archive, offset, length, first bytes)."""
 found={}
 for index in sorted(folder.glob('*_dir.vpk')):
  d=index.read_bytes();magic,version,tree=struct.unpack_from('<3I',d)
  if magic!=0x55aa1234 or version not in(1,2):continue
  o=head=12 if version==1 else 28
  def text():
   nonlocal o
   end=d.index(b'\0',o);t=d[o:end].decode('latin1');o=end+1;return t
  while kind:=text():
   while where:=text():
    while name:=text():
     _,extra,archive,at,length,_=struct.unpack_from('<IHHIIH',d,o);o+=18;first=d[o:o+extra];o+=extra
     if kind!='mdl':continue
     source=index if archive==0x7fff else index.with_name(index.name.replace('_dir.vpk','_%03d.vpk'%archive))
     found[f'{where}/{name}.mdl'.lower()]=(source,at+(head+tree if archive==0x7fff else 0),length,first)
 return found
def header(folder,archives,name):
 """The first 128 bytes of a model hold its box."""
 loose=folder/name
 if loose.is_file():return loose.open('rb').read(128)
 if name not in archives:return None
 source,at,length,first=archives[name]
 if len(first)<128 and source.is_file():
  with source.open('rb') as f:f.seek(at);first+=f.read(min(length,128-len(first)))
 return first
def box(data):
 if not data or len(data)<128 or data[:4]!=b'IDST':return None
 b=np.array(struct.unpack_from('<6f',data,104)).reshape(2,3);return b if (b[1]>b[0]).all() else None
def compare(folder,archives,name):
 m=json.loads((PUBLIC/name).read_text());bundle=(PUBLIC/m['propBundle']).read_bytes();rows=[];missing=[]
 scale={}
 for p in m['props']:scale.setdefault(p[0],p[8] if len(p)>8 else [1,1,1])
 for prop,parts in m['scenery'].items():
  theirs=box(header(folder,archives,prop.lower()))
  if theirs is None:missing.append(prop);continue
  v=np.concatenate([np.frombuffer(bundle[o:o+n],'<f4').reshape(-1,8)[:,:3] for o,n in(m['propOffsets'][f] for _,f in parts)]);ours=np.array([v.min(0),v.max(0)])*scale.get(prop,[1,1,1])
  rows.append((np.abs(np.ptp(ours,axis=0)-np.ptp(theirs,axis=0)).max(),prop,np.ptp(ours,axis=0),np.ptp(theirs,axis=0)))
 for off,prop,ours,theirs in sorted(rows,key=lambda r:-r[0]):print('%6.1f off  %-58s ours %s  theirs %s'%(off,prop[7:-4],ours.round(1),theirs.round(1)))
 print(len(rows),'compared,',sum(r[0]<=2 for r in rows),'within 2 units.',len(missing),'not in this game:',', '.join(p[7:-4] for p in missing[:12]))
def start(folder,archives,name):
 name='models/'+name.lower().removeprefix('models/').removesuffix('.mdl')+'.mdl';b=box(header(folder,archives,name))
 if b is None:raise SystemExit(name+' is not in this game')
 corners=', '.join('%.1f'%q for q in b.flatten())
 print(f"""# {name}: {' by '.join('%.0f'%q for q in b[1]-b[0])} units
import numpy as np,shapes
from mapfile import Map,Solid,material
m=Map('map.json')
piece=shapes.box({corners})          # replace this box with the pieces the thing is made of
picture=m['ranges'][0][2]                # the name of a picture in the map's pack
m.mesh('{name}',[(picture,shapes.cover(shapes.hull(piece),64))])
m['props'].append(['{name}',0,0,0,0,0,0,6,[1,1,1]])     # x, y, z, pitch, yaw, roll
m.solids.append(Solid(shapes.solid(piece+[0,0,0]),material('wood')))   # the same x, y, z
m.save()""")
if __name__=='__main__':
 if len(sys.argv)<3:raise SystemExit(__doc__)
 folder=Path(sys.argv[1]).expanduser();archives=packed(folder)
 if sys.argv[2]=='--start':start(folder,archives,sys.argv[3])
 else:compare(folder,archives,sys.argv[2])
