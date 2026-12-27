"""Reads the original map file (VBSP 19) from your own copy of the game: positions, light, solids, props and navigation.

Nothing of it is kept here. Say where it is with MAP_SOURCE, the folder that holds maps/cs_office.bsp and cs_office.nav."""
import os,struct,re,hashlib
from pathlib import Path
import numpy as np
if 'MAP_SOURCE' not in os.environ:raise SystemExit('Set MAP_SOURCE to the folder that holds maps/cs_office.bsp and maps/cs_office.nav')
root=Path(os.environ['MAP_SOURCE'])
b=(root/'maps/cs_office.bsp').read_bytes()
assert b[:8]==b'VBSP\x13\0\0\0'
L=[]
for i in range(64):
 o,n,v,c=struct.unpack_from('<4i',b,8+i*16)
 assert not c and min(o,n)>=0 and o+n<=len(b)
 L.append(b[o:o+n])
def rows(i,fmt):return list(struct.iter_unpack('<'+fmt,L[i]))
def string(d,i=0):return d[i:].split(b'\0')[0].decode('latin1').replace('\\','/').lower()
entities=[dict(re.findall(r'"([^"]*)"\s*"([^"]*)"',s)) for s in re.findall(r'\{([^{}]+)\}',L[0].decode('latin1'))]
models=rows(14,'9f3i')
raw=[string(L[43],o) for o, in rows(44,'i')]
# Reflections were baked into copies of a material. The copy looks like the original.
names=[re.sub(r'^maps/cs_office/(.*?)(_-?\d+){3}$',r'\1',n) for n in raw]
points=np.array(rows(3,'3f'));edges=rows(12,'HH');surf=np.frombuffer(L[13],'<i4')
infos=rows(6,'16fii');materials=rows(2,'3f5i')
disp=rows(26,'3f4i148x');dv=np.array(rows(33,'5f'))
planes=rows(1,'4fi');sides=rows(19,'Hhhh');brushes=rows(18,'iii')
nodes=rows(5,'3i20x')
# 56 bytes: contents, cluster, area, box, faces, brushes, water, then light from six sides.
leaves=[struct.unpack_from('<24xHH',L[10],56*i) for i in range(len(L[10])//56)]
cubes=[]
for i in range(len(L[10])//56):
 c=np.frombuffer(L[10],'u1',24,56*i+30).reshape(6,4)
 cubes.append(c[:,:3]*np.exp2(c[:,3:].view('i1').astype(float)))
refs=np.frombuffer(L[17],'<u2')
def leaf_at(p):
 i=models[0][9]
 while i>=0:
  k,a,c=nodes[i];pl=planes[k]
  i=a if np.dot(pl[:3],p)>=pl[3] else c
 return -1-i
faces=rows(7,'HBBihhhh4sif4iiHHI')
g=L[35];gl=[struct.unpack_from('<iHHii',g,4+16*i) for i in range(struct.unpack_from('<i',g)[0])]
sp=next(b[o:o+n] for k,_,v,o,n in gl if k==0x73707270 and v==5)
n,=struct.unpack_from('<i',sp);propnames=[string(sp,4+128*i) for i in range(n)]
o=4+128*n;o+=4+2*struct.unpack_from('<i',sp,o)[0]
statics=[]
count,=struct.unpack_from('<i',sp,o)
size=(len(sp)-o-4)//count
assert size==60 and (len(sp)-o-4)%count==0
for j in range(count):
 x,y,z,pitch,yaw,roll,index,_,_,solid=struct.unpack_from('<6f3HB',sp,o+4+size*j)
 statics.append([propnames[index],x,y,z,pitch,yaw,roll,solid])
def polygon(f):return points[[edges[abs(i)][int(i<0)] for i in surf[f[3]:f[3]+f[4]]]]
# The lamps. Kind 0 is a glowing surface, 1 a bulb, 2 a spotlight; 3 and 5 are the sun and the sky.
lamps=[dict(at=np.array(r[:3]),power=np.array(r[3:6]),n=np.array(r[6:9]),kind=r[10],stop=r[12],stop2=r[13],exp=r[14],radius=r[15],c=r[16],l=r[17],q=r[18]) for r in rows(15,'3f3f3f3i7f3i')]
content=[struct.unpack_from('<i',L[10],56*i)[0] for i in range(len(L[10])//56)]
_pl=[(*p[:4],) for p in planes]
def clear(a,b,node=None):
 """Whether nothing solid lies between two places."""
 if node is None:node=models[0][9]
 while node>=0:
  k,f,c=nodes[node];x,y,z,d=_pl[k];p=x*a[0]+y*a[1]+z*a[2]-d;q=x*b[0]+y*b[1]+z*b[2]-d
  if p>=0 and q>=0:node=f
  elif p<0 and q<0:node=c
  else:
   t=p/(p-q);m=[a[i]+(b[i]-a[i])*t for i in range(3)];s=(f,c) if p>=0 else (c,f)
   return clear(a,m,s[0]) and clear(m,b,s[1])
 return not content[-1-node]&1
SIDES=np.array([[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],float)
def lit(at,sides=SIDES,scale=1.):
 """What the lamps add on six sides (or on the given ones) of something here."""
 out=np.zeros((len(sides),3))
 for w in lamps:
  if w['kind'] not in(0,1,2):continue
  d=w['at']-at;r=max(1.,np.linalg.norm(d));d=d/r
  if w['kind']==0:f=max(0,-d@w['n'])/(r*r)
  else:
   if w['radius'] and r>w['radius']:continue
   f=1/max(1e-6,w['c']+w['l']*r+w['q']*r*r)
   if w['kind']==2:
    k=-d@w['n']
    if k<=w['stop2']:continue
    if k<w['stop']:f*=((k-w['stop2'])/(w['stop']-w['stop2']))**(w['exp'] or 1)
  p=w['power']*f*scale
  if p.max()*255<.6 and scale==1 or p.max()<=0:continue
  if clear(at,w['at']-d*2+(w['n']*2 if w['kind']==0 else 0)):out+=np.maximum(0,sides@d)[:,None]*p
 return out
