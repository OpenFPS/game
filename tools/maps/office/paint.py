"""Our own paintings of the office's walls, floors and doors. Layout and proportions were measured
against the original; every pixel here is drawn by this file. Returns color (0-255) and heights."""
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from scipy.ndimage import gaussian_filter,map_coordinates
from scipy.spatial import cKDTree
rng=lambda s:np.random.default_rng(sum(map(ord,s))*7919%2**31)
def soft(r,H,W,s):
 """Noise that repeats, mean 0 and spread 1. Wide blurs are made small and enlarged."""
 s=np.broadcast_to(s,2);k=max(1,int(min(s)/3));a=gaussian_filter(r.normal(0,1,(-(-H//k),-(-W//k))),np.maximum(s/k,.01),mode='wrap')
 if k>1:
  y,x=np.mgrid[0:H,0:W];a=map_coordinates(a,[y*a.shape[0]/H,x*a.shape[1]/W],order=1,mode='grid-wrap')
 return (a-a.mean())/(a.std()+1e-9)
def cloud(r,H,W,s=60,n=5):return sum(soft(r,H,W,s/2**i)*.6**i for i in range(n))/1.25
def step(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def mix(c,to,m):return c*(1-m[...,None])+np.asarray(to,float)*m[...,None]
def cracks(r,H,W,n,warp=14):
 """Distance to the nearest edge between random cells, in pixels, repeating."""
 p=r.uniform(0,1,(n,2))*[H,W];q=np.concatenate([p+[i*H,j*W] for i in(-1,0,1) for j in(-1,0,1)]);y,x=np.mgrid[0:H,0:W].astype(float)
 y+=warp*soft(r,H,W,18)+warp*.35*soft(r,H,W,5);x+=warp*soft(r,H,W,18)+warp*.35*soft(r,H,W,5);d,_=cKDTree(q).query(np.dstack([y,x]).reshape(-1,2),k=2);return ((d[:,1]-d[:,0])/2).reshape(H,W)
def masonry(r,H,W,edges,bw,gap,rough=.5,jig=.0):
 """Straight rows between the given heights (0-1), with crumbs off their edges. Gives a mask, two numbers per stone,
 and the distance to the joint in pixels."""
 y,x=np.mgrid[0:H,0:W].astype(float);E=np.rint(np.array(edges)*H);row=np.clip(np.searchsorted(E,y,side='right')-1,0,len(E)-2)
 per=max(1,round(W/bw));real=W/per;off=(row%2)*.5*real+(r.uniform(-jig,jig,len(E))*real)[row];col=np.floor((x+off)/real).astype(int)%per;fx=(x+off)%real
 fy=np.minimum(y-E[row]+.5,E[row+1]-y-.5);fx=np.minimum(fx,real-fx)
 # Round the corners a little, then crumble the edge.
 k=gap*1.2;e=np.where((fx<k+gap*.5)&(fy<k+gap*.5),k+gap*.5-np.hypot(k+gap*.5-fx,k+gap*.5-fy),np.minimum(fx,fy))+rough*(.6*soft(r,H,W,2.2)+.5*soft(r,H,W,5))
 tones=[]
 for _ in range(2):
  # Even spread: no two like stones side by side, so no patches to spot from afar.
  t=r.normal(0,1,(len(E),per));t=.75*t-.25*(np.roll(t,1,1)+np.roll(t,-1,1)+np.roll(t,1,0))*.6;tones.append((t/t.std())[row,col])
 return step(gap*.5-.7,gap*.5+.9,e),tones[0],tones[1],e
def grain(r,H,W,k=26,knot=0,size=(260,18)):
 """Lines of plain-sawn wood that run down the picture."""
 y,x=np.mgrid[0:H,0:W].astype(float);f=x/W*k+1.5*soft(r,H,W,size)+.5*soft(r,H,W,(90,9))
 for _ in range(knot):
  cy,cx,a=r.uniform(.12,.9)*H,r.uniform(.15,.85)*W,r.uniform(1.6,3);d=np.hypot((y-cy)/(W*.24),(x-cx)/(W*.09));f+=a*2.2*np.exp(-d*d)
 ring=.5+.5*np.sin(2*np.pi*f);return ring**3,soft(r,H,W,(40,.9)),f
def board(r,H,W,rgb,k=7,knot=0,dark=.72):
 ring,pore,_=grain(r,H,W,k,knot);c=np.ones((H,W,3))*np.array(rgb,float);c*=(1-(1-dark)*.7*ring+.022*pore+.05*soft(r,H,W,(200,60)))[...,None];c*=1+np.array([.03,0,-.04])*soft(r,H,W,(160,50))[...,None];return c
CREAM=(196,195,184);OAK=(146,99,60)
def plaster(r,H,W,skirt=False,cornice=False):
 """Smooth painted plaster: the wash of the roller, hardly any stains. The rest is for the light to do."""
 c=np.ones((H,W,3))*np.array(CREAM,float);c*=(1+.007*soft(r,H,W,9)+.006*soft(r,H,W,1.1)+.006*soft(r,H,W,(26,5)))[...,None];return c,.10*soft(r,H,W,1.2)+.10*soft(r,H,W,3.5)
def panelling(r,H,W,c,b,v0=.685):
 """Slats of wood below, with a rail above them and a skirting board."""
 y,x=np.mgrid[0:H,0:W];V=y/H;edge=[0]
 while edge[-1]<W-16:edge.append(edge[-1]+r.choice([.018,.026,.032,.038])*W)
 edge[-1]=W;E=np.array(edge);i=np.clip(np.searchsorted(E,x[0]+.5)-1,0,len(E)-2);tone=r.normal(1,.17,len(E)).clip(.62,1.3);warm=r.normal(0,.06,len(E));d=np.minimum(x[0]-E[i],E[i+1]-x[0])
 slat=board(r,H,W,(128,84,52),14,0,.62)*tone[i][None,:,None]*(1+np.array([1,0,-1.4])[None,None]*warm[i][None,:,None]);groove=step(0,4,d)[None];slat*=(.34+.66*groove)[...,None]
 rail=np.swapaxes(board(r,W,H,(152,96,52),9,0,.7),0,1);skirt=np.swapaxes(board(r,W,H,(140,92,50),9,2,.62),0,1)
 a,b0,s=v0,v0+.043,.957;low=V>a;israil=(V>a)&(V<b0);isskirt=V>s
 w=np.where(israil[...,None],rail,np.where(isskirt[...,None],skirt,slat));w*=(1-.55*np.exp(-np.clip(V-b0,0,1)*H/9)*(V>=b0)*(V<s)-.35*np.exp(-np.abs(V-s)*H/3)+.3*np.exp(-((V-a)*H-3)**2/5))[...,None]
 c=mix(c,(150,144,126),.30*np.exp(-np.clip(a-V,0,1)/.035)*(V<a))
 return np.where(low[...,None],w,c),np.where(low,np.where(israil,7,np.where(isskirt,6,3.5*groove)),b)
def cornice(r,H,W,c,b,wood):
 V=np.mgrid[0:H,0:W][0]/H;m=V<.022;top=np.swapaxes(board(r,W,H,(148,92,48),7),0,1) if wood else np.ones((H,W,3))*np.array((200,197,186.))
 c=np.where(m[...,None],top,c)*(1-.42*np.exp(-np.abs(V-.024)*H/3.5))[...,None];return c,np.where(m,5,b)
def base(r,H,W,c,b):
 V=np.mgrid[0:H,0:W][0]/H;m=V>.953;c=mix(c,(150,144,126),.26*np.exp(-np.clip(.953-V,0,1)/.03)*(V<.953));t=np.ones((H,W,3))*np.array((62,66,68.))*(1+.05*soft(r,H,W,2)+.06*soft(r,H,W,30))[...,None]
 t*=(1+.5*np.exp(-((V-.957)*H)**2/6))[...,None];return np.where(m[...,None],t,c),np.where(m,4,b)
def door(r,H,W,c,b,x0,x1,y0,leaves=1,handle=True,steel=False,frame=.017):
 """One or two leaves in a painted steel frame that reach down to the floor."""
 y,x=np.mgrid[0:H,0:W];U=x/W;V=y/H;f=frame;out=(U>x0-f)&(U<x1+f)&(V>y0-f);inside=(U>x0)&(U<x1)&(V>y0);e=np.minimum(np.minimum(U-x0+f,x1+f-U),V-y0+f)*W
 shade=np.exp(-np.maximum(np.maximum(np.maximum(x0-f-U,U-x1-f),y0-f-V),0)*W/9)*~out;c=c*(1-.28*shade)[...,None]
 c=np.where(out[...,None],np.array((186,186,188.))*(1+.26*np.exp(-(e-2.5)**2/6)-.28*np.exp(-(e-f*W+2)**2/10)+.02*soft(r,H,W,2))[...,None],c);b=np.where(out,7,b)
 if steel:
  p=np.ones((H,W,3))*np.array((198,193,196.))*(1+.03*cloud(r,H,W,120,3)+.05*step(.6,.1,V)+.01*soft(r,H,W,(60,.8)))[...,None]
 else:
  p=np.zeros((H,W,3));n=int(np.ceil((x1-x0)/leaves*W))+4
  for k in range(leaves):
   q=board(r,H,n,OAK,5,4,.8);s=int((x0+(x1-x0)/leaves*k)*W);z=min(W-s,n);p[:,s:s+z]=q[:,:z]
  p*=(.9+.16*step(1,.2,V)-.16*step(.8,1,V))[...,None]
 d=np.minimum(np.minimum(U-x0,x1-U),V-y0)*W;gap=np.exp(-(d/2.6)**2)
 if leaves>1:gap=np.maximum(gap,np.exp(-((U-(x0+x1)/2)*W/2)**2))
 p*=(1-.72*gap)[...,None];c=np.where(inside[...,None],p,c);b=np.where(inside,3-3*gap,b)
 im=Image.fromarray(c.clip(0,255).astype('u1'));D=ImageDraw.Draw(im);s=W/1024
 if handle:
  hx=((x0+x1)/2 if leaves>1 else x1)*W-26*s;hy=.655*H
  D.rounded_rectangle([hx-52*s,hy+4*s,hx+2*s,hy+15*s],5*s,fill=(58,54,52));D.ellipse([hx-13*s,hy-13*s,hx+13*s,hy+13*s],fill=(120,122,128),outline=(62,60,60));D.rounded_rectangle([hx-52*s,hy-5*s,hx+4*s,hy+6*s],5*s,fill=(196,199,206),outline=(84,84,88));D.line([hx-46*s,hy-2*s,hx,hy-2*s],fill=(240,242,246),width=max(1,int(2*s)))
  D.ellipse([hx-8*s,hy-42*s,hx+8*s,hy-26*s],fill=(150,152,158),outline=(60,58,58));D.rectangle([hx-1.5*s,hy-38*s,hx+1.5*s,hy-30*s],fill=(40,38,38))
 if steel:
  D.rectangle([.42*W,.043*H,.58*W,.088*H],fill=(140,142,146),outline=(84,86,90),width=2)
  for i in range(4):X=(.455+i*.03)*W;D.ellipse([X-9*s,.066*H-9*s,X+9*s,.066*H+9*s],fill=(214,212,196),outline=(66,66,66))
  D.rectangle([.79*W,.475*H,.852*W,.673*H],fill=(148,152,160),outline=(92,96,104),width=2);D.rectangle([.8*W,.485*H,.842*W,.663*H],outline=(196,200,206),width=2)
  for i in range(6):D.line([.808*W,(.51+i*.011)*H,(.834-.004*(i%3))*W,(.51+i*.011)*H],fill=(74,76,82),width=2)
  for X,Y in((.814,.592),(.829,.592),(.821,.625)):D.ellipse([X*W-7*s,Y*H-7*s,X*W+7*s,Y*H+7*s],fill=(66,68,74),outline=(212,214,218))
 return np.asarray(im,float),b
def blocks(r,H,W,rgb,low=None,rust=True,scuffed=1):
 """Painted blockwork: ten straight courses, some paint gone from the joints, dirt at the foot."""
 E=[0,.1,.197,.298,.4,.5,.603,.706,.806,.904,1];m,t,t2,e=masonry(r,H,W,E,W/5,4.5,.7);y,x=np.mgrid[0:H,0:W];V=y/H;f=soft(r,H,W,1.1);pit=step(2.0,2.7,soft(r,H,W,1.6));c=np.ones((H,W,3))*np.array(rgb,float)
 if low:c=mix(c,low,(V>.603).astype(float))
 c*=(1+.022*t+.010*soft(r,H,W,12)+.012*f)[...,None];c*=1+np.array([.008,.002,-.010])*t2[...,None]
 c*=(1-.30*(1-m))[...,None];worn=soft(r,H,W,(3,7))+.5*soft(r,H,W,2);chip=np.exp(-(e/3.4)**2)*step(.7,1.5,worn);c=mix(c,(104,101,94),.6*chip);c*=(1-.12*pit)[...,None]
 # The upper edge of each block catches the light, the lower one is in its own shadow.
 edge=np.roll(m,-2,0)-np.roll(m,2,0);c*=(1+.07*edge)[...,None]
 if rust:
  band=np.exp(-np.abs(V-.1)*H/5)*step(-.6,1.2,soft(r,H,W,14));c=mix(c,(116,94,64),.42*band);run=np.clip(soft(r,H,W,(60,2.6))-1.7,0,1.2)*(V>.1)*(V<.6);c=mix(c,(170,132,84),np.clip(.26*run,0,.35))
 foot=step(.87,1.0,V)*step(-.2,.6,soft(r,H,W,5)+.6*soft(r,H,W,2)+9*(V-.955));c=mix(c,(92,90,85),.6*foot*scuffed);return c,4.2*m-1.4*chip-1.1*pit+.22*f
def bricks(r,H,W,rgb,style):
 """Brick under a coping: straight courses of small brick, or big plain blocks."""
 V=np.mgrid[0:H,0:W][0]/H;f=soft(r,H,W,1.1);z=soft(r,H,W,7);n=20 if style=='block' else 66;E=np.linspace(0,1,n+1)
 m,t,t2,e=masonry(r,H,W,E,W/5 if style=='block' else W/11,3 if style=='block' else 3,.45 if style=='block' else .55);edge=np.roll(m,-1,0)-np.roll(m,1,0)
 if style=='block':
  c=np.ones((H,W,3))*np.array((128,136,136.));c*=(1+.062*t+.02*z+.028*f)[...,None];c*=1+np.array([-.010,.002,.014])*t2[...,None];pit=step(1.9,2.6,soft(r,H,W,1.5));c*=(1-.12*pit)[...,None];c=mix(c,(104,111,108),.62*(1-m));c*=(1+.10*edge)[...,None]
  c*=(1-.22*step(.12,0,V)-.10*step(.93,1,V))[...,None];ledge=np.abs(V-.1)*H;c*=(1-.5*np.exp(-(ledge/3)**2))[...,None];return c,3*m+.3*f-.8*pit
 red=style=='red';A=np.array((112,70,60.) if red else (110,78,57.));c=np.ones((H,W,3))*A;c*=(1+.10*t+.03*z+.045*f)[...,None];c*=1+np.array([.035,0,-.03])*t2[...,None]
 c=mix(c,(74,60,54) if red else (84,76,62),.45*step(1.2,2.2,t2));c=mix(c,(136,98,82) if red else (142,96,64),.35*step(1.2,2.2,-t2));c=mix(c,(134,124,114) if red else (98,92,78),.62*(1-m));c*=(1+.16*edge)[...,None];b=2.6*m+.45*f
 if red:
  for a,z0 in((.165,.222),(.315,.375),(.945,1)): # soldier courses: bricks on end
   s=(V>a)&(V<z0);x=np.mgrid[0:H,0:W][1];per=22;k=W/per;q=x%k;j=step(1,2.8,np.minimum(q,k-q));tone=r.normal(1,.08,per)[(x/k).astype(int)%per];d=np.minimum(V-a,z0-V)*H;j=j*step(1,3.5,d)
   c=np.where(s[...,None],mix(np.ones((H,W,3))*np.array((86,79,78.) if a<.9 else (146,132,126.))*(tone*(1+.045*f+.02*z))[...,None],(142,136,128),.6*(1-j)),c);b=np.where(s,3.4*j,b);c*=(1-.4*np.exp(-np.abs(V-z0)*H/4)*(V>=z0))[...,None]
  c=mix(c,(160,142,134),.26*step(.78,.98,V))
 else:
  s=V>.945;c=np.where(s[...,None],np.array((116,108,108.))*(1+.03*z+.04*f)[...,None],c)
 cap=V<.042;c=np.where(cap[...,None],np.array((88,100,90.))*(1+.05*soft(r,H,W,(6,8))+.05*f)[...,None],c);c*=(1-.62*np.exp(-np.clip(V-.042,0,1)*H/16)*(V>=.042))[...,None];b=np.where(cap,6,b);return c,b
def slab(r,H,W,rgb,n=60,small=520,depth=.55,seams=False,blue=0):
 """Old poured floor: stains, wide cracks and a net of fine ones."""
 z=cloud(r,H,W,110,6);f=soft(r,H,W,1);c=np.ones((H,W,3))*np.array(rgb,float);c*=(1+.055*z+.055*f+.05*soft(r,H,W,3))[...,None];c*=1+np.array([.010,0,-.010])*soft(r,H,W,60)[...,None]
 e=cracks(r,H,W,small,7);net=np.exp(-(e/1.3)**2)*step(.0,1.1,soft(r,H,W,60)+.25);E=cracks(r,H,W,n//6,26);big=np.exp(-(E/2.2)**2)*step(-.6,.5,soft(r,H,W,80));k=np.maximum(.75*net,big);c=mix(c,np.array(rgb)*.36,depth*k);c=mix(c,np.array(rgb)*1.3,.18*np.exp(-((e-3.4)/1.6)**2)*(net>.02));pit=step(2.3,3,soft(r,H,W,1.7));c=mix(c,np.array(rgb)*.5,.6*pit);c=mix(c,np.array(rgb)*1.5,.5*step(2.6,3.2,soft(r,H,W,1.5)));b=.5*soft(r,H,W,2)-3*k-1.5*pit
 return c,b
def paint(name,w,h,rgb):
 # `~upper` is the same wall where it goes on above another piece of itself: nothing has gathered at its foot.
 name,_,upper=name.partition('~');k=name.split('/')[-1];r=rng(name);q=2 if max(w,h)<=512 or w==512 else 1;W,H=w*q,h*q;y,x=np.mgrid[0:H,0:W];U,V=x/W,y/H;f=lambda s=1.2:soft(r,H,W,s)
 flat=lambda c:np.ones((H,W,3))*np.array(c,float)
 if name.startswith('plaster/offw'):
  c,b=plaster(r,H,W);wood=k in('offwllc','offwndwa','offwlld','offwlle','offwllg')
  if wood:c,b=panelling(r,H,W,c,b)
  else:c,b=base(r,H,W,c,b)
  c,b=cornice(r,H,W,c,b,wood)
  if k=='offwndwa': # three tall frames
   P,_=plaster(r,H,W)
   for a in(.07,.385,.70):
    o=(U>a)&(U<a+.23)&(V>.105)&(V<.993);e=np.minimum(np.minimum(U-a,a+.23-U)*W,np.minimum(V-.105,.993-V)*H);s=np.exp(-np.maximum(np.maximum(a-U,U-a-.23)*W,np.maximum(.105-V,V-.993)*H).clip(0)/7)*~o;c*=(1-.25*s)[...,None]
    fr=o&(e<24);tone=1+.12*np.exp(-((e-4)/3)**2)-.4*np.exp(-((e-22)/3.5)**2)+.08*np.exp(-((e-14)/3)**2);c=np.where(o[...,None],np.where(fr[...,None],np.array((190,190,182.))*tone[...,None],P*(1-.35*np.exp(-(e-24).clip(0)/8))[...,None]),c);b=np.where(o,np.where(fr,6-.12*np.abs(e-12),0),b)
  elif k in('offwlld','offwllh'):c,b=door(r,H,W,c,b,.157,.843,.127,2,k=='offwllh')
  elif k in('offwlle','offwllf'):c,b=door(r,H,W,c,b,.315,.685,.127,1)
  elif k=='offwllg':c,b=door(r,H,W,c,b,.25,.75,.127,2,False,True,.024)
  return c,b
 if name=='brick/offwlld':return blocks(r,H,W,(190,194,184),(104,128,150),scuffed=not upper)
 if k.startswith('concretewall041'):return blocks(r,H,W,(186,186,184),None,k[-1]=='d',not upper)
 if name.startswith('brick/offwllb'):
  c,b=bricks(r,H,W,rgb,'block')
  if k.endswith('edge'):
   E=np.linspace(0,1,21);row=(V*20).astype(int);d=np.where(row%2,.17,.1);q_=(U<d)|(U>1-d);c=np.where(q_[...,None],mix(c,(150,152,136),.5*np.ones((H,W))),c)
  return c,b
 if name=='brick/offwllc':return bricks(r,H,W,rgb,'red')
 if name=='brick/offwlla':return bricks(r,H,W,rgb,'brown')
 if k.startswith('concretewall021') or name=='concrete/offwlla': # poured between boards, painted over
  c=flat((150,168,160) if '021' in k else (158,178,182));n=11 if '021' in k else 18;yy=(V+.004*soft(r,H,W,(8,120)))*n;d=np.minimum(yy%1,1-yy%1)*H/n;t=r.normal(0,1,n+2)[yy.astype(int).clip(0,n+1)];c*=(1+.012*t+.03*cloud(r,H,W,110,4)+.012*f())[...,None];j=np.exp(-(d/1.6)**2)*step(-.7,.6,soft(r,H,W,(6,60)));c=mix(c,(110,120,116),.4*j)
  peel=step(1.25,1.9,soft(r,H,W,(5,10))+.75*soft(r,H,W,(40,70))+.5*j);c=mix(c,(120,112,98),.7*peel);c=mix(c,(188,182,164),.4*np.clip(soft(r,H,W,(150,9))-1.2,0,1)*step(-.1,.6,V));b=1.3*soft(r,H,W,3)-2*j-2.4*peel+.25*f()
  if '021' not in k:
   m=V<.058;c=np.where(m[...,None],np.array((128,78,80.))*(1+.12*np.sin(V*H*.35)+.04*f())[...,None],c);c*=(1-.35*np.exp(-np.abs(V-.058)*H/4)-.6*step(.975,.995,V))[...,None];b=np.where(m,6,b)
  return c,b
 if k=='offwllatpsnow':
  z=cloud(r,H,W,20,4);e=np.minimum(V,1-V)*H;c=mix(flat((198,204,208))*(1+.03*z)[...,None],(168,112,112),step(.5,-.5,(e-7-4*z)/6)*.75);return c,1.2*z
 if k=='ceilingtilea':
  t=W/4;ex,ey=x%t,y%t;e=np.minimum(np.minimum(ex,t-ex),np.minimum(ey,t-ey));i=(y//t*4+x//t).astype(int);tone=r.normal(1,.012,16);warm=r.normal(0,.006,16);c=flat((196,196,188))*tone[i][...,None]*(1+np.array([1,.4,-1])*warm[i][...,None]);worm=step(1.15,1.5,soft(r,H,W,2.1)+.35*soft(r,H,W,1));c=mix(c,(128,126,116),.62*worm*(e>9));c*=(1+.01*f(1)+.012*soft(r,H,W,50))[...,None]
  bar=e<6;c=np.where(bar[...,None],np.array((186,186,174.))*(1+.1*np.exp(-((e-2)/1.8)**2))[...,None],c);c*=(1-.38*np.exp(-((e-7)/1.7)**2))[...,None];return c,np.where(bar,5,2.4*step(6,10,e)-1.6*worm)
 if name=='carpet/offflra':
  n=6;tuft=soft(r,H,W,1.5);c=flat((152,142,116))*(1+.075*tuft+.05*f(.8)+.03*soft(r,H,W,30))[...,None];a=((U+V)*n)%1;d=((U-V)*n)%1;wob=.014*np.sin((U-V)*n*2*np.pi*4);wob2=.014*np.sin((U+V)*n*2*np.pi*4);s=W/n/1.414
  l=np.minimum(np.abs(((a+wob)%1)-.5),np.abs(((d+wob2)%1)-.5))*s;rope=np.exp(-(l/4.2)**2);c=mix(c,(84,76,56),.74*rope);c*=(1+.10*np.exp(-((l-9)/3.5)**2))[...,None];return c,1.1*tuft-2.6*rope
 if name=='carpet/offflrb':
  weave=.5+.5*np.sin(x*np.pi/3)*np.sin(y*np.pi/3);t=soft(r,H,W,1);c=flat((52,68,74))*(1+.09*weave+.07*t+.055*cloud(r,H,W,90,4)+.03*soft(r,H,W,(1,40))+.03*soft(r,H,W,(40,1)))[...,None];return c,1.0*weave+.7*t
 if k in('stairsatp','stairsatpsnow'):
  n=4;v=(V*n)%1;s=H/n;nose=v<.13;g=(x/W*18)%1;row=((v-.13)*s/(W/18*.52));hx=(x/W*18+(np.floor(row)%2)*.5)%1;hy=row%1;d=np.abs(hx-.5)*1.05+np.abs(hy-.5)*.95;wire=step(.40,.47,d);lit=.72-.42*(v-.13)+.10*cloud(r,H,W,60,3)
  c=mix(flat((16,17,20)),(134,136,128),wire*np.clip(lit,.2,1));c*=1+np.array([.035,.01,-.035])*soft(r,H,W,40)[...,None];no=flat((146,145,136))*(1+.10*np.sin(v/.13*np.pi)+.06*cloud(r,H,W,30,4)-.35*(v>.112))[...,None];c=np.where(nose[...,None],no,c)
  bx=(U*8+.5*(np.floor(V*n)%2)*0+.1)%1;bolt=np.hypot((bx-.5)*W/8,(v-.06)*s);c=np.where((bolt<6)[...,None],np.array((58,56,54.))+80*np.exp(-((bolt-2)/1.8)**2)[...,None],c);b=np.where(nose,4+1.5*(bolt<6),3*wire)
  if 'snow' in k:sn=step(-.9,.7,cloud(r,H,W,60,5)+.35*soft(r,H,W,4)+.25*soft(r,H,W,1.4));c=mix(c,(206,214,222),.92*sn);b=b*(1-sn)+4*sn
  return c,b
 if k=='stairsafrnt':
  n=4;v=(V*n)%1;s=H/n;edge=v<.17;c=flat((126,126,130))*(1+.06*cloud(r,H,W,40,4)+.06*soft(r,H,W,(1,40))-.16*step(.8,1,v)-.55*np.exp(-((v-.19)*s/3.5)**2))[...,None];ru=step(-.3,.5,soft(r,H,W,(4,14))+.4*soft(r,H,W,3));no=mix(flat((188,184,166)),(74,36,24),.8*ru)*(1-.35*np.abs(v/.17-.45))[...,None];c=np.where(edge[...,None],no,c);return c,np.where(edge,4+2*np.sin(v/.17*np.pi),.4*f(2))
 if name=='ground/snow01':
  # Crust that the wind has combed one way, lit from one side, with a few brighter ridges.
  h=1.1*soft(r,H,W,(5,13))+.75*soft(r,H,W,(2.2,5))+.35*soft(r,H,W,1.1)+.9*cloud(r,H,W,46,3);g=np.roll(h,2,0)-np.roll(h,-2,0)+.5*(np.roll(h,2,1)-np.roll(h,-2,1));g/=g.std()
  c=flat((210,216,220))*(1+.017*np.clip(g,-3,3)+.012*cloud(r,H,W,70,4)+.008*soft(r,H,W,.6))[...,None];c=mix(c,(196,206,222),.35*step(.3,2.2,-g));return c,.9*h
 if name.startswith('concrete/offflrasnow'):
  c,b=slab(r,H,W,(88,86,82));z=cloud(r,H,W,70,6);s=step(-1,1.5,.75*z+.75*soft(r,H,W,3.5)+.5*soft(r,H,W,1.3));c=mix(c,(212,216,220),.95*s);c*=(1-.16*np.clip(soft(r,H,W,3)-np.roll(soft(r,H,W,3),3,0),-1,1)*s)[...,None];return c,b*(1-s)+(2.4*s+1.2*soft(r,H,W,2.4)*s)
 if name.startswith('concrete/') and ('flr' in k or 'floor' in k):return slab(r,H,W,rgb)
 if k.startswith('concretewall0'):
  c,b=slab(r,H,W,rgb,24,120,.4);d=np.minimum(U%.5,.5-U%.5)*W;c*=(1-.4*np.exp(-(d/2)**2)-.12*step(.85,1,V)*(not upper))[...,None]
  for a in(.125,.375,.625,.875):
   for o in(.2,.7):q_=np.hypot((U-a)*W,(V-o)*H);c*=(1-.5*np.exp(-(q_/6)**4))[...,None];b=b-3*np.exp(-(q_/7)**4)
  return c,b-2*np.exp(-(d/2.4)**2)
 if k in('offceilinga','offceilingb'):
  # Poured against boards. Nothing in it stands out, as the picture covers only 128 units of a ceiling many times that.
  n=11;lane=(U*n).astype(int)%n;tone=r.normal(0,1,n);tone-=tone.mean();d=np.minimum(U*n%1,1-U*n%1)*W/n
  c=flat((74,72,68))*(1+.022*tone[lane]+.035*soft(r,H,W,(16,1.6))+.03*soft(r,H,W,2.2)+.035*f())[...,None]
  pit=step(2.3,2.9,soft(r,H,W,1.7));c*=(1-.3*pit-.10*np.exp(-(d/1.3)**2))[...,None]
  j=np.minimum(np.minimum(U,1-U),np.abs(U-.5))*W;l=np.maximum(np.exp(-(j/1.8)**2)*(V>.118),np.exp(-((V-.118)*H/2)**2));l*=k[-1]=='a';c*=(1-.5*l)[...,None]
  return c,.35*soft(r,H,W,2.2)+.5*np.exp(-(d/1.6)**2)-1.2*pit-2.2*l
 if k=='drtrimb':
  c=flat((190,182,182));ln=sum(np.exp(-((U-a)*W/2)**2) for a in(.055,.2,.4,.47,.53,.64,.74,.88));li=sum(np.exp(-((U-a-.02)*W/2)**2) for a in(.055,.2,.4,.47,.53,.64,.74,.88));c*=(1-.18*ln+.06*li+.02*soft(r,H,W,(90,4)))[...,None];im=Image.fromarray(c.clip(0,255).astype('u1'));D=ImageDraw.Draw(im)
  for v in(.12,.392,.66,.914):
   D.rounded_rectangle([.77*W,(v-.021)*H,.875*W,(v+.021)*H],4,fill=(92,92,86),outline=(54,52,50))
   for j in(-.012,0,.012):D.ellipse([.805*W,(v+j)*H-3,.835*W,(v+j)*H+4],fill=(34,33,32))
  D.rounded_rectangle([.27*W,.553*H,.38*W,.63*H],3,fill=(84,86,86),outline=(46,46,46));D.rectangle([.31*W,.575*H,.36*W,.607*H],fill=(28,28,30));return np.asarray(im,float),-2*ln+1.2*li
 if k in('drtrima','drtrimc'):
  t=V if w>h else U;n=H if w>h else W;L=[.1,.24,.4,.62,.78,.92];ln=sum(np.exp(-((t-a)*n/2.2)**2) for a in L);li=sum(np.exp(-((t-a-3/n)*n/2.2)**2) for a in L);z=cloud(r,H,W,20,4);c=flat(rgb)*(1-.24*ln+.12*li+.035*z+.02*f())[...,None]
  if k[-1]=='a':c=mix(c,(92,84,78),.5*step(1.3,2,soft(r,H,W,(3,12))))
  return c,-2.5*ln+1.4*li
 if k=='ibeama':
  c=flat((116,78,62))*(1+.10*cloud(r,H,W,50,5))[...,None];pit=step(.35,.9,soft(r,H,W,4.5)+.6*soft(r,H,W,1.8));c=mix(c,(58,24,16),.82*pit);groove=np.exp(-((U-.62)*W/9)**2);hi=np.exp(-((U-.56)*W/5)**2)+np.exp(-((U-.95)*W/5)**2);c*=(1-.72*groove+.42*hi)[...,None];return c,-2*pit-6*groove+2*hi
 if k=='metaltruss017a':
  c=flat(rgb)*(1+.1*cloud(r,H,W,40,5)+.05*f())[...,None];e=np.minimum(U,1-U)*W;c*=(1+.4*np.exp(-((e-6)/4)**2)-.42*np.exp(-((e-15)/5)**2))[...,None];c=mix(c,(84,56,40),.6*step(1,1.8,soft(r,H,W,(14,5))));v=(V*8)%1;bo=np.minimum(np.hypot(e-7,(v-.5)*H/8),1e3);c=np.where((bo<5)[...,None],np.array((96,98,92.))*(1.3-.1*bo)[...,None],c);return c,3*(e<13)+2*(bo<5)
 if k=='offgaragedr':
  n=26;v=(V*n)%1;s=np.sin(v*np.pi);wear=step(.2,1,soft(r,H,W,(2,26))+.4*soft(r,H,W,2))*np.exp(-((v-.72)/.2)**2);c=flat((150,158,150))*(.72+.42*s-.5*np.exp(-((v-.97)/.05)**2)+.04*cloud(r,H,W,70,4))[...,None];c=mix(c,(78,80,76),.75*wear);ru=np.clip(soft(r,H,W,(60,5)),0,2)*step(.22,0,V);c=mix(c,(112,62,40),np.clip(.6*ru,0,.8));e=np.minimum(U,1-U)*W;c*=(1-.5*(e<8))[...,None];return c,4*s
 if k=='offelevdrsa':
  c=flat((200,194,197))*(1+.03*cloud(r,H,W,150,3)+.05*step(.35,.05,V)-.05*step(.8,1,V)+.008*soft(r,H,W,(50,.8)))[...,None];d=np.abs(U-.5)*W;j=np.exp(-(d/3.4)**2);c=mix(c,(52,46,42),.88*j);c=mix(c,(92,74,58),.7*step(2.2,2.7,soft(r,H,W,(6,2.5)))*np.exp(-d/9));return c,-3*j
 if name=='wood/offdra':
  c=np.concatenate([board(r,H,W//2,OAK,5,4,.8),board(r,H,W-W//2,(154,102,58),6,2,.84)],1)*(.94+.1*step(1,.3,V)-.12*step(.75,1,V))[...,None];d=np.minimum(np.abs(U-.5),np.minimum(U,1-U))*W;c*=(1-.7*np.exp(-(d/2.4)**2))[...,None];return c,-2*np.exp(-(d/2.6)**2)+.12*f()
 if name=='wood/offdrasd':
  c=board(r,H,W,(142,96,52),2,0,.74);c*=(1-.6*np.exp(-((U-.62)*W/2.5)**2))[...,None];im=Image.fromarray(c.clip(0,255).astype('u1'));D=ImageDraw.Draw(im)
  for v in(.11,.385,.655,.91):D.rectangle([.7*W,(v-.02)*H,.98*W,(v+.02)*H],fill=(88,88,92),outline=(40,38,38))
  D.rectangle([.08*W,.55*H,.42*W,.655*H],fill=(176,178,180),outline=(70,68,66));D.rectangle([.14*W,.585*H,.36*W,.615*H],fill=(44,44,46));return np.asarray(im,float),None
 if name=='wood/offdesktop':return board(r,H,W,(104,54,26),8,3,.66),.1*f()
 if name=='wood/offparticleboard':
  c=flat((160,134,102))*(1+.05*f(1)+.06*soft(r,H,W,(1.2,3))+.05*soft(r,H,W,(3,1.4))+.02*soft(r,H,W,30))[...,None];return c,None
 if k.startswith('curb'):
  red='red' in k;c=flat((186,84,90) if red else (168,160,156))*(1+.05*cloud(r,H,W,40,5)+.03*f())[...,None];low=V>.52;c=np.where(low[...,None],c*(.72 if red else .66),c);sc=step(.1,.9,soft(r,H,W,(5,3))+.6*soft(r,H,W,(3,24))+(V-.75)*2)*low;c=mix(c,(46,38,36),.72*sc);c*=(1+.2*np.exp(-((V-.5)*H/3)**2)-.5*(V>.965))[...,None]
  text={'curbredaparking':'NO PARKING','curbredafire':'FIRE LANE'}.get(k)
  if text:
   F=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Black.ttf',int(H*.42));L=Image.new('L',(W,H));D=ImageDraw.Draw(L);ww=sum(F.getlength(q_)+10 for q_ in text);X=(W-ww)/2
   for q_ in text:
    D.text((X,-.06*H),q_,255,font=F);X+=F.getlength(q_)+10
   A=np.asarray(L)/255.;A=A*(step(-1.6,-1.1,soft(r,H,W,2.5)));c=mix(c,(232,224,220),.94*A)
  return c,3*(1-step(.45,.6,V))-1.4*sc
 if k=='trim05':
  prof=[(0,.22,1.12,5),(.22,.28,.4,2),(.28,.46,1.28,6),(.46,.52,.35,2),(.52,.70,.72,4),(.70,.76,.4,2),(.76,.86,.86,3),(.86,1,.5,1)];c=flat((92,98,92));b=np.zeros((H,W))
  for a,z0,t,hh in prof:
   m=(V>=a)&(V<z0);g=(V-a)/(z0-a);c=np.where(m[...,None],c*(t*(1.12-.3*g))[...,None],c);b=np.where(m,hh+1.5*np.sin(g*np.pi),b)
  z=cloud(r,H,W,40,5);c*=(1+.12*z+.06*f())[...,None];c=mix(c,(54,58,44),.45*step(.3,1.4,soft(r,H,W,(14,7))));d=np.abs(U-.6)*W;c*=(1-.5*np.exp(-(d/1.6)**2))[...,None];return c,b+.4*f(2)
 if k=='base01':
  c=flat((124,124,134))*(1+.05*cloud(r,H,W,50,5)+.05*f())[...,None];tool=soft(r,H,W,(1.6,5));c*=(1+.05*tool)[...,None];d=np.minimum(np.abs(U-.13),np.abs(U-.96))*W;j=np.exp(-(d/2.6)**2);c*=(1-.5*j-.3*step(.9,1,V)+.12*np.exp(-(V*H/5)**2))[...,None];return c,tool*1.3-3*j
 if name=='glass/offwndwa': # wired factory window
  c=flat((116,132,140))*(1+.12*cloud(r,H,W,90,4))[...,None];c=mix(c,(150,128,120),.5*step(.55,.95,V));xs=[0,.2,.39,.585,.78,1];ys=[0,.32,.65,1];d=np.minimum(np.min([np.abs(U-a) for a in xs],0),np.min([np.abs(V-a) for a in ys],0))*W;c*=(1-.35*np.exp(-d/14))[...,None];m=d<8;c=np.where(m[...,None],np.array((104,66,54.))*(1+.12*cloud(r,H,W,20,4)+.25*np.exp(-((d-2)/2)**2))[...,None],c)
  g=np.minimum(np.abs((U*12.2)%1-.5)/12.2,1)*W;hh=np.min([np.abs(V-a) for a in(.1,.29,.49,.68,.88)],0)*H;c=mix(c,(58,62,74),.85*np.maximum(np.exp(-(g/2)**2)*.7,np.exp(-(hh/3)**2)));return c,3.*m
 if name=='glass/offwndwc':
  # The paler, the less one sees through. A film of dust, and faint wiping marks.
  c=flat((98,112,118))*(1+.10*soft(r,H,W,(60,9))+.05*soft(r,H,W,30))[...,None];return c,None
 if name=='glass/offlightcover':
  e=np.minimum(np.minimum(U,1-U)*W,np.minimum(V,1-V)*H);c=flat((232,234,228))*(1+.012*np.sin(x*np.pi/4)*np.sin(y*np.pi/4)-.06*np.abs(np.sin(V*np.pi*3)))[...,None];c*=(1-.18*np.exp(-e/22))[...,None];c=np.where((e<9)[...,None],np.array((196,198,196.))*(1+.12*np.exp(-((e-3)/2)**2)-.3*np.exp(-((e-9)/2)**2))[...,None],c);return c,None
 return None
def ruts(snow):
 """Tyre tracks pressed into the given picture of snow: two ruts along it, 64 units apart where it covers 128."""
 c=np.asarray(snow,float);H,W=c.shape[:2];r=rng('ruts');V,U=np.mgrid[0:H,0:W].astype(float);V/=H;U/=W
 sway=.007*np.sin(2*np.pi*V)+.004*np.sin(4*np.pi*V+1);dirt=np.array((74,67,58.))
 for at in(.26,.76):
  d=(U-at-sway+.006*soft(r,H,W,(16,3)))/.052;x=np.abs(d);inside=1-step(.78,1.12,x)
  # Slush thrown to both sides, thick in some places.
  c=mix(c,(150,146,140),.5*(1-step(.7,2.1,x))*step(-.6,1.4,soft(r,H,W,(30,9))+.5*soft(r,H,W,3)))
  c=mix(c,dirt,.9*(soft(r,H,W,1.3)>2.1+.5*np.clip(x-1,0,9))*(x<3.2))
  # The tread: blocks set at an angle on both halves, and a groove down the middle.
  k=(V*30+.9*x)%1;block=step(.1,.24,np.minimum(k,1-k)*1.6)*step(.05,.13,x)*step(.03,.1,np.abs(x-.52))
  worn=step(-1.3,.7,soft(r,H,W,(24,8))+.6*soft(r,H,W,2));c=mix(c,dirt*.62+30*(1-worn[...,None]),inside*(.62+.3*worn))
  c=mix(c,(128,124,118),inside*block*(.55-.25*worn));c*=(1+.07*inside*soft(r,H,W,1))[...,None]
  # A bank of pushed up snow catches the light.
  c=mix(c,(232,235,238),.55*np.exp(-((x-1.3)/.16)**2)*step(-.8,.8,soft(r,H,W,(12,4))))
 return Image.fromarray(np.clip(c,0,255).astype('u1'))
