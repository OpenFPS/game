"""The sun's shadows of a map, all of them sharp and each one once.

The light in a map file already holds a smudge for every tree and crate, sixteen units to a patch. Those are taken out,
and the props' real outlines are drawn into a picture of heights as the sun sees them. The game looks up both heights:
green is the highest prop and blue the highest wall or ground on the way to the sun. Red is something else, straight
from above: how dark the floor is close to the furniture that stands on it.
"""
import numpy as np
from scipy.ndimage import gaussian_filter,maximum_filter
from scipy.spatial import cKDTree
N=2048
def draw(surface,tris,slope,field,unit):
 """The highest place in every cell, of triangles seen along the sun."""
 n=len(surface)
 for tri in tris:
  pts=(tri[:,:2]+tri[:,2:]*slope+field[:2])/unit;(x0,y0),(x1,y1)=np.maximum(0,np.floor(pts.min(0)).astype(int)),np.minimum(n,np.ceil(pts.max(0)).astype(int))
  if x1<=x0 or y1<=y0:continue
  (a,b),(c,d)=pts[1:]-pts[0];det=a*d-b*c
  if abs(det)<.002:continue
  yy,xx=np.ogrid[y0:y1,x0:x1];xx=xx+.5-pts[0,0];yy=yy+.5-pts[0,1];u=(xx*d-yy*c)/det;v=(yy*a-xx*b)/det
  z=tri[0,2]+u*(tri[1,2]-tri[0,2])+v*(tri[2,2]-tri[0,2]);patch=surface[y0:y1,x0:x1];np.maximum(patch,z,out=patch,where=(u>=0)&(v>=0)&(u+v<=1))
class Sun:
 def __init__(self,toward,world,props,standing,low=None):
  s=np.array(toward);self.s=s;self.slope=np.array([-s[0]/s[2],-s[1]/s[2]])
  every=np.concatenate([world.reshape(-1,3),props.reshape(-1,3)]);low=every[:,2].min()-6 if low is None else low
  flat=every[:,:2]+every[:,2:]*self.slope;ends=np.vstack([flat,every[:,:2]]);lo,hi=ends.min(0)-24,ends.max(0)+24
  self.span=float(np.ceil((hi-lo).max()/64)*64);self.range=float(np.ceil((every[:,2].max()-low)/127.5)*127.5);self.field=[float(-lo[0]),float(-lo[1]),float(low)]
  fine=np.full((2*N,2*N),low,'f');draw(fine,world,self.slope,self.field,self.span/N/2);self.world=fine.reshape(N,2,N,2).max((1,3))
  fine=np.full((2*N,2*N),low,'f');draw(fine,props,self.slope,self.field,self.span/N/2);self.props=fine.reshape(N,2,N,2).max((1,3))
  # The dark at the foot of things: their outlines up to the knee, blurred.
  foot=np.full((N,N),0,'f')
  for t in standing:
   base=t[:,:,2].min();one=t[t[:,:,2].min(1)<base+22].copy();one[:,:,2]=1;draw(foot,one,np.zeros(2),self.field,self.span/N)
  k=N/self.span;self.foot=1-np.clip(.62*gaussian_filter(foot,7*k)+.38*gaussian_filter(foot,2.5*k),0,1)*.62
  print('sun: units to a cell %.2f, heights %.2f'%(self.span/N,self.range/255))
 def picture(self):
  e=lambda q:np.clip(np.rint((q-self.field[2])/self.range*255),0,255)
  return np.dstack([np.rint(self.foot*255),e(self.props),e(self.world)]).astype('u1')
 def top(self,which,at):
  c=np.clip(((at[...,:2]+at[...,2:]*self.slope+self.field[:2])/self.span*N).astype(int),0,N-1);return which[c[...,1],c[...,0]]
 def clean(self,atlas,at,P,M,near_shade=120,dark=None):
  """Takes the smudges out. What it finds in their place is the light of the nearest open ground that lies alike.
  `at` says which patch of the light picture each place P with the normal M is: see `patches`. `dark(colours,places)`
  picks the shaded ground to take the colour of shade from, where the edges of the walls' shadows will not do."""
  C=atlas[at[:,0],at[:,1]].astype(float);open_=np.zeros(len(P));near=np.zeros(len(P),bool);ring=[(0,0)]+[(r*np.cos(a),r*np.sin(a)) for r in(9,18) for a in np.arange(8)*np.pi/4]
  for dx,dy in ring:
   q=P+[dx,dy,2];open_+=self.top(self.world,q)<q[:,2]+9;near|=self.top(self.props,q)>q[:,2]+1
  open_/=len(ring);face=np.maximum(.05,M@self.s);good=(open_==1)&~near;swap=near&(open_>.35);tree=cKDTree(P[good])
  d,i=tree.query(P[swap],k=16);w=np.exp(-(d/70)**2)+1e-9;G=C[good];F=face[good]
  new=(G[i]*(w*np.clip(face[swap][:,None]/F[i],.8,1.2))[...,None]).sum(1)/w.sum(1)[:,None]
  out=C.copy();out[swap]=np.maximum(C[swap],new*np.clip(open_[swap],0,1)[:,None]);atlas[at[:,0],at[:,1]]=np.rint(np.clip(out,0,255)).astype('u1')
  # The colour of shade is that of the ground just past the edge of a wall's shadow. Rooms are darker, and not asked.
  hidden=np.nonzero(open_==0)[0];shade=hidden[dark(C[hidden],P[hidden])] if dark else hidden[tree.query(P[hidden],distance_upper_bound=near_shade)[0]<near_shade]
  self.shade=(np.median(C[shade],0)/255).round(4).tolist();print('sun: cleaned',int(swap.sum()),'of',len(P),'patches, shade',self.shade,'open',np.median(C[good],0))
def patches(geometry,size,up=.35):
 """Where each patch of the light picture lies, for all ground that faces up. `geometry` has eight numbers a corner:
 place, picture, light, and how much of the second picture shows."""
 T=geometry.reshape(-1,3,8);n=np.cross(T[:,1,:3]-T[:,0,:3],T[:,2,:3]-T[:,0,:3]);l=np.linalg.norm(n,axis=1);keep=l>1e-6;T=T[keep];n=n[keep]/l[keep][:,None];n*=np.sign(n[:,2:]+1e-12);found={}
 for t,m in zip(T[n[:,2]>up],n[n[:,2]>up]):
  uv=t[:,5:7]*size-.5;lo=np.maximum(0,np.floor(uv.min(0)-1).astype(int));hi=np.minimum(size-1,np.ceil(uv.max(0)+1).astype(int));(a,b),(c,d)=uv[1:]-uv[0];det=a*d-b*c
  if abs(det)<1e-6:continue
  yy,xx=np.mgrid[lo[1]:hi[1]+1,lo[0]:hi[0]+1];X=xx-uv[0,0];Y=yy-uv[0,1];u=(X*d-Y*c)/det;v=(Y*a-X*b)/det
  # A little past the edges too, as the picture is blended there.
  e=1.05/max(1.,np.sqrt(abs(det)));out=np.maximum(0,np.maximum(np.maximum(-u,-v),u+v-1));ok=out<=e
  for y,x,q,r,o in zip(yy[ok],xx[ok],u[ok],v[ok],out[ok]):
   if (y,x) not in found or found[y,x][0]>o:found[y,x]=(o,t[0,:3]+q*(t[1,:3]-t[0,:3])+r*(t[2,:3]-t[0,:3]),m)
 k=np.array(list(found));return k,np.array([f[1] for f in found.values()]),np.array([f[2] for f in found.values()])
