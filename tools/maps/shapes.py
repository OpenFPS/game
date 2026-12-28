"""Simple solids for props and buildings: what one sees (triangles) and what one bumps into (convex pieces).

A mesh is an array of eight numbers a corner: place, normal, place on the picture. Units are the game's, z is up.
"""
import numpy as np
from scipy.spatial import ConvexHull
AXES=np.array([[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]],float)
def box(x,y,z,X,Y,Z):
 """The eight corners of a box."""
 return np.array([[a,b,c] for a in(x,X) for b in(y,Y) for c in(z,Z)],float)
def hull(points):
 """The triangles around some points, seen from outside."""
 p=np.asarray(points,float);h=ConvexHull(p);t=p[h.simplices];n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);back=(n*h.equations[:,:3]).sum(1)<0;t[back]=t[back][:,::-1];return t
def planes(points,most=22):
 """The flat sides of a convex piece as [x,y,z,distance]. Where it has many, the least useful are left out: the piece grows a little."""
 q=ConvexHull(np.asarray(points,float));e=np.unique(np.round(q.equations,5),axis=0);area={}
 for eq,a in zip(np.round(q.equations,5),q.area_facets if hasattr(q,'area_facets') else np.ones(len(q.equations))):area[tuple(eq)]=area.get(tuple(eq),0)+a
 e=sorted(area,key=lambda k:-area[k])[:most];n=np.array(e)[:,:3];return np.c_[n,(np.asarray(points)@n.T).max(0)]
def solid(points):
 """A collider: the box around it first, as the engine wants, then its own sides."""
 p=np.asarray(points,float);return np.vstack([np.c_[AXES,(p@AXES.T).max(0)],planes(p)])
def crate(points,rotation,at):
 """A collider for a box that may turn: the box of the world, then its own six sides three times over (see solids.js)."""
 p=points@rotation.T+at;n=np.vstack([AXES,*[AXES@rotation.T]*3]);return np.c_[n,(p@n.T).max(0)]
def smooth(tri,crease=40):
 """Normals for triangles: soft where faces meet at a shallow angle."""
 n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]);u=n/np.maximum(np.linalg.norm(n,axis=1),1e-9)[:,None];out=np.repeat(u[:,None],3,1);c=np.cos(np.radians(crease))
 key=np.unique(np.round(tri.reshape(-1,3)*20).astype(int),axis=0,return_inverse=True)[1].reshape(-1);order=np.argsort(key,kind='stable')
 for g in np.split(order,np.nonzero(np.diff(key[order]))[0]+1):
  f=g//3;m=(u[f]@u[f].T>c)@n[f];out[f,g%3]=m/np.maximum(np.linalg.norm(m,axis=1),1e-9)[:,None]
 return out
def cover(tri,size=128.,top=0.,crease=30):
 """A mesh with a tiling picture of `size` units laid on it from whichever side each triangle looks."""
 n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]);a=np.abs(n);uv=np.zeros((len(tri),3,2))
 for i,t in enumerate(tri):
  k=a[i].argmax();uv[i]=t[:,[0,1]] if k==2 else np.c_[t[:,1 if k==0 else 0],-t[:,2]]
 return np.concatenate([tri,smooth(tri,crease),uv/size+[0,top]],2).reshape(-1,8).astype('<f4')
def boulder(lo,hi,seed,taper=.62,levels=5,sides=9):
 """The corners of one rough standing stone that fills the given box."""
 r=np.random.default_rng(seed);lo,hi=np.array(lo,float),np.array(hi,float);mid=(lo+hi)/2;half=(hi-lo)/2;lean=r.uniform(-.14,.14,2);out=[]
 for i in range(levels):
  t=i/(levels-1);k=(1-(1-taper)*t**1.6)*(1 if 0<i<levels-1 else .93)
  a=(np.arange(sides)+r.uniform(0,1))*2*np.pi/sides+r.uniform(-.16,.16,sides);q=k*r.uniform(.88,1.04,sides)
  # Squarer than round, as rock breaks.
  c,s=np.cos(a),np.sin(a);g=1/np.maximum(np.abs(c),np.abs(s))**.55
  out.append(np.c_[mid[0]+half[0]*(q*g*c+lean[0]*t),mid[1]+half[1]*(q*g*s+lean[1]*t),lo[2]+(hi[2]-lo[2])*np.clip(t+r.uniform(-.05,.05,sides)*(0<i),0,1)])
 return np.clip(np.concatenate(out),lo,hi)
def craggy(points,seed,step=26.,rough=3.4):
 """The rock around those corners, with its faces broken up and worn. It never sticks out of the collider."""
 t=hull(points)
 for _ in range(5):
  e=np.linalg.norm(t-np.roll(t,-1,1),axis=2)
  if e.max()<step*1.6:break
  parts=[]
  for q,l in zip(t,e):
   if l.max()<step*1.6:parts.append(q[None]);continue
   k=l.argmax();a,b,c=q[k],q[(k+1)%3],q[(k+2)%3];m=(a+b)/2;parts.append(np.array([[a,m,c],[m,b,c]]))
  t=np.concatenate(parts)
 flat=t.reshape(-1,3);key,inv=np.unique(np.round(flat*8).astype(int),axis=0,return_inverse=True);inv=inv.reshape(-1);p=np.zeros((len(key),3));p[inv]=flat
 r=np.random.default_rng(seed);w=r.normal(0,1,(5,3))/34;ph=r.uniform(0,6.28,5);d=sum(np.sin(p@w[i]*2.1+ph[i]) for i in range(5))/5;d=np.clip(d+r.normal(0,.35,len(p)),-1.5,1)
 out=p-points.mean(0);p=p-out/np.maximum(np.linalg.norm(out,axis=1),1e-9)[:,None]*(rough*(1-d))[:,None];return p[inv].reshape(-1,3,3)
def visible(stones,skins,deep=10.):
 """The skins of stones that lean into each other, without the triangles that lie well inside a neighbour."""
 sides=[np.unique(np.round(ConvexHull(np.asarray(q,float)).equations,5),axis=0) for q in stones];out=[]
 for i,t in enumerate(skins):
  buried=np.zeros(len(t),bool)
  for j,e in enumerate(sides):
   if i!=j:buried|=(t@e[:,:3].T+e[:,3]<-deep).all((1,2))
  out.append(t[~buried])
 return np.concatenate(out)
