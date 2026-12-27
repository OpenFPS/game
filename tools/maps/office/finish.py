"""What every model gets after it is shaped: smooth shading, the dark of its own corners, and what it is made of.

A vertex is eight numbers: place, normal, place on the sheet. The whole part of the first sheet coordinate
says what the spot is made of (its last four bits) and how open it is (the rest, 15 is wide open, 0 is not said).
"""
import numpy as np
# 0 has no grain. Wood comes three times: its grain runs along x, y or z.
KINDS=['none','woodx','woody','woodz','paint','rough','metal','plastic','cloth','leather','card','bark','snow','gloss','leaf']
CREASE=np.cos(np.radians(48))
def smooth(v,soft):
 """Rounds the shading between faces that meet at a shallow angle. Sharp corners stay sharp."""
 T=v.reshape(-1,3,8);ids=np.nonzero(soft)[0]
 if not len(ids):return
 P=T[ids,:,:3];n=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]);unit=n/np.linalg.norm(n,axis=1)[:,None]
 key=np.unique(np.round(P.reshape(-1,3)*50).astype(int),axis=0,return_inverse=True)[1].reshape(-1)
 order=np.argsort(key,kind='stable');cuts=np.nonzero(np.diff(key[order]))[0]+1
 for group in np.split(order,cuts):
  f=group//3;u=unit[f];near=u@u.T>CREASE;m=near@n[f];l=np.linalg.norm(m,axis=1);good=l>1e-9
  T[ids[f[good]],group[good]%3,3:6]=m[good]/l[good][:,None]
def rays(n=48):
 i=np.arange(n)+.5;z=1-2*i/n;a=np.pi*(1+5**.5)*i;r=np.sqrt(1-z*z);return np.c_[r*np.cos(a),r*np.sin(a),z]
def shade(v,Q):
 """How much of the sky each corner sees past the rest of the model, within reach."""
 T=v.reshape(-1,3,8);P=T[:,:,:3];a=P[:,0];e1=P[:,1]-a;e2=P[:,2]-a
 face=np.cross(e1,e2);face/=np.maximum(np.linalg.norm(face,axis=1),1e-9)[:,None]
 pts=np.round(np.c_[v[:,:3],np.repeat(face,3,0)],2);uniq,inv=np.unique(pts,axis=0,return_inverse=True);inv=inv.reshape(-1)
 # A little inside the face, so that a neighbour which only touches the corner does not cover it.
 inner=np.zeros((len(uniq),3));inner[inv]=(v[:,:3]*.94+np.repeat(P.mean(1),3,0)*.06);n=uniq[:,3:]
 reach=np.clip(np.ptp(v[:,:3],axis=0).max()*.35,3,34);D=rays();open_=np.zeros(len(uniq));total=np.zeros(len(uniq))
 for d in D:
  c=n@d;on=np.nonzero(c>.08)[0]
  if not len(on):continue
  h=np.cross(d,e2);det=(e1*h).sum(1);ok=np.abs(det)>1e-9;A,E1,E2,H,iv=a[ok],e1[ok],e2[ok],h[ok],1/det[ok];hit=np.full(len(on),1.)
  for k in range(0,len(on),256):
   o=inner[on[k:k+256]]+n[on[k:k+256]]*.05;s=o[:,None]-A;u=(s*H).sum(2)*iv;q=np.cross(s,E1);w=(q@d)*iv;t=(q*E2).sum(2)*iv
   t=np.where((u>=0)&(w>=0)&(u+w<=1)&(t>.02),t,1e9).min(1);hit[k:k+256]=np.clip(t/reach,0,1)
  open_[on]+=c[on]*hit;total[on]+=c[on]
 return np.where(total>0,open_/np.maximum(total,1e-9),1)[inv]
def finish(v,soft,part,regions,made,Q,bake=True):
 smooth(v,soft)
 open_=shade(v,Q) if bake else None
 T=v.reshape(-1,3,8);uv=T[:,:,6:].mean(1);kind=np.zeros(len(T),int)
 for name,(u0,v0,u1,v1) in regions.items():
  if name not in made:continue
  on=(uv[:,0]>=u0-1e-6)&(uv[:,0]<=u1+1e-6)&(uv[:,1]>=v0-1e-6)&(uv[:,1]<=v1+1e-6)
  if made[name]!='wood':kind[on]=KINDS.index(made[name]);continue
  for p in np.unique(part[on]):
   q=on&(part==p);kind[q]=KINDS.index('woodx')+int(np.ptp(T[part==p][:,:,:3].reshape(-1,3),axis=0).argmax())
 v[:,6]+=np.repeat(kind,3)+(0 if open_ is None else 16*np.maximum(1,np.rint(15*open_)))
 v=v.astype('<f4');assert np.isfinite(v).all();return v
