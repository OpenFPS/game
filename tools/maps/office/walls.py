"""Our own surface textures for the office, matched to the size and average color the map file states."""
import numpy as np
from PIL import Image
from paint import paint
from scipy.ndimage import gaussian_filter,map_coordinates
def noise(r,h,w,s,wrap=True):
 a=gaussian_filter(r.normal(0,1,(h,w)),s,mode='wrap');return a/(a.std()+1e-9)
def finish_(c,bump):
 normal=None
 if bump is not None:
  bump=gaussian_filter(np.asarray(bump,float),.8,mode='wrap');gx=(np.roll(bump,1,1)-np.roll(bump,-1,1))*.5;gy=(np.roll(bump,1,0)-np.roll(bump,-1,0))*.5
  n=np.dstack([gx,gy,np.ones_like(gx)*1.6]);n/=np.linalg.norm(n,axis=2,keepdims=True);H,W=bump.shape;normal=Image.fromarray(np.rint(n*127+128).clip(0,255).astype('u1')).resize((max(1,W//2),max(1,H//2)),Image.LANCZOS)
 return Image.fromarray(np.clip(c,0,255).astype('u1')),normal
def make(name,w,h,rgb,alpha=False):
 """Color image, and heights for a normal map (or None)."""
 made=paint(name,w,h,rgb)
 if made:
  c,bump=made;to=np.array(rgb);is_=np.maximum(1,c.mean((0,1)));lum=np.array([.3,.59,.11]);one=(to@lum)/(is_@lum)
  # Pictures of several things keep their own hues; plain ones take the measured one.
  c=c*(one if name.startswith(('plaster','brick','de_')) or 'offwll' in name or 'snow' in name else to/is_)*np.ones(3);return finish_(c,bump)
 r=np.random.default_rng(sum(map(ord,name))*7919%2**31);big_=2 if name.startswith(('brick','wood/offdra')) or name.startswith('plaster') and name[-1] in 'defh' else 1;W,H=min(w*big_,512*big_),min(h*big_,512*big_);kx,ky=W/w,H/h
 y,x=np.mgrid[0:H,0:W];X,Y=x/kx,y/ky  # in texels of the original size: 4 to a unit
 c=np.ones((H,W,3))*np.array(rgb,float);bump=None
 fine=noise(r,H,W,.7);mid=noise(r,H,W,6);big=noise(r,H,W,40)
 def mul(a):nonlocal c;c=c*np.asarray(a)[...,None]
 def bricks(bw,bh,gap,tone=.09,grout=(1.12,1.1,1.06)):
  nonlocal c,bump
  row=(Y//bh).astype(int);off=(row%2)*bw/2;col=((X+off)//bw).astype(int)%max(1,round(w/bw))
  t=np.random.default_rng(5).normal(1,tone,(64,64))[row%64,col%64];ex=(X+off)%bw;ey=Y%bh
  m=np.clip(np.minimum(np.minimum(ex,bw-ex),np.minimum(ey,bh-ey))-gap/2,0,2)/2
  mul(t);c=c*m[...,None]+np.array(rgb)*np.array(grout)*(1-m[...,None])*.86;bump=m*3+.25*fine
 def boards(n,tone=.05,line=.72):
  nonlocal bump
  b=(X*n/w).astype(int);mul(np.random.default_rng(9).normal(1,tone,n)[b%n]);e=(X*n/w)%1;m=np.clip(np.minimum(e,1-e)*w/n-1,0,1);mul(line+(1-line)*m);bump=2*m
 def grain(axis=0,k=.07):mul(1+k*np.sin((X if axis==0 else Y)*.09+1.6*noise(r,H,W,(60,8) if axis==0 else (8,60)))+k*.5*noise(r,H,W,(30,.8) if axis==0 else (.8,30)))
 k=name.split('/')[-1]
 if 'offwll' in k and name.startswith('plaster'):
  mul(1+.012*fine+.018*mid)
  if k[-1] in 'defh': # wood panels below, painted plaster above
   low=Y/h>.62;panel=np.array([118,78,48.]);wall=np.array([186,180,166.]);f=(X%128)/128;g=(Y/h-.62)/.38
   e=np.minimum(np.minimum(f,1-f)*128,np.minimum(g,1-g)*h*.38);p=.86+.14*np.clip((e-13)/3,0,1)+.2*np.exp(-((e-14)/2.5)**2)
   wood=panel*(p*(1+.07*np.sin(X*.13+1.5*mid)+.02*fine))[...,None];c=np.where(low[...,None],wood,wall*(1+.012*fine+.018*mid)[...,None])
   rim=np.abs(Y/h-.62)<.012;c=np.where(rim[...,None],panel*1.25,c);bump=np.where(low,2*p,.15*mid)
  else:
   base=Y/h>.955;c=np.where(base[...,None],np.array([96,66,44.])*(1+.05*fine)[...,None],c);edge=np.abs(Y/h-.955)<.004;mul(1-.35*edge)
 elif 'offwndwa' in k and name.startswith('plaster'):mul(1+.012*fine+.018*mid)
 elif name=='plaster/slide':
  c[:]=[236,238,240];
  for i,v in enumerate([.35,.52,.44,.7,.62,.86]):
   a=(X/w>.12+i*.13)&(X/w<.21+i*.13)&(Y/h<.86)&(Y/h>.86-.6*v);c[a]=[[52,96,160],[214,120,46]][i%2]
  c[(np.abs(Y/h-.86)<.006)&(X/w>.08)&(X/w<.92)]=[40,44,50];c[(Y/h>.08)&(Y/h<.13)&(X/w>.1)&(X/w<.62)]=[52,62,82]
 elif name.startswith('brick'):
  if 'floor' in k:bricks(64,32,3,.1,(.7,.7,.7))
  elif k=='offwlld':bricks(128,64,5,.045,(.78,.79,.8)) # painted blocks
  else:bricks(64,h/round(h/22),4,.075)
  mul(1+.035*fine+.05*big)
  if k.endswith('edge'):mul(.96+.1*(np.minimum(X%64,64-X%64)>4))
 elif name.startswith('carpet'):
  mul(1+.12*fine+.05*noise(r,H,W,2)+.02*big)
  if k.endswith('b'):mul(1+.05*(((X//128)+(Y//128))%2-.5))
 elif 'ceilingtile' in k:
  t=256;ex=X%t;ey=Y%t;e=np.minimum(np.minimum(ex,t-ex),np.minimum(ey,t-ey));mul(1+.02*fine);mul(1-.22*(noise(r,H,W,1.1)>2)*(e>8));mul(np.where(e<5,1.08,np.where(e<8,.74,1)));bump=np.clip(e/8,0,1)*2
 elif 'ceiling' in k:mul(1+.05*fine+.07*mid)
 elif name.startswith('ground') or 'snow' in k:
  mul(1+.012*fine+.02*mid+.018*big);bump=.5*mid+.35*fine
 elif 'offdra' in k:
  mul(1+.02*fine);grain(0,.07)
  if 'sd' not in k:
   f=X/w;g=Y/h
   for a,b_,p,q in((.14,.86,.07,.46),(.14,.86,.54,.93)):
    e=np.minimum(np.minimum(f-a,b_-f)*w,np.minimum(g-p,q-g)*h);mul(1-.42*np.exp(-(e/2)**2)+.2*np.exp(-((e-4)/1.8)**2)-.1*np.exp(-((e+5)/3)**2)*(e<0));bump=(0 if bump is None else bump)+2.2*np.clip(e/5,0,1)*(e>0)
   mul(1-.4*(np.minimum(f,1-f)*w<4))
 elif name.startswith('wood'):
  if 'particle' in k:mul(1+.1*noise(r,H,W,(1,3))+.05*fine)
  else:grain(1 if w<=256 and h>w else 0,.06);mul(1+.02*fine)
 elif 'garage' in k:
  s=Y%64;mul(.86+.2*np.clip(s/8,0,1)-.22*(s>58));mul(1+.02*fine+.05*big);bump=3*np.clip(np.minimum(s,64-s)/8,0,1)
 elif 'offelev' in k:
  f=X/w;mul(1+.03*noise(r,H,W,(40,.7)));mul(1-.6*(np.abs(f-.5)<.006)-.25*(np.minimum(f,1-f)<.05));bump=None
 elif 'metaldoor' in k:
  f=X/w;g=Y/h;e=np.minimum(np.minimum(f,1-f)*w,np.minimum(g,1-g)*h);mul(1+.02*fine+.04*mid);mul(1-.35*(e<6)+.05*(np.abs(e-9)<2));c[(f>.8)&(f<.9)&(np.abs(g-.52)<.025)]=[196,190,170]
 elif 'stairsafrnt' in k:s=Y%32;mul(.8+.3*(s<7));mul(1+.04*fine)
 elif 'stairsatp' in k:
  a=((X+Y)%32<7)&((X//32)%2==0)|((X-Y)%32<7)&((X//32)%2==1);mul(1+.2*a);mul(1+.03*fine);bump=1.4*gaussian_filter(a.astype(float),.7,mode='wrap')
 elif 'truss' in k or 'ibeam' in k:f=X/w;mul(1+.05*fine+.07*mid);mul(1+.25*(np.minimum(f,1-f)<.12)-.15*(np.abs(f-.5)<.06))
 elif 'combine' in k:s=Y%32;mul(.6+.75*(s<20));mul(1+.04*fine)
 elif 'drtrim' in k:f=X/w;mul(1+.015*fine);mul(1+.06*np.clip(np.minimum(f,1-f)*w/6-1,-1,1))
 elif 'lightcover' in k:s=np.minimum(X%16,Y%16);mul(1.04-.09*(s<2));
 elif 'blinds' in k:s=Y%16;mul(.84+.22*np.clip(s/10,0,1))
 elif name.startswith('glass'):
  f=X/w;g=Y/h;mul(1+.35*np.clip(np.sin((f+g*.6)*7+.8*big),0,1)**3);e=np.minimum(np.minimum(f,1-f)*w,np.minimum(g,1-g)*h);c[e<12]=[150,152,150]
 elif name.startswith('buildings'):
  n=max(3,round(w/64));m=max(4,round(h/56));f=(X/w*n)%1;g=(Y/h*m)%1;win=(f>.24)&(f<.76)&(g>.2)&(g<.78)
  t=np.random.default_rng(len(name)+ord(k[-1])*3).uniform(.35,.8,(32,32))[(Y/h*m).astype(int)%32,(X/w*n).astype(int)%32]
  mul(1.1+.03*fine+.04*mid);c=np.where(win[...,None],np.array([86,98,112.])*t[...,None]*1.2,c);mul(1-.16*(g>.9)+.1*((g>.78)&(g<.83)&(f>.2)&(f<.8)));c=np.where((win&(np.abs(f-.5)<.03))[...,None],np.array(rgb)*.9,c)
 elif 'address' in k:c[:]=rgb
 elif 'trim' in k or 'base0' in k:mul(1+.05*fine+.06*mid);g=Y/h;mul(1+.12*(g<.1)-.18*(g>.92));bump=1.5*np.clip(np.minimum(g,1-g)*12,0,1)+.2*fine
 elif 'curb' in k:mul(1+.05*fine+.05*mid)
 else: # poured concrete
  mul(1+.04*fine+.05*mid+.05*big);crack=np.abs(noise(r,H,W,22))<.012;mul(1-.18*crack);bump=.35*mid+.4*fine
  if 'wall041' in k or 'offwlla' in k:e=np.minimum(X%256,256-X%256);mul(1-.2*(e<2.5));bump=bump+2*np.clip(e/4,0,1)
  if 'floor' in k or 'flr' in k:e=np.minimum(np.minimum(X%256,256-X%256),np.minimum(Y%256,256-Y%256));mul(1-.2*(e<2.5))
 out=c
 if name.split('/')[0] not in('glass',) and 'slide' not in k and not(name.startswith('plaster') and k[-1] in 'defh'):out=c*(np.array(rgb)/np.maximum(1,c.mean((0,1))))
 normal=None
 if bump is not None:
  gx=(np.roll(bump,1,1)-np.roll(bump,-1,1))*.5;gy=(np.roll(bump,1,0)-np.roll(bump,-1,0))*.5
  n=np.dstack([gx,gy,np.ones_like(gx)*1.6]);n/=np.linalg.norm(n,axis=2,keepdims=True);normal=Image.fromarray(np.rint(n*127+128).clip(0,255).astype('u1')).resize((max(1,W//2),max(1,H//2)))
 return Image.fromarray(np.clip(out,0,255).astype('u1')),normal
if __name__=='__main__':
 from original import *
 from PIL import ImageDraw
 seen={}
 for m in materials:
  n=names[m[3]]
  if n not in seen and not n.startswith('tools'):seen[n]=(m[4],m[5],[255*max(0,v)**(1/2.2) for v in m[:3]])
 S=Image.new('RGB',(12*170,9*190));d=ImageDraw.Draw(S)
 for i,(n,(w,h,c)) in enumerate(sorted(seen.items())):
  im,_=make(n,w,h,c);im.thumbnail((164,164));S.paste(im,(i%12*170,i//12*190));d.text((i%12*170,i//12*190+168),n[-27:],fill='white')
 S.save('walls.jpg')
