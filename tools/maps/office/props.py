"""Office furniture: own low-poly models on one drawn sheet. Units and origins follow the map's placements."""
import numpy as np,math
from PIL import Image,ImageDraw,ImageFilter
from scipy.ndimage import gaussian_filter
# Q is the level of detail: 2 near, 1 a few steps away, 0 far off. K is how many texels a drawn pixel gets.
Q=globals().get('Q',2);K=2
rng=np.random.default_rng(7)
S=2048*K;H=1536*K;sheet=Image.new('RGB',(S,H),(128,128,128));regions={};cur=[0,0,0]
GAP=8 # texels of its own edge around each part, so that far off the parts do not run together
def put(name,img):
 w,h=img.size;x,y,row=cur
 if x+w+2*GAP>S:x=0;y+=row;row=0
 assert y+h+2*GAP<=H,name
 sheet.paste(Image.fromarray(np.pad(np.asarray(img.convert('RGB')),((GAP,GAP),(GAP,GAP),(0,0)),'edge')),(x,y))
 regions[name]=((x+GAP+.5)/S,(y+GAP+.5)/H,(x+GAP-.5+w)/S,(y+GAP-.5+h)/H);cur[:]=[x+w+2*GAP,y,max(row,h+2*GAP)]
def blot(w,h,k):
 """Soft blotches, about k of them across."""
 q=rng.normal(0,1,(max(2,round(k*h/w))+2,k+2)).astype('f4');q=np.asarray(Image.fromarray(q).resize((w,h),Image.BICUBIC));return (q-q.mean())/max(q.std(),1e-6)
def worn(img,relief=.5,dirt=.1,streak=0,edge=0,stain=(70,56,44)):
 """Turns a flat drawing into a surface: what is drawn gets an edge that catches the light, corners gather dirt."""
 a=np.asarray(img).astype(float);h_,w_=a.shape[:2];l=a.mean(2)
 blur=lambda m,r:gaussian_filter(m,r)
 a+=(blur(l,1.4)-np.roll(np.roll(blur(l,1.4),2,0),2,1))[:,:,None]*relief # light from the upper left
 a+=(np.minimum(l-blur(l,7),0)*relief*.5)[:,:,None]
 m=np.clip(blot(w_,h_,5)*.5+blot(w_,h_,19)*.4,0,2)*dirt
 if streak:
  run=np.asarray(Image.fromarray(rng.normal(0,1,(4,w_//3)).astype('f4')).resize((w_,h_),Image.BICUBIC));m=m+np.clip(run-.7,0,2)*streak
 if edge:
  y,x=np.mgrid[0:h_,0:w_];d=np.minimum(np.minimum(x,w_-1-x),np.minimum(y,h_-1-y));m=m+edge*np.exp(-d/(9.*K))
 m=np.clip(m,0,.85)[:,:,None];return Image.fromarray(np.clip(a*(1-m)+np.array(stain)*m*(.55+.45*a/255*2),0,255).astype('u1'))
def grain(w,h,c,seed,across=True):
 """A sawn board: long streaks, a few knots."""
 q=np.random.default_rng(seed);a=q.normal(0,1,(h,max(3,w//24))).astype('f4');g=np.asarray(Image.fromarray(a).resize((w,h),Image.BICUBIC));y,x=np.mgrid[0:h,0:w]
 b=np.sin((y+6*np.asarray(Image.fromarray(q.normal(0,1,(4,6)).astype('f4')).resize((w,h),Image.BICUBIC)))*.42+q.uniform(0,6));v=8*g+7*b
 for _ in range(q.integers(0,2)):
  kx,ky=q.uniform(.1,.9)*w,q.uniform(.25,.75)*h;v-=46*np.exp(-(((x-kx)/9)**2+((y-ky)/5)**2))
 return np.array(c)*q.uniform(.86,1.1)+v[:,:,None]*[1,.85,.66]
class Pen:
 """Draws at K times the size it is told."""
 def __init__(s,img):s.d=ImageDraw.Draw(img)
 def __getattr__(s,name):
  f=getattr(s.d,name)
  def call(at,*a,**k):
   grow=lambda q:tuple(map(grow,q)) if isinstance(q,(tuple,list)) else q*K
   if name=='rectangle' and len(at)==4:at=(at[0]*K,at[1]*K,at[2]*K+K-1,at[3]*K+K-1)
   else:at=grow(at)
   if name=='rounded_rectangle' and a:a=(a[0]*K,*a[1:])
   if name in('rectangle','line','ellipse','rounded_rectangle') and (name=='line' or k.get('outline')):k['width']=k.get('width',1)*K
   if name=='line':k.setdefault('joint','curve')
   return f(at,*a,**k)
  return call
def flat(c,w=64,h=64,n=5,grain=None):
 w*=K;h*=K;n*=.5
 a=np.ones((h,w,3))*c+rng.normal(0,n,(h,w,1))
 if grain=='wood':a+=(9*blot(w,h,3)+5*blot(w,h,14))[:,:,None]*[1,.8,.6]
 if grain=='brush':a+=rng.normal(0,7,(h,1,1))
 return Image.fromarray(np.clip(a,0,255).astype('u1'))
def swatch(name,c,**k):put(name,flat(c,**k))
for name,c,k in [('white',(222,222,216),{}),('cream',(142,143,142),{}),('grey',(124,127,134),{}),('beige',(158,152,139),{}),('dark',(52,54,58),{}),('black',(26,27,29),{}),
 ('steel',(150,154,158),dict(grain='brush')),('brass',(176,142,74),dict(grain='brush')),('red',(168,34,30),{}),('green',(54,86,52),{}),
 ('navy',(42,54,84),dict(n=8)),('sofa',(80,47,31),dict(n=7)),('cloth',(36,38,40),dict(n=6)),('oak',(150,106,66),dict(grain='wood',w=128,h=128)),('walnut',(112,74,52),dict(grain='wood',w=128,h=128)),('mahogany',(66,28,14),dict(grain='wood',w=128,h=128)),
 ('bark',(84,72,62),dict(n=16,w=64,h=128)),('card',(186,160,128),dict(n=6)),('silver',(172,176,184),{}),('ladder',(186,98,92),dict(grain='brush')),('cap',(70,54,92),dict(n=6)),('dumpblue',(80,88,104),dict(n=9)),('dumpgreen',(54,64,43),dict(n=9)),('basket',(112,114,110),dict(n=4)),('number2',(82,87,90),dict(grain='brush')),('ice',(206,222,236),dict(n=6)),('snow',(226,232,238),dict(n=4)),('orange',(214,108,28),{}),('pot',(120,70,48),dict(n=8)),
 ('glass',(150,178,186),{}),('water',(120,170,205),{}),('lamp',(255,252,240),dict(n=1)),('duct',(104,84,68),dict(grain='brush',w=128)),('rust',(116,74,50),dict(n=16)),('paper',(236,234,226),dict(n=3)),('leather',(108,72,48),dict(n=7))]:swatch(name,c,**k)
def draw(name,w,h,base,fn,n=4,**wear):
 img=flat(base,w,h,n);fn(Pen(img),w,h);put(name,worn(img,**wear) if wear else img)
def drawers(k):
 def f(d,w,h):
  for i in range(k):
   y=6+i*(h-12)//k;e=(h-12)//k-5
   d.rectangle([5,y,w-6,y+e],outline=(84,86,84),width=2);d.line([7,y+2,w-8,y+2],fill=(208,210,204))
   d.rectangle([w//2-15,y+e//3,w//2+15,y+e//3+7],fill=(66,68,70));d.rectangle([w//2-13,y+e//3-13,w//2+13,y+e//3-3],fill=(232,230,218),outline=(90,90,90))
 return f
def leaf(w=96,h=192):
 """One broad leaf, tip up: a pale midrib, side veins that curve towards the tip, and a gloss between them."""
 w*=K;h*=K;y,x=np.mgrid[0:h,0:w];a=(x+.5)/w*2-1;t=1-(y+.5)/h;side=np.abs(a)
 f=(t*13-side*2.6+.35*side*side)%1;vein=np.exp(-(np.minimum(f,1-f)/.055)**2)*(1-.55*side);swell=np.sin(np.pi*f)
 c=np.array((52,98,44.))*(1+.10*swell+.07*blot(w,h,4)+.03*blot(w,h,24)-.10*side+.10*t)[...,None]
 c=c*(1-.34*vein[...,None])+np.array((112,146,84.))*.34*vein[...,None];rib=np.exp(-(side/(.055-.035*t))**2)[...,None];c=c*(1-.7*rib)+np.array((142,166,106.))*.7*rib
 edge=np.clip((side-.93)/.07,0,1)[...,None];c=c*(1-.35*edge)+np.array((120,122,66.))*.35*edge
 return Image.fromarray(np.clip(c,0,255).astype('u1'))
put('leaf',leaf())
draw('cab4',128,376,(124,127,134),drawers(4),relief=.6,dirt=.07,edge=.12);draw('cab3',128,280,(158,152,139),drawers(3),relief=.6,dirt=.07,edge=.12)
def screen(d,w,h):
 d.rectangle([8,8,w-9,h-26],fill=(24,52,86))
 for i in range(6):d.rectangle([18,18+i*14,18+[70,52,64,38,60,46][i],24+i*14],fill=(140,176,206))
 d.rectangle([w-70,20,w-22,h-44],fill=(198,206,212));d.ellipse([w-22,h-18,w-14,h-10],fill=(90,220,110))
draw('screen',160,136,(48,50,52),screen)
def keys(d,w,h):
 for r in range(5):
  for c in range(18):
   if c in(13,):continue
   d.rectangle([5+c*10,6+r*11,12+c*10,14+r*11],fill=(120,122,124),outline=(62,64,66))
draw('keys',192,64,(88,90,92),keys,relief=.9,dirt=.05)
def pc(d,w,h):
 d.rectangle([8,10,w-9,34],fill=(178,176,166),outline=(100,100,96));d.rectangle([8,40,w-9,58],fill=(170,168,158),outline=(100,100,96));d.ellipse([w-26,80,w-12,94],fill=(90,190,100))
 for i in range(9):d.line([10,120+i*8,w-10,120+i*8],fill=(110,110,104),width=2)
draw('pc',72,200,(134,135,136),pc,relief=.8,dirt=.05,edge=.08)
def tower(d,w,h):
 for i in range(6):d.line([6,20+i*8,w-6,20+i*8],fill=(120,120,114))
draw('box',96,96,(186,160,128),lambda d,w,h:(d.rectangle([0,h//2-6,w,h//2+6],fill=(196,170,120)),d.rectangle([12,12,46,30],outline=(96,70,44),width=2)))
draw('filebox',96,72,(214,210,196),lambda d,w,h:(d.rectangle([0,0,w,16],fill=(196,192,178)),d.line([0,17,w,17],fill=(120,118,108)),d.ellipse([w//2-13,26,w//2+13,38],fill=(60,58,54)),d.rectangle([24,46,72,62],outline=(90,90,120))))
def bookcase(seed,w=192,h=384):
 q=np.random.default_rng(seed);W,H_=w*K,h*K;a=np.zeros((H_,W,3))
 y=0
 for i in range(6):
  e=H_-y if i==5 else 10*K;a[y:y+e]=grain(W,e,(112,70,42),seed*10+i);y+=H_//5
 for x0 in(0,W//2-3*K,W-6*K):a[:,x0:x0+6*K]=grain(H_,6*K,(104,64,38),seed+x0).transpose(1,0,2)
 for i in range(5):
  y0=i*H_//5+10*K;y1=(i+1)*H_//5
  for x0,x1 in((6*K,W//2-3*K),(W//2+3*K,W-6*K)):
   t=(np.arange(y1-y0)/(y1-y0))[:,None,None];a[y0:y1,x0:x1]=np.array((26,18,13))*(.5+.6*t);x=x0+2
   while x<x1-6*K:
    b=int(q.integers(4*K,10*K));t_=int(q.integers(7*K,26*K));b=min(b,x1-x)
    if q.random()<.07:x+=int(q.integers(8*K,20*K));continue
    c=np.array([[122,34,30],[36,54,88],[40,74,54],[142,112,62],[78,54,80],[186,178,158],[54,54,58],[134,76,44],[92,28,40],[70,84,96]][q.integers(0,10)])*q.uniform(.75,1.05)
    u=(np.arange(b)+.5)/b;round_=.45+.62*np.sin(np.pi*u)**.6;sp=np.tile(c*round_[:,None],(y1-y0-t_,1,1));n_=len(sp)
    for at in(.12,.2,.78):sp[int(n_*at):int(n_*at)+K]*=[1.5,1.35,.95]
    if b>5*K:sp[int(n_*.3):int(n_*.55),b//4:-b//4]=sp[int(n_*.3):int(n_*.55),b//4:-b//4]*.6+np.array([200,176,116])*.32*(q.random((int(n_*.55)-int(n_*.3),1,1))>.4)
    a[y0+t_:y1,x:x+b]=sp;x+=b
   a[y0:y0+12*K,x0:x1]*=np.linspace(.35,1,12*K)[:,None,None] # the shelf above shades them
 return Image.fromarray(np.clip(a+q.normal(0,2.5,a.shape[:2]+(1,)),0,255).astype('u1'))
for i in(1,2,3):put('books%d'%i,bookcase(i))
def vend(d,w,h):
 X=int(w*.7);d.rectangle([4,4,w-5,h-5],outline=(26,28,32),width=3)
 for i in range(h-84):f=1-.35*abs(i/(h-84)-.4)*2;d.line([(10,12+i),(X,12+i)],fill=(int(206*f),int(30*f),int(32*f)))
 d.rectangle([10,12,X,h-72],outline=(226,220,212),width=2)
 for i in range(9):d.line([(X-8-i,h-90),(X-60-i,20)],fill=(214+i*4,60+i*18,58+i*18),width=1) # a stripe across
 for i,c in enumerate(((236,238,240),(30,64,140),(236,238,240))): # three cans
  x=20+i*30;d.rounded_rectangle([x,140,x+22,196],4,fill=c);d.rectangle([x+3,140,x+5,196],fill=tuple(min(255,v+50) for v in c));d.rectangle([x+18,142,x+22,194],fill=tuple(int(v*.6) for v in c));d.ellipse([x+4,156,x+18,172],fill=(200,28,30));d.ellipse([x,136,x+22,143],fill=(186,190,196))
 d.line([(24,60),(44,40),(64,60),(84,40),(100,56)],fill=(250,246,240),width=9);d.line([(24,84),(98,84)],fill=(250,246,240),width=4)
 for i in range(6):d.rectangle([X+10,60+i*22,w-14,74+i*22],fill=(212,216,220),outline=(20,20,22));d.rectangle([X+12,62+i*22,X+16,72+i*22],fill=(190,30,32))
 d.rectangle([X+16,206,w-20,214],fill=(12,12,12));d.rectangle([X+12,220,w-16,238],outline=(150,152,156),width=2);d.ellipse([X+20,28,X+32,40],fill=(150,152,156))
 d.rectangle([20,h-56,w-20,h-20],fill=(10,10,12));d.rectangle([20,h-56,w-20,h-52],fill=(120,122,128))
draw('vend',176,320,(56,60,66),vend,relief=.7,dirt=.05,edge=.1)
draw('tv',256,152,(150,154,164),lambda d,w,h:(d.rectangle([7,7,w-8,h-14],fill=(18,30,44)),d.polygon([(7,7),(96,7),(40,h-14),(7,h-14)],fill=(28,46,64))))
draw('microwave',128,72,(158,162,164),relief=.7,dirt=.04,edge=.06,fn=lambda d,w,h:(d.rectangle([6,8,88,h-9],fill=(34,36,38)),d.rectangle([96,10,120,22],fill=(30,80,50)),[d.rectangle([96+(i%3)*9,28+(i//3)*9,102+(i%3)*9,34+(i//3)*9],fill=(130,130,126)) for i in range(12)]))
draw('phone',72,56,(44,46,50),lambda d,w,h:([d.rectangle([32+(i%3)*11,18+(i//3)*9,40+(i%3)*11,24+(i//3)*9],fill=(190,192,190)) for i in range(12)],d.rectangle([30,5,66,14],fill=(122,146,120)),d.rounded_rectangle([5,4,24,h-5],6,fill=(28,29,32))))
draw('radio',128,64,(58,60,64),lambda d,w,h:(d.ellipse([6,14,50,58],fill=(24,24,26),outline=(150,150,150)),d.ellipse([w-51,14,w-7,58],fill=(24,24,26),outline=(150,150,150)),d.rectangle([54,8,74,22],fill=(150,190,160)),d.rectangle([54,32,74,54],fill=(120,122,126))))
draw('exit',128,64,(44,128,72),lambda d,w,h:([d.line(p,fill=(238,244,236),width=8) for p in ([(16,14),(16,50)],[(16,14),(36,14)],[(16,32),(32,32)],[(16,50),(36,50)],[(46,14),(66,50)],[(66,14),(46,50)],[(80,14),(80,50)],[(92,14),(118,14)],[(105,14),(105,50)])]))
def cork(d,w,h):
 for i in range(14):
  x,y=int(rng.integers(10,w-50)),int(rng.integers(10,h-44));c=[(238,236,226),(244,226,120),(180,208,232),(232,170,160)][i%4]
  d.rectangle([x,y,x+int(rng.integers(20,38)),y+int(rng.integers(20,34))],fill=c,outline=(150,140,120));d.ellipse([x+10,y+1,x+14,y+5],fill=(180,30,30))
 d.rectangle([0,0,w-1,h-1],outline=(110,72,42),width=6)
draw('cork',224,144,(176,134,88),cork,9)
def picture(k,w,h):
 r=np.random.default_rng(90+k)
 y,x=np.mgrid[0:h,0:w]/[[[h]],[[w]]];a=r.uniform(40,215,3);b=r.uniform(40,215,3)
 img=a*(1-y[...,None])+b*y[...,None]
 if k%3==0: # hills
  for j in range(4):
   line=.42+.13*j+.07*np.sin(x*(5+2*j)+r.uniform(0,6));img=np.where((y>line)[...,None],r.uniform(30,170,3)*(1-.12*j),img)
  img=np.where((((x-.7)*w)**2+((y-.24)*h)**2<600)[...,None],[250,226,160],img)
 elif k%3==1: # blocks
  for j in range(16):
   x0,y0=r.uniform(0,.85,2);q=(x>x0)&(x<x0+r.uniform(.08,.4))&(y>y0)&(y<y0+r.uniform(.08,.4));img=np.where(q[...,None],r.uniform(30,225,3),img)
 else: # rings
  for j in range(9):
   cx,cy,rad=r.uniform(0,1,2).tolist()+[r.uniform(.08,.34)];d=np.hypot(x-cx,(y-cy)*h/w);img=np.where((abs(d-rad)<r.uniform(.01,.05))[...,None],r.uniform(30,235,3),img)
 img=img.mean(2,keepdims=True)*.62+img*.38
 return Image.fromarray(np.clip(img*[1.04,1,.92]+r.normal(0,5,(h,w,1)),0,255).astype('u1'))
paintings='abdefghijklmo';posters='abcdfg'
frames={**{c:(-15.1,15.2,-18.9,25.6) for c in 'afhlmo'},**{c:(-15.5,15.4,-18.9,19.4) for c in 'bgi'},**{c:(-18.8,19.3,-10.9,18) for c in 'dj'},**{c:(-17.5,17,-13,16.4) for c in 'ek'}}
for i,c in enumerate(paintings):
 x,X,z,Z=frames[c];put('art'+c,picture(i,int(8*(X-x)),int(8*(Z-z))))
def poster(k):
 im=picture(30+3*k,160*K,100*K);a=Image.new('RGB',(182*K,128*K),(14,14,16));a.paste(im,(11*K,8*K));d=Pen(a);d.rectangle([40,112,142,116],fill=(214,212,204));d.rectangle([62,120,120,122],fill=(150,150,146));return a
for i,c in enumerate(posters):put('insp'+c,poster(i))
draw('cert',128,96,(238,232,208),lambda d,w,h:(d.rectangle([5,5,w-6,h-6],outline=(130,104,48),width=3),[d.line([26,28+i*12,w-26,28+i*12],fill=(90,86,80),width=2) for i in range(4)],d.ellipse([w-42,h-38,w-22,h-18],fill=(176,40,34))))
def crate(n=256):
 N_=n*K;a=np.zeros((N_,N_,3));c=(150,110,66)
 for i in range(6):
  y0,y1=i*N_//6,(i+1)*N_//6;a[y0:y1]=grain(N_,y1-y0,c,40+i);a[y1-2*K:y1]*=.38;a[y0:y0+K]*=1.12
 img=Image.fromarray(np.clip(a,0,255).astype('u1'));t=30*K;dark=(124,88,50)
 def board(l,seed):
  q=grain(l,t,dark,seed);q[:2*K]*=1.25;q[-3*K:]*=.55;return Image.fromarray(np.clip(q,0,255).astype('u1'))
 def shade(at,m):
  u=Image.new('L',img.size,0);u.paste(m,at);u=u.filter(ImageFilter.GaussianBlur(5*K));img.paste(Image.composite(Image.new('RGB',img.size,(38,24,12)),img,u.point(lambda v:int(v*.6))))
 l=int(N_*2**.5);g=board(l,60).convert('RGBA').rotate(45,expand=True,resample=Image.BICUBIC);at=((N_-g.width)//2,(N_-g.height)//2);shade((at[0]+3*K,at[1]+4*K),g.split()[3]);img.paste(g,at,g)
 for k,(at,turn) in enumerate((((0,0),0),((0,N_-t),0),((0,0),90),((N_-t,0),90))):
  g=board(N_,70+k);g=g.rotate(turn,expand=True) if turn else g;shade((at[0]+(3*K if at[0]==0 and turn else 0),at[1]+(4*K if at[1]==0 and not turn else 0)),Image.new('L',g.size,255));img.paste(g,at)
 d=Pen(img)
 for x in(9,20,n-20,n-10):
  for y in(9,20,n-20,n-10):d.ellipse([x-2,y-2,x+2,y+2],fill=(58,50,44));d.ellipse([x-1,y-2,x,y-1],fill=(150,140,128))
 return worn(img,.25,.16,.05,.22,(44,30,18))
put('crate',crate())
draw('dump',256,128,(44,82,66),lambda d,w,h:([d.rectangle([i*w//6,0,i*w//6+5,h],fill=(34,64,52)) for i in range(7)],d.rectangle([0,0,w,9],fill=(60,100,82)),d.rectangle([0,h-12,w,h],fill=(38,56,48))),9,relief=.9,dirt=.3,streak=.28,edge=.4,stain=(92,58,38))
draw('number',160,80,(66,70,74),lambda d,w,h:([d.line(p,fill=(222,206,150),width=8) for p in ([(24,16),(24,64)],[(48,16),(72,16),(72,40),(48,40),(48,64),(72,64)],[(94,16),(94,40),(118,40)],[(118,16),(118,64)])]))
draw('awn',128,64,(112,36,34),lambda d,w,h:[d.rectangle([i*32,0,i*32+15,h],fill=(206,196,176)) for i in range(4)])

from finish import finish as finish_
# What each part of the sheet is made of. Anything else has no grain of its own.
MADE=dict(oak='wood',walnut='wood',mahogany='wood',crate='wood',bark='bark',sofa='leather',leather='leather',cloth='cloth',cap='cloth',card='card',box='card',paperbox='card',filebox='card',cork='card',
 grey='paint',beige='paint',cab4='paint',cab3='paint',dumpblue='rough',dumpgreen='rough',dumpg='rough',dumpb='rough',steel='metal',silver='metal',brass='metal',ladder='metal',number2='metal',basket='plastic',duct='rough',rust='rough',
 dark='plastic',black='plastic',cream='plastic',phone='plastic',radio='plastic',keys='plastic',pc='plastic',microwave='plastic',red='gloss',vend='gloss',screen='gloss',tv='gloss',white='gloss',glass='gloss',water='gloss',pot='rough',
 snow='snow',ice='gloss',leaf='leaf',green='leaf',**{'books%d'%i:'cloth' for i in(1,2,3)})
def finish(v,soft,part):return finish_(v,soft,part,regions,MADE,Q)
class Mesh:
 def __init__(s):s.v=[];s.soft=[];s.part=[];s.k=0
 def tri(s,P,uv,N=None):
  P=np.array(P,float);soft=N is None
  if N is None:
   n=np.cross(P[1]-P[0],P[2]-P[0]);l=np.linalg.norm(n)
   if l<1e-9:return
   N=[n/l]*3
  for p,n,t in zip(P,N,uv):s.v.append([*p,*n,*t])
  s.soft.append(soft);s.part.append(s.k)
 def quad(s,a,b,c,d,r,rep=None,N=None):
  u0,v0,u1,v1=regions[r]
  t=[(u0,v1),(u1,v1),(u1,v0),(u0,v0)]
  s.tri([a,b,c],[t[0],t[1],t[2]],N and [N[0],N[1],N[2]]);s.tri([a,c,d],[t[0],t[2],t[3]],N and [N[0],N[2],N[3]]);return s
 def box(s,lo,hi,r='grey',**f):
  """A box. Close up its edges are rounded off a little, as nothing made is perfectly sharp."""
  s.k+=1;lo=np.array(lo,float);hi=np.array(hi,float);g=lambda k:f.get(k,r)
  thin=(hi-lo).min();c=min(.7,.14*thin)*(Q==2 and thin>.35);mid=(lo+hi)/2;h=(hi-lo)/2;at={}
  # Each face: its name, the axis it looks along, and its corners as signs, from the lower left.
  for name,ax,sg,corners in (('front',0,1,((1,-1,-1),(1,1,-1),(1,1,1),(1,-1,1))),('back',0,-1,((-1,1,-1),(-1,-1,-1),(-1,-1,1),(-1,1,1))),
   ('left',1,1,((1,1,-1),(-1,1,-1),(-1,1,1),(1,1,1))),('right',1,-1,((-1,-1,-1),(1,-1,-1),(1,-1,1),(-1,-1,1))),
   ('top',2,1,((-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1))),('bottom',2,-1,((-1,1,-1),(1,1,-1),(1,-1,-1),(-1,-1,-1)))):
   n=np.eye(3)[ax]*sg;p=[mid+np.array(q)*(h-c*(1-np.eye(3)[ax])) for q in corners];s.quad(*p,g(name),N=[n]*4)
   u0,v0,u1,v1=regions[g(name)]
   for q,e,t in zip(corners,p,((u0,v1),(u1,v1),(u1,v0),(u0,v0))):at[ax,q]=(e,n,t)
  if c:
   def patch(*q):
    P_=[e[0] for e in q];N_=[e[1] for e in q]
    if np.dot(np.cross(P_[1]-P_[0],P_[2]-P_[0]),sum(N_))<0:P_.reverse();N_.reverse();q=q[::-1]
    s.tri(P_,[q[0][2]]*len(q),N_)
   for i in range(3):
    j,k=(i+1)%3,(i+2)%3 # the edge runs along k, between faces i and j
    for a in(-1,1):
     for b in(-1,1):
      def c_(t):
       q=[0,0,0];q[i],q[j],q[k]=a,b,t;return tuple(q)
      A,B,C,D=at[i,c_(-1)],at[i,c_(1)],at[j,c_(1)],at[j,c_(-1)];patch(A,B,C);patch(A,C,D)
   for q in np.ndindex(2,2,2):q=tuple(2*e-1 for e in q);patch(at[0,q],at[1,q],at[2,q])
  return s
 def tube(s,a,b,r0,r1,r='grey',n=10,cap=True):
  n=sides(n);s.k+=1
  a=np.array(a,float);b=np.array(b,float);w=b-a;w/=np.linalg.norm(w)
  u=np.cross(w,[0,0,1] if abs(w[2])<.9 else [1,0,0]);u/=np.linalg.norm(u);v=np.cross(w,u)
  d=[math.cos(2*math.pi*i/n)*u+math.sin(2*math.pi*i/n)*v for i in range(n)]
  for i in range(n):
   j=(i+1)%n;s.quad(a+d[i]*r0,a+d[j]*r0,b+d[j]*r1,b+d[i]*r1,r,N=[d[i],d[j],d[j],d[i]])
   if cap:
    x0,y0,x1,y1=regions[r];m=((x0+x1)/2,(y0+y1)/2);s.tri([b,b+d[i]*r1,b+d[j]*r1],[m,(x0,y0),(x1,y0)]);s.tri([a,a+d[j]*r0,a+d[i]*r0],[m,(x0,y0),(x1,y0)])
  return s
 def ball(s,c,r,t='grey',n=12,m=7,sq=(1,1,1)):
  c=np.array(c,float);q=np.array(sq)*r;u0,v0,u1,v1=regions[t];n=sides(n);m=sides(m);s.k+=1
  P=lambda i,j:np.array([math.sin(math.pi*j/m)*math.cos(2*math.pi*i/n),math.sin(math.pi*j/m)*math.sin(2*math.pi*i/n),math.cos(math.pi*j/m)])
  for i in range(n):
   for j in range(m):
    k=[P(i,j),P(i,j+1),P(i+1,j+1),P(i+1,j)];s.quad(*[c+a*q for a in k],t,N=k)
  return s
 def done(s):
  return finish(np.array(s.v,float),np.array(s.soft),np.array(s.part))
def sides(n):return max(3,round(n*(.6,1,1.8)[Q]))
def M():return Mesh()
def tree(seed,h,r,depth,tex='bark',spread=.6,start=1):
 q=np.random.default_rng(seed);m=M()
 def grow(p,d,l,r,k):
  e=p+d*l
  if k<=depth-(Q==0):m.tube(p,e,r,r*.62,tex,n=7 if k==0 else 5 if k<3 else 2,cap=False)
  if k>=depth:return
  for i in range(3 if k<2 else 2):
   a=d+q.normal(0,spread,3)+[0,0,.12];a/=np.linalg.norm(a);grow(p+d*l*q.uniform(.62,1),a,l*q.uniform(.58,.8),r*.55,k+1)
 for i in range(start):
  d=np.array([0,0,1.])+(q.normal(0,.45,3) if start>1 else 0);grow(np.zeros(3),d/np.linalg.norm(d),h,r,0)
 return m.done()
# --- helpers for what is not a plain box ---
def ring(hx,hy,c,z,at=(0,0)):
 """A rectangle with cut corners, at one height."""
 x,y=at;k=(1,2,4)[Q];return [np.array((x+a*(hx-c)+c*math.cos(t),y+b*(hy-c)+c*math.sin(t),z)) for i,(a,b) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))) for t in np.linspace(i,i+1,k+1)*math.pi/2]
def loft(m,rings,t,top=None,bottom=None):
 m.k+=1
 for a,b in zip(rings,rings[1:]):
  for i in range(len(a)):
   k=(i+1)%len(a);m.quad(a[i],a[k],b[k],b[i],t)
 for g,w,flip in((rings[-1],top,1),(rings[0],bottom,-1)):
  if w:
   c=np.mean(g,axis=0);u0,v0,u1,v1=regions[w];q=np.array(g);lo,hi=q.min(0),q.max(0);uv=lambda p:(u0+(u1-u0)*(p[0]-lo[0])/max(1e-3,hi[0]-lo[0]),v0+(v1-v0)*(p[1]-lo[1])/max(1e-3,hi[1]-lo[1]))
   for i in range(len(g)):m.tri(*[(p,[uv(e) for e in p]) for p in [[c,g[i],g[(i+1)%len(g)]][::flip]]][0])
 return m
def bar(m,a,b,w,h,t,up=(0,0,1)):
 """A plank from a to b, w wide and h thick."""
 m.k+=1;a=np.array(a,float);b=np.array(b,float);d=b-a;d/=np.linalg.norm(d);s_=np.cross(up,d);s_/=np.linalg.norm(s_);n=np.cross(d,s_);s_=s_*w/2;n=n*h/2
 A=[a-s_-n,a+s_-n,a+s_+n,a-s_+n];B=[p+b-a for p in A]
 for i in range(4):
  k=(i+1)%4;m.quad(A[i],A[k],B[k],B[i],t)
 m.quad(A[3],A[2],A[1],A[0],t);m.quad(B[0],B[1],B[2],B[3],t);return m
def path(m,pts,r,t,n=8,round_=0):
 """A pipe through these points, its corners rounded."""
 P_=[np.array(p,float) for p in pts];n=sides(n);m.k+=1
 if round_:
  q=[P_[0]]
  for a,b,c in zip(P_,P_[1:],P_[2:]):
   u=(a-b)/np.linalg.norm(a-b);v=(c-b)/np.linalg.norm(c-b);l=min(round_,np.linalg.norm(a-b)*.5,np.linalg.norm(c-b)*.5)
   for w in np.linspace(0,1,(3,5,9)[Q]):q.append((b+u*l)*(1-w)**2+2*b*w*(1-w)+(b+v*l)*w*w)
  P_=q+[P_[-1]]
 tangents=[]
 for i in range(len(P_)):
  d=(P_[min(i+1,len(P_)-1)]-P_[max(i-1,0)]);tangents.append(d/np.linalg.norm(d))
 u=np.cross(tangents[0],[0,0,1] if abs(tangents[0][2])<.9 else [1,0,0]);rings=[]
 for p,d in zip(P_,tangents):
  u=u-d*np.dot(u,d);u/=np.linalg.norm(u);v=np.cross(d,u);rings.append([(p,math.cos(2*math.pi*i/n)*u+math.sin(2*math.pi*i/n)*v) for i in range(n)])
 for a,b in zip(rings,rings[1:]):
  for i in range(n):
   k=(i+1)%n;m.quad(a[i][0]+r*a[i][1],a[k][0]+r*a[k][1],b[k][0]+r*b[k][1],b[i][0]+r*b[i][1],t,N=[a[i][1],a[k][1],b[k][1],b[i][1]])
 for g,s_ in((rings[0],-1),(rings[-1],1)):
  for i in range(n):
   k=(i+1)%n;q=[g[i][0]+r*g[i][1],g[k][0]+r*g[k][1]];u0,v0,u1,v1=regions[t];m.tri([g[0][0],*q[::s_]],[(u0,v0),(u1,v0),(u1,v1)])
 return m
def lathe(m,profile,t,at=(0,0),n=14):
 """(height, radius) from the bottom up."""
 x,y=at;prev=None;n=sides(n);m.k+=1
 for z,r in profile:
  now=[(np.array([x+r*math.cos(2*math.pi*i/n),y+r*math.sin(2*math.pi*i/n),z])) for i in range(n)]
  if prev:
   pz,pr=prev[1];sl=(pr-r)/max(abs(z-pz),.01);N_=[np.array([math.cos(2*math.pi*i/n),math.sin(2*math.pi*i/n),sl])/math.hypot(1,sl) for i in range(n)]
   for i in range(n):
    k=(i+1)%n;m.quad(prev[0][i],prev[0][k],now[k],now[i],t,N=[N_[i],N_[k],N_[k],N_[i]])
  prev=(now,(z,r))
 return m
def turned(m,part,yaw,at=(0,0)):
 """Adds a part turned about the vertical."""
 c,s_=math.cos(math.radians(yaw)),math.sin(math.radians(yaw))
 for v in part.v:
  x,y,z,a,b,d,*t=v;m.v.append([x*c-y*s_+at[0],x*s_+y*c+at[1],z,a*c-b*s_,a*s_+b*c,d,*t])
 m.soft+=part.soft;m.part+=[k+m.k for k in part.part];m.k+=part.k+1
 return m
# --- furniture. Sizes and where things sit follow the original models ---
def shelf(k):
 m=M().box((-6.7,-26.3,0),(6.7,26.3,84.2),'walnut',front='books%d'%k);q=np.random.default_rng(k)
 for i in range((k-1)*4): # a few that stick out
  y=q.uniform(-22,20);z=2+84.2/5*int(q.integers(0,5));m.box((6.6,y,z),(7.2+q.uniform(0,1.5),y+q.uniform(1.4,2.4),z+q.uniform(8,11)),['red','navy','green','pot'][i%4])
 return m.done()
def painting(r,box,frame='black'):
 x,X,z,Z=box;return M().box((x,0,z),(X,.6,Z),frame).quad((X-1.2,.7,z+1.2),(x+1.2,.7,z+1.2),(x+1.2,.7,Z-1.2),(X-1.2,.7,Z-1.2),r).done()
def carton(x,X,y,Y,body,top,along):
 """A box whose lid flaps stand a little open. `along` is the way the slit runs."""
 m=M().box((x,y,0),(X,Y,body),'card',front='box',back='box',left='box',right='box',top='dark')
 cx,cy=(x+X)/2,(y+Y)/2;a=[(x,y),(X,y),(X,Y),(x,Y)]
 if along=='x':flaps=[[(x,y,body),(X,y,body),(X,cy-.7,top),(x,cy-.7,top-.4)],[(X,Y,body),(x,Y,body),(x,cy+1,top-1),(X,cy+1,top-.6)]]
 else:flaps=[[(X,y,body),(X,Y,body),(cx+.7,Y,top),(cx+.7,y,top-.4)],[(x,Y,body),(x,y,body),(cx-1,y,top-1),(cx-1,Y,top-.6)]]
 for f in flaps:m.quad(*f,'card');m.quad(*f[::-1],'card')
 return m.done()
def chair():
 m=M();rings=[]
 loft(m,[ring(9.4,8.6,3,15.2,(3,0)),ring(10.1,10.1,3.4,17,(3,0)),ring(9.8,9.8,3.4,19.3,(3,0))],'cloth','cloth','dark')
 for z,x,w,t in((17.2,-5.6,9.6,1.6),(24,-6.6,10.2,2.3),(32,-8.4,9.8,2.2),(39,-10.3,9.2,1.9),(45,-11.4,7.6,1.6),(47.5,-12,5.4,1)):rings.append(ring(t,w,1,z,(x,0)))
 loft(m,rings,'cloth','cloth')
 for y in(-10.7,10.7):path(m,[(-6.6,y,27.2),(4,y,27.4),(8.4,y,24),(8.2,y,18)],.75,'black',6,4)
 m.tube((1.3,0,3),(1.3,0,15.4),2.1,1.4,'dark',8)
 for x,y in((-2.4,-11.7),(11.2,-7.4),(-10.9,0),(-2.3,11.6),(11.3,7)):path(m,[(1.3,0,3.4),((x+1.3)/2,y/2,3.2),(x,y,2.4)],.8,'dark',5);m.ball((x,y,1),1,'black',6,4)
 return m.done()
def sofa(w,seats):
 """w is half the width. Rolled arms, a seat cushion each, and a back that leans."""
 m=M();a=w-11.8
 m.box((-19,-a,3.4),(20.6,a,13),'sofa')
 for y in(-1,1):
  c=y*(w-6.6);loft(m,[ring(19.6,5.4,1.5,3.4,(.6,c-y*.2)),ring(20.4,5.2,1.5,18,(.6,c-y*.6)),ring(20.4,4.6,1.5,25,(.6,c-y*.6))],'sofa',None,'sofa');m.tube((-19.8,c+y*.9,26.4),(21,c+y*.9,26.4),5.7,5.7,'sofa',12)
 e=2*a/seats
 for i in range(seats):
  y=-a+(i+.5)*e
  loft(m,[ring(15,e/2-.2,1,13,(5.4,y)),ring(16.6,e/2,2.4,16,(5.4,y)),ring(16.6,e/2-.1,2.6,21,(5.4,y)),ring(14.4,e/2-2.2,3,23.6,(5,y))],'sofa','sofa')
  loft(m,[ring(5.4,e/2-.1,1.4,18,(-12,y)),ring(5.8,e/2-.1,2,30,(-13,y)),ring(4.6,e/2-.6,2.2,39,(-15.6,y)),ring(2.6,e/2-2.6,1.6,44.1,(-17,y))],'sofa','sofa')
 loft(m,[ring(2.2,w-4,1.4,3.4,(-19.4,0)),ring(2.2,w-6,1.4,30,(-20,0)),ring(1.6,w-10,1,43,(-20.4,0))],'sofa','sofa')
 for x in(-13,15.2):
  for y in(-w+9.5,w-9.5):m.box((x-2.5,y-2.5,0),(x+2.5,y+2.5,4),'walnut')
 return m.done()
def table():
 m=M();loft(m,[ring(152.6,64.5,42,27.6,(4.6,.5)),ring(152.6,64.5,42,30,(4.6,.5))],'mahogany','mahogany','mahogany')
 loft(m,[ring(114,28,3,0,(5,0)),ring(126,34,3,27.6,(5,0))],'walnut');return m.done()
def coffee():
 m=M();loft(m,[ring(15.6,31.8,2,19),ring(16.3,32.5,2.4,20.4),ring(16.3,32.5,2.4,24.1)],'walnut','walnut','walnut')
 for x in(-13.2,13.2):
  for y in(-29.6,29.6):loft(m,[ring(1.4,1.4,.5,0,(x,y)),ring(1.9,1.9,.6,19.2,(x,y))],'walnut')
 return m.done()
def shelves():
 m=M()
 for x in(-13.2,13.2):
  for y in(-31.1,31.1):m.box((x-.8,y-.8,0),(x+.8,y+.8,79.3),'steel')
 for z in(3.7,29.6,55.5,77.6):m.box((-13.7,-31.6,z),(13.7,31.6,z+1.6),'steel')
 bar(m,(13.7,-31.6,8.6),(13.7,31.6,52.4),1.1,.3,'steel',(1,0,0));bar(m,(13.7,31.6,8.6),(13.7,-31.6,52.4),1.1,.3,'steel',(1,0,0))
 return m.done()
def blade(m,base,tip,w):
 """A leaf that arches over from its stalk: folded a little along the rib, wavy at the edge, smooth on both sides."""
 L,A=((10,4),(6,2),(4,2))[2-Q];d=tip-base;s_=np.cross(d,[0,0,1]);s_/=np.linalg.norm(s_);up=np.cross(s_,d);up*=.22*np.linalg.norm(d)/np.linalg.norm(up);n_=up/np.linalg.norm(up)
 def at(t,a):
  h=w*math.sin(math.pi*min(1,.07+.93*t)**.82)**.85 if t<1 else .04
  return base+d*t+up*math.sin(math.pi*t)+s_*a*h+n_*h*(.16*abs(a)**1.4+.05*abs(a)*math.sin(17*t+2.6*np.sign(a)))
 P=np.array([[at(i/L,2*j/A-1) for j in range(A+1)] for i in range(L+1)]);N=np.cross(np.gradient(P,axis=1),np.gradient(P,axis=0));N/=np.maximum(np.linalg.norm(N,axis=2),1e-9)[...,None];N*=np.sign((N@n_).mean())
 u0,v0,u1,v1=regions['leaf'];uv=lambda i,j:(u0+(u1-u0)*j/A,v1+(v0-v1)*i/L);m.k+=1
 for side in(1,-1):
  for i in range(L):
   for j in range(A):
    q=[(i,j),(i,j+1),(i+1,j+1),(i+1,j)]
    for c in((0,1,2),(0,2,3)):
     c=[q[k] for k in c];p=[P[k]+N[k]*.06*side for k in c]
     if np.cross(p[1]-p[0],p[2]-p[0])@N[c[0]]*side<0:c=c[::-1];p=p[::-1]
     m.tri(p,[uv(*k) for k in c],[N[k]*side for k in c])
def plant():
 m=M();lathe(m,[(0,8),(1.6,8.6),(1.8,6.6),(9,7.6),(9.1,8.6),(12.8,8.4),(12.8,7.4)],'pot',n=14);m.tube((0,0,11),(0,0,11.6),7.6,7.6,'bark',12)
 q=np.random.default_rng(3)
 # Seven broad leaves on stalks: where each tip ends, its base, and how wide it is.
 for tip,base,w in(((-14,-3,71),(-4,1,46),8.5),((3,24,56),(1,8,47),7.5),((-3,-22,53),(-2,-9,45),7),((22,2,41),(8,1,43),8),((1,18,29),(0,8,38),6.5),((-8,-24,30),(-3,-10,38),6.5),((15,10,27),(6,4,33),5)):
  tip,base=np.array(tip,float),np.array(base,float);path(m,[(base[0]*.1,base[1]*.1,12),(base[0]*.5,base[1]*.5,base[2]*.6),base],.45,'green',5)
  blade(m,base,tip,w)
 return m.done()
def bench():
 m=M()
 for x,X,z,Z in((4.6,15,-3.5,-1.8),(-3.9,3,-4.3,-2.7)):m.box((x,-43,z),(X,43,Z),'oak')
 for a,b in(((-15.4,12.9),(-11.4,13.2)),):pass
 bar(m,(-9.4,-43,3),(-9.4,43,3),8.2,1.1,'oak',(.93,0,.36));bar(m,(-13.4,-43,12.8),(-13.4,43,12.8),10,1.1,'oak',(.9,0,.44))
 for y in(-35,35):path(m,[(12,y,-4.6),(-6,y,-5),(-10.4,y,2),(-15,y,15.8)],.9,'dark',6);path(m,[(-6,y,-4.6),(-8,y,-17)],1,'dark',6);bar(m,(-10,y,-17.7),(13.5,y,-17.7),4,1.5,'dark')
 for y in(-35,35):path(m,[(9,y,-4.4),(-5,y,-17)],.8,'dark',6)
 return m.done()
def dumpster():
 """The small one, with two lids. Its handles are on the front."""
 m=M();loft(m,[ring(20,33,1.5,-25.2,(-2,0)),ring(22.2,34.7,1.5,16.1,(-1.8,0))],'dumpg','dumpgreen','dumpgreen')
 loft(m,[ring(24.2,36.7,1.2,16.1,(-1.9,0)),ring(24.2,36.7,1.2,19.9,(-1.9,0))],'dumpgreen','dumpgreen','dumpgreen')
 for y in(-17.8,17.8):
  loft(m,[ring(24,17.6,1.4,20,(-1.5,y)),ring(23.4,17.2,1.4,22.6,(-1.5,y))],'black','black')
  for k in(-12,-4,4,12):m.box((-24,y+k-1.7,22.4),(21,y+k+1.7,23.6),'black')
 m.tube((-23.9,-36.6,25.5),(-23.9,36.8,25.5),.5,.5,'dark',6)
 for y in(-36.2,36.2):m.box((-24.6,y-.3,19.9),(-23.1,y+.3,26.2),'dark')
 for y in(-29,-10,8,27):m.box((-25.6,y-2,20),(-22.4,y+2,26.7),'dark')
 for y in(-25,25):
  m.tube((25.7,y-7.6,19.3),(25.7,y+7.6,19.3),.45,.45,'steel',6)
  for e in(-5,5):m.tube((22,y+e,19.3),(25.7,y+e,19.3),.4,.4,'steel',5)
 for y in(-27.2,26.8):m.box((-24,y-1.7,-26.7),(20.5,y+1.7,-25),'dark')
 return m.done()
def skip():
 """The big one. It is open: whoever gets up the side can drop in."""
 m=M();x,y,z,Z=88.8,61,-51.4,55.4;t=3
 for lo,hi,o_ in(((-x,-y,z),(x,-y+t,Z),'y'),((-x,y-t,z),(x,y,Z),'y'),((-x,-y+t,z),(-x+t,y-t,Z),'x'),((x-t,-y+t,z),(x,y-t,Z),'x')):m.box(lo,hi,'dumpb')
 m.box((-x+t,-y+t,z),(x-t,y-t,-45),'dumpblue',top='rust')
 for lo,hi in(((-90.7,-62.4,Z),(90.7,-57.6,59.8)),((-90.7,57.6,Z),(90.7,63.1,59.8)),((-90.7,-57.6,Z),(-85.6,57.6,59.8)),((85.6,-57.6,Z),(90.7,57.6,59.8))):m.box(lo,hi,'dumpblue')
 for u in(-58.6,-29.6,.4,29.4,58.4):
  for v in(-61.6,61.6):m.box((u-2,v-.9,-47),(u+2,v+.9,Z),'dumpblue')
 for v in(-31,31):
  for u in(-89.2,89.2):m.box((u-.8,v-2,-47),(u+.8,v+2,Z),'dumpblue')
 for u in(-69.3,69.2):
  for v in(-55,55.6):loft(m,[ring(8,4,1,-62.9,(u,v)),ring(12,4.8,1,-51.3,(u,v))],'dark',None,'dark')
 for h in(-30.8,.7,15.8,46.1):path(m,[(60,61.6,h),(61,64,h),(86,64,h),(87,61.6,h)],.6,'steel',5)
 return m.done()
def crates(snow):
 m=M()
 for yaw,at,h,z in((-30,(62.9,-7.8),32,-80),(0,(-16.1,8.2),32,-80),(0,(-22.4,-47.3),20,-79.9),(0,(31.1,13.6),20,-16)):
  p=M().box((-h,-h,z),(h,h,z+2*h),'crate')
  if snow and not(h==32 and yaw==99):
   q=np.random.default_rng(int(abs(h+at[0])));g=5;H=[[z+2*h+(q.uniform(1.6,5) if h>30 else q.uniform(1.2,3.4)) if 0<i<g and 0<k<g else z+2*h+.3 for k in range(g+1)] for i in range(g+1)];X=np.linspace(-h+.6,h-.6,g+1)
   for i in range(g):
    for k in range(g):p.quad((X[i],X[k],H[i][k]),(X[i+1],X[k],H[i+1][k]),(X[i+1],X[k+1],H[i+1][k+1]),(X[i],X[k+1],H[i][k+1]),'snow')
  turned(m,p,yaw,at)
 return m.done()
def cartons():
 """Boxes of paper, stacked by the pallet."""
 m=M();q=np.random.default_rng(4)
 for i,(y,n_) in enumerate(((-48.6,2),(-31.6,3),(-14.6,4),(2.4,4),(19.4,4),(36.4,3))):
  for x in(-16,7.3):
   for k in range(n_):turned(m,M().box((-11.5,-8.4,k*12.6),(11.5,8.4,k*12.6+12.5),'paperbox',top='paper'),q.uniform(-1.6,1.6),(x+q.uniform(-.3,.3),y+q.uniform(-.2,.2)))
 turned(m,M().box((-11.5,-8.4,50.4),(11.5,8.4,62.7),'paperbox',top='paper'),8,(-13.6,0));turned(m,M().box((-11.5,-8.2,0),(11.5,8.2,12.6),'paperbox',top='paper'),3,(-1.2,54.4));return m.done()
def snowman():return lathe(M(),[(-21.7,19),(-19,16.8),(-12,15.6),(-5,15.2),(1,13),(5,10.4),(7,10),(10,11),(14,10.6),(18,7.6),(21,3.4),(21.7,.1)],'snow',n=16).done()
def lamp():
 m=M().box((-10,-10,0),(10,10,2),'dark');lathe(m,[(2,8.4),(14,6.4),(120,5.6),(292,4.2),(388,2.7)],'dark',n=10)
 path(m,[(0,0,386),(0,0,414),(0,5,424),(0,14,434),(0,30,441),(0,50,444.6),(0,72,445.4)],2.6,'dark',8)
 loft(m,[ring(5,17,3,440.8,(0,87.4)),ring(9.8,18.2,4,443.4,(0,87.4)),ring(8,16,4,450,(0,86))],'dark','dark','lamp');return m.done()
def pole():
 m=M();lathe(m,[(0,4.7),(250,4.4),(486.6,3.6)],'bark',n=10);m.tube((0,-8.3,2),(0,-8.3,324),2.1,2.1,'duct',8)
 m.box((3.8,-47.3,452.2),(6.5,46.3,459.8),'bark')
 for s_ in(-1,1):bar(m,(4.5,0,434),(4.5,s_*27.6,455),1.4,1,'dark',(1,0,0))
 for y in(-38.8,39.5,-24,24.6):m.tube((5.2,y,459.8),(5.2,y,464),1,1,'dark',6);m.tube((5.2,y,464),(5.2,y,468.5),3.4,2,'glass',9)
 for x,y in((10.3,-16),(12.9,14.8)):
  m.tube((x,y,388.5),(x,y,415.9),7.1,7.1,'steel',12);m.tube((x,y,415.9),(x,y,417.3),7.5,7.5,'dark',12)
  for z in(396.4,409):bar(m,(1,y*.25,z),(x,y,z),2.4,2.2,'dark')
 m.tube((0,0,400),(0,0,409.6),4.9,4.9,'dark',9);return m.done()
def rail():
 m=M().tube((0,-64.8,19.1),(0,63.6,19.1),.95,.95,'steel',7)
 for y in(-63.3,-32,-.8,30.4):m.box((-.7,y-.75,-20),(.8,y+.75,19),'steel').box((-.8,y-2.3,-20),(.9,y+2.3,-19.5),'steel')
 for a,b in((-62.5,-32.8),(-31.3,-1.5),(-.1,29.7),(31.2,64)):m.box((-.4,a,-1.1),(.5,b,-.1),'steel')
 return m.done()
def railing(lines,posts,h=37):
 """Handrails on posts. `lines` are the rails; `posts` stand under them."""
 m=M()
 for l in lines:path(m,l,1.25,'mahogany',8)
 for x,y,top in posts:m.tube((x,y,top-h-.6),(x,y,top-.4),1.25,1.25,'steel',7)
 return m.done()
def pallet():
 m=M()
 for x in(-31.2,-.8,31.2):m.box((x-1,-37.4,-3.1),(x+1,37.5,2.7),'oak')
 for a,b in((-36.6,-28.5),(-28,-22.8),(-20.8,-15.1),(-14.6,-7.4),(-6.2,.1),(3,9.9),(12.9,20.3),(20.7,26.4),(27.9,36.9)):m.box((-32.3,a,2.7),(32.1,b,3.7),'oak')
 for a,b in((-37,-28),(-11.2,-6),(-4.6,.6),(1.6,7.9),(29.2,37.4)):m.box((-32.3,a,-3.9),(32,b,-3.1),'oak')
 return m.done()
def ladder():
 m=M()
 for x in(-13.4,13.4):path(m,[(x,-2.4,-72),(x,-2.4,78),(x,-1.2,82),(x,3,82.6)],1.1,'ladder',7)
 for i in range(9):m.tube((-13.4,-2.4,-61+i*16.7),(13.4,-2.4,-61+i*16.7),.7,.7,'ladder',6)
 return m.done()
def pipes(kind,pts):
 """A bundle that follows a path: `pts` gives the way for a pipe this far out, and up."""
 m=M()
 for out,off,r in {8:((2.1,1,4),(-8.3,1,4),(11.1,-1.5,2),(7.1,4.3,1)),32:((4.7,1,15.6),(-19.8,-10.8,4.3),(15,16,1.2),(17,14.5,1.2))}[kind]:
  way=pts(out,off);path(m,way,r,'duct',12 if r>3 else 8,{8:10,32:26}[kind] if r>3 else 6)
  for a,b in((way[0],way[1]),(way[-1],way[-2])): # collars at the ends
   a,b=np.array(a,float),np.array(b,float);d=(b-a)/np.linalg.norm(b-a);path(m,[a,a+d*5],r+.6,'rust',12 if r>3 else 8)
 return m
def straight(kind,l):
 m=pipes(kind,lambda z,y:[(l/2,y,z),(-l/2,y,z)])
 if kind==8:m.box((l/2-3.8,-6,-14),(l/2-1.7,-4,14),'dark')
 else:m.box((l/2-4,-19,-25),(l/2,-17,25),'dark').box((l/2-4,-17,-15),(l/2,19,-13),'dark').box((l/2-4,-17,23),(l/2,19,25),'dark')
 return m.done()
def bottle(r,z,Z,t,cap='white'):
 h=Z-z;return lathe(M(),[(z,r*.8),(z+h*.04,r),(z+h*.62,r),(z+h*.74,r*.8),(z+h*.85,r*.42),(z+h*.92,r*.42)],t,n=9).tube((0,0,z+h*.9),(0,0,Z),r*.46,r*.46,cap,8).done()
def awning(x,X,rods,seed):
 """A flat canopy on two rods, with snow on it and icicles along the edge."""
 m=M().box((x,-45.5,-16.1),(X,0,-8.1),'silver');q=np.random.default_rng(seed);n_=int((X-x)//18);U=np.linspace(x+1.6,X-2.5,n_+1);V=[-42,-36,-24,-12,-4.4]
 H=[[-8+(q.uniform(3,8) if 0<j<4 and 0<i<n_ else 0) for j in range(5)] for i in range(n_+1)]
 for i in range(n_):
  for j in range(4):m.quad((U[i],V[j],H[i][j]),(U[i+1],V[j],H[i+1][j]),(U[i+1],V[j+1],H[i+1][j+1]),(U[i],V[j+1],H[i][j+1]),'snow')
 for r in rods:m.tube((r,-33.5,-8),(r,-.5,27.5),.5,.5,'dark',5).box((r-1.6,-.5,24.8),(r+1.6,0,29),'dark')
 for u in[x+2.3,X-2.2,*q.uniform(x+3,X-3,int((X-x)/7))]:l=q.uniform(9,26) if x+3<u<X-3 else 33;m.tube((u,-44.4,-15),(u,-44.4,-16-l),.45+l/45,.05,'ice',5,cap=False)
 return m.done()
def digits(text):
 S_={'5':[(1,1),(.12,1),(.04,.56),(.5,.62),(.95,.45),(.95,.18),(.5,0),(0,.1)],'2':[(0,.8),(.25,1),(.75,1),(.96,.8),(.9,.6),(0,0),(1,0)],'3':[(0,.9),(.3,1),(.8,1),(.95,.78),(.45,.54),(.95,.3),(.8,.02),(.3,0),(0,.12)],'7':[(0,1),(1,1),(.35,0)]}
 m=M()
 for i,c in enumerate(text):
  p=[(-92.4+i*40.2+a*23.6,-21.2+b*37.4) for a,b in S_[c]]
  for a,b in zip(p,p[1:]):bar(m,(a[0],-3.8,a[1]),(b[0],-3.8,b[1]),5.4,7.4,'number2',(0,1,0))
 return m.done()
def handle(side):
 m=M();c=-2.2*side;m.tube((0,c,-1.7),(.8,c,-1.7),1.8,1.7,'steel',12).tube((0,c,2.6),(.5,c,2.6),.95,.9,'steel',10)
 path(m,[(.4,c,-1.7),(3,c,-1.7),(3,3.5*side,-1.7),(1.8,3.6*side,-1.7)],.5,'steel',7,1);return m.done()
def bin_():
 """A waste paper basket. It is open, and not empty."""
 m=M();o_=(.2,-.55);loft(m,[ring(7.6,4.8,1.6,-.1,o_),ring(8.6,5.6,2,1.4,o_),ring(9.9,6.7,2.4,21.6,o_)],'basket',None,'basket');loft(m,[ring(10.8,7.5,2.8,21.3,o_),ring(10.8,7.5,2.8,22.3,o_),ring(9.7,6.5,2.3,22.3,o_),ring(8.4,5.4,1.8,9,o_)],'basket','dark')
 q=np.random.default_rng(8)
 for x,y,z in((-4,1,11),(3,-2,11.6),(0,2.6,12.4),(5.4,1.6,11.2),(-4.6,-3,12)):m.ball((x,y,z),q.uniform(2,2.7),'paper',6,4,(1,.9,.8))
 path(m,[(-5,-2,13.4),(1,0,14.6)],1.3,'red',8);path(m,[(1,2,13.6),(6,-1,14.6)],1.3,'navy',8);return m.done()
def soda():
 """The machine faces the other way than most furniture: its front, which bulges, is at -y."""
 X=np.linspace(-24,24,9);Y=[-18.2-3.4*math.cos((x+3)/27*math.pi/2) for x in X];u0,v0,u1,v1=regions['vend'];m=M().box((-24,-18.2,0),(24,18,84),'dark',right='dark')
 for i in range(8):
  a,b=u0+(u1-u0)*i/8,u0+(u1-u0)*(i+1)/8;P_=[(X[i],Y[i],0),(X[i+1],Y[i+1],0),(X[i+1],Y[i+1],84),(X[i],Y[i],84)];t=[(a,v1),(b,v1),(b,v0),(a,v0)]
  m.tri(P_[:3],t[:3]);m.tri([P_[0],P_[2],P_[3]],[t[0],t[2],t[3]])
  for z,f in((0,-1),(84,1)):m.quad(*[(X[i],Y[i],z),(X[i+1],Y[i+1],z),(X[i+1],-18,z),(X[i],-18,z)][::f],'dark')
 m.box((-8.4,-22.6,13),(7.6,-21,19.4),'black');return m.done()
def screen_tv():
 m=M().box((2.4,-29.9,0),(6.4,29.9,37.8),'silver',front='tv').box((0,-16,6),(2.6,16,28),'dark');return m.done()
def cap_():
 m=M();lathe(m,[(-3.4,5.2),(-1,5),(1.6,4),(3.1,2),(3.5,.1)],'cap',(0,-2.2),12);u=[np.array([5*math.cos(t),-2.2+5*math.sin(t),-2.6]) for t in np.linspace(.25,math.pi-.25,7)]
 v=[np.array([p[0]*.96,p[1]+4.6*math.sin(t)+.4,-.4+1.2*math.sin(t)-1.2]) for p,t in zip(u,np.linspace(.25,math.pi-.25,7))]
 for i in range(6):m.quad(u[i],v[i],v[i+1],u[i+1],'cap');m.quad(u[i+1],v[i+1],v[i],u[i],'cap')
 return m.ball((0,-2.2,3.5),.4,'cap',6,4).done()
def cone(m,a,b,r,t,inner,n=16):
 a,b=np.array(a,float),np.array(b,float);d=(b-a)/np.linalg.norm(b-a);m.tube(a,b,1.6,r,t,n,cap=False);m.tube(b-d*.2,b,r*.96,r*.96,inner,n);return m
# Rails and posts of the four staircases.
flight=lambda y:[(-232.8,y,69.6),(-222.6,y,69.6),(-95,y,5.6)]
railings={'railing_stairs':railing([flight(157.5)+[(253.5,157.5,5.6),(253.5,-157.6,5.6),(126,-157.6,5.6),(14.9,-157.6,-50.4),(-37,-157.6,-50.4)],flight(34.5)+[(130.4,34.5,5.6),(130.4,-34.5,5.6),(126,-34.5,5.6),(14.9,-34.5,-50.4),(4.4,-34.5,-50.4)]],
  [(-222.6,157.5,69.6),(-222.6,34.5,69.6),(-158.9,157.5,37.6),(-158.9,34.5,37.6),(-95,157.5,5.6),(-95,34.5,5.6),*[(x,157.5,5.6) for x in(-8,80,167,251)],*[(253.5,y,5.6) for y in(78,-2,-80)],*[(x,-157.6,5.6) for x in(250.4,189,126)],*[(x,34.5,5.6) for x in(-44.2,7,66.5,127)],(126,-34.5,5.6),(14.9,-157.6,-50.4),(14.9,-34.5,-50.4)]),
 'railing_stairs2':railing([[(-75.3,1.5,53.7),(-70.9,1.5,53.7),(106.3,1.5,-35.1),(111.5,1.5,-35.1)]],[(-70.9,1.5,53.7),(-23,1.5,29.7),(41,1.5,-2.4),(106.3,1.5,-34.6)]),
 'railing_stairs3':railing([[(-62.4,-219,-14.6),(-62.4,1.3,-14.6),(-62.4,129.5,49.9),(-62.4,219,49.9)],[(62.4,-95,-14.6),(62.4,1.3,-14.6),(62.4,129.5,49.9),(62.4,219,49.9)]],[*[(-62.4,y,-14.6) for y in(-216,-105,1)],(62.4,-92,-14.6),(62.4,1,-14.6),*[(s_*62.4,y,z) for s_ in(-1,1) for y,z in((66,18),(129,49.9),(212,49.9))]]),
 'railing_stairs4':railing([[(-202,-63.6,46),(65,-63.6,46),(177,-63.6,-10.4),(202,-63.6,-10.4)],[(-83,63.6,46),(65,63.6,46),(177,63.6,-10.4),(202,63.6,-10.4)]],[(x,s_*63.6,z) for s_ in(-1,1) for x,z in((-80,46),(-9.7,46),(64,46),(177,-10.4))])}
draw('dumpg',256,128,(54,64,43),lambda d,w,h:([d.rectangle([i*w//6,0,i*w//6+5,h],fill=(42,51,34)) for i in range(7)],d.rectangle([0,0,w,9],fill=(70,82,58)),d.rectangle([0,h-12,w,h],fill=(44,46,36))),9,relief=.9,dirt=.3,streak=.28,edge=.4,stain=(92,58,38))
draw('dumpb',256,160,(80,88,104),lambda d,w,h:(d.rectangle([0,h-16,w,h],fill=(74,62,56)),[d.line([int(x),int(y),int(x)+3,int(y)+22],fill=(104,78,60),width=2) for x,y in zip(rng.uniform(0,w,26),rng.uniform(0,h-26,26))],d.rectangle([96,58,160,92],fill=(206,204,190)),[d.rectangle([102,64+i*8,154,67+i*8],fill=(70,72,76)) for i in range(3)]),9,relief=.9,dirt=.3,streak=.28,edge=.4,stain=(92,58,38))
draw('paperbox',96,64,(214,214,210),lambda d,w,h:(d.rectangle([0,0,w,15],fill=(236,236,232)),d.line([0,16,w,16],fill=(150,150,146)),d.rectangle([14,26,60,40],fill=(38,70,132)),d.rectangle([14,45,48,48],fill=(120,122,126)),d.ellipse([w-26,28,w-14,34],fill=(60,60,60))),relief=.5,dirt=.05,edge=.12)
o='models/props/cs_office/';j='models/props_junk/';p='models/props_pipes/'
def litter():
 m=M();q=np.random.default_rng(12)
 for i in range(120):
  x,y=q.normal(0,20),q.uniform(-122,122);x=max(-48,min(48,x));a=q.uniform(0,6.28);w,l=q.uniform(2,7),q.uniform(3,10);u=np.array([math.cos(a),math.sin(a),0])*w/2;v=np.array([-math.sin(a),math.cos(a),0])*l/2;c=np.array([x,y,-3+q.uniform(0,.7)]);t=['paper','card','paper','navy','red','dark','green'][int(q.integers(0,7))]
  m.quad(c-u-v,c+u-v+[0,0,q.uniform(0,1.2)],c+u+v,c-u+v+[0,0,q.uniform(0,1.8)],t)
 for i in range(14):c=(q.normal(0,16),q.uniform(-110,110),-1.6);m.ball(c,q.uniform(1.2,2.2),['paper','card','steel'][i%3],6,4,(1,1,.7))
 return m.done()
models={
 o+'address':digits('52375'),
 o+'awning_long':awning(-112.6,120.9,(-103,111),5),o+'awning_short':awning(-63.2,64.7,(-53.6,54.6),6),
 **{o+'bookshelf%d'%k:shelf(k) for k in(1,2,3)},
 o+'cardboard_box01':carton(-12.6,12.3,-11.7,11.7,15.4,19.3,'x'),o+'cardboard_box02':carton(-6.2,6.3,-7.1,6.7,8.6,10.5,'y'),o+'cardboard_box03':carton(-6.4,6.2,-12.7,12.4,11.8,13.9,'y'),
 o+'chair_office':chair(),
 o+'coffee_mug':path(lathe(M(),[(0,1.7),(1,2.15),(5.3,2.15),(5.3,1.9),(1,1.8)],'white',n=11).tube((0,0,3.6),(0,0,3.8),1.85,1.85,'bark',10),[(0,1.9,4.4),(0,3.4,4.4),(0,3.4,1.8),(0,1.9,1.2)],.3,'white',6,.8).done(),
 o+'computer_caseb':loft(M(),[ring(13.1,5.5,1.2,-.1,(.1,0)),ring(13.1,5.5,1.2,1,(.1,0))],'dark','dark').box((-12.6,-5.1,1),(12.2,5.1,24),'cream',front='pc').box((12.2,-4.6,1.2),(13,4.6,23.4),'cream',front='pc').done(),
 o+'computer_keyboard':loft(M(),[ring(5.5,11.5,2,0),ring(5.3,11.3,2,1)],'cream','cream').quad((4.9,-10.6,1.05),(4.9,10.6,1.05),(-4.7,10.6,1.35),(-4.7,-10.6,1.35),'keys').done(),
 o+'computer_monitor':loft(loft(M(),[ring(5.5,7.7,2.4,0),ring(4.4,6.4,2.4,1.9)],'cream','cream'),[ring(1.6,2.4,.6,1.8,(-3.6,0)),ring(1.3,2,.6,19.6,(-3.8,0))],'cream','cream').box((-4,-3,16),(.6,3,20.2),'cream').box((.5,-11.2,7.9),(3.2,11.2,25.5),'cream',front='screen').done(),
 o+'computer_mouse':loft(M(),[ring(3.1,1.6,.8,0,(0,.2)),ring(2.8,1.4,.8,.8,(0,.2)),ring(1.7,.8,.5,1.5,(-.3,.2))],'cream','cream').done(),
 o+'crates_indoor':crates(False),o+'crates_outdoor':crates(True),
 o+'doorknob':handle(1),o+'doorknobb':handle(-1),
 o+'exit_ceiling':M().box((-1,-9.6,-15.7),(1,9.6,-2.9),'white',front='exit',back='exit').box((-2.6,-4.9,-2.9),(2.6,4.9,0),'white').done(),
 o+'exit_wall':M().box((-1,2.3,-6.5),(1,21.6,6.3),'white',front='exit',back='exit').box((-2.7,0,-4.8),(2.6,2.3,5.2),'white').done(),
 o+'file_box':(lambda m,q:[m.box((-13.1,-6.9,0),(13.1,6.9,12.8),'card',left='filebox',right='filebox',front='filebox',back='filebox',top='dark'),*[m.box((x,-6+q.uniform(0,.8),11),(x+.5,5.6,12.6+q.uniform(.8,3.8)),['paper','card','beige','green','navy'][int(q.integers(0,5))]) for x in np.linspace(-12,11.6,17)],m][-1])(M(),np.random.default_rng(2)).done(),
 **{o+'file_cabinet'+k:(lambda m,x,n_,z:[*[m.box((x-.02,-3,z*(i+.5)/n_+2),(x+w,3,z*(i+.5)/n_+3),'steel') for i in range(n_)],m][-1])(M().box((a,-y,0),(x,y,z),t,front=f),x,n_,z).done() for k,a,x,w,y,z,t,f,n_ in(('1',-13.7,12.6,1.1,10.5,63,'grey','cab4',4),('2',-10.1,9.4,.7,8,63,'grey','cab4',4),('3',-10,10,1,9.9,46.5,'beige','cab3',3))},
 o+'fire_extinguisher':path(lathe(M(),[(0,2.8),(.6,3.1),(15.6,3.1),(17.6,2.2),(18.8,1.1),(20.4,1)],'red',(4,0),14).box((1.6,-.5,20),(5,.7,21.4),'black').box((2.6,-.4,23.3),(8.4,.4,24.3),'black').box((2.6,-.4,21.4),(4,.4,23.4),'steel').box((0,-1,7),(1,1,13),'steel'),[(3.6,-.8,20.6),(3,-4.6,19.6),(3,-5.1,12),(3.4,-3.6,5)],.42,'black',6,3).done(),
 o+'ladder1':ladder(),
 o+'light_ceiling':M().box((-32,-16,.6),(32,16,6),'white').quad((-30,14,.5),(30,14,.5),(30,-14,.5),(-30,-14,.5),'lamp').done(),
 o+'light_inset':lathe(lathe(M(),[(-1,3.6),(-.8,4.4),(0,5.6)],'white',n=16),[(-1.6,.1),(-1.4,1.8),(-.9,3.6)],'lamp',n=14).done(),
 o+'light_outsidewall':cone(path(M().tube((0,0,0),(0,3,0),6.4,6.4,'dark',14),[(0,2,0),(0,41.4,0),(0,41.4,40.4),(0,86.4,40.4),(0,86.4,-10),(0,66,-26)],1.9,'dark',8,9),(0,68,-25),(0,58.5,-31.6),17,'dark','lamp').done(),
 o+'light_security':(lambda m:m.quad((2.9,-8,14.2),(8.9,-6.4,12),(8.9,6.6,12),(2.9,8.2,14.2),'dark').quad((8.9,-6.4,9),(8.9,6.6,9),(8.9,6.6,12),(8.9,-6.4,12),'dark').quad((2.9,-8,9),(8.9,-6.4,9),(8.9,-6.4,12),(2.9,-8,14.2),'dark').quad((8.9,6.6,9),(2.9,8.2,9),(2.9,8.2,14.2),(8.9,6.6,12),'dark'))(M().box((0,-8.9,0),(2.9,9.1,15),'dark').box((2.9,-7.4,1),(8.6,7.6,9.2),'lamp')).done(),
 o+'light_shop':M().quad((-31.6,-3.4,7),(31,-3.4,7),(31,-7.6,.4),(-31.6,-7.6,.4),'white').quad((31,3.6,7),(-31.6,3.6,7),(-31.6,7.8,.4),(31,7.8,.4),'white').quad((-31.6,-7.6,.4),(31,-7.6,.4),(31,-3.4,6.8),(-31.6,-3.4,6.8),'white').quad((31,7.8,.4),(-31.6,7.8,.4),(-31.6,3.6,6.8),(31,3.6,6.8),'white').box((-31.6,-3.6,5.6),(31,3.8,7),'white').tube((-31,-2.5,2.6),(30.4,-2.5,2.6),1.35,1.35,'lamp',8).tube((-31,2.6,2.6),(30.4,2.6,2.6),1.35,1.35,'lamp',8).box((-32.9,-6.2,0),(-31.2,6.4,7.2),'steel').box((30.6,-6.2,0),(32.3,6.4,7.2),'steel').tube((-20.1,0,7),(-20.1,0,43),.3,.3,'steel',5).tube((19.8,0,7),(19.8,0,43),.3,.3,'steel',5).done(),
 o+'microwave':M().box((-15.5,-11.7,0),(15.5,10.3,16.5),'cream',left='microwave').box((-7,10.3,2.6),(-6.2,11.8,13.6),'steel').done(),
 o+'offcertificatea':painting('cert',(-12,12,-12,12)),o+'offcorkboarda':painting('cork',(-21.4,21.1,-12,12),'oak'),
 o+'paper_towels':path(M(),[(-9,0,4.5),(9,0,4.5)],4.5,'paper',14).tube((-9.05,0,4.5),(9.05,0,4.5),1.5,1.5,'card',9).quad((-9,-6.9,.6),(9,-7.1,.2),(9,-3.4,1.4),(-9,-3.4,1.4),'paper').quad((-9,-3.4,1.4),(9,-3.4,1.4),(9,-7.1,.2),(-9,-6.9,.6),'paper').done(),
 o+'paperbox_pile_01':cartons(),
 o+'phone':loft(M(),[ring(5.3,3.8,.6,0),ring(5.2,3.7,.6,2)],'dark').quad((5.2,-3.7,2),(5.2,3.7,2),(-5.2,3.7,3.4),(-5.2,-3.7,3.4),'phone').quad((-5.2,-3.7,2),(5.2,-3.7,2),(5.2,-3.7,2.02),(-5.2,-3.7,3.4),'dark').quad((5.2,3.7,2),(-5.2,3.7,2),(-5.2,3.7,3.4),(5.2,3.7,2.02),'dark').box((-5.3,-3.6,2.6),(5.2,-1.4,3.8),'black').done(),
 o+'plant01':plant(),
 o+'projector':loft(M(),[ring(6.8,9.6,2,.8,(0,1.6)),ring(7.4,9.8,2,2.4,(0,1.6)),ring(7.2,9.6,2,7,(0,1.6)),ring(6,8.4,2,7.7,(0,1.6))],'cream','cream','dark').tube((0,-7.8,4.6),(0,-11.4,4.9),2.7,2.5,'black',14).tube((-5,-6,0),(-5,-6,1.6),.6,.6,'black',6).tube((5,-6,0),(5,-6,1.6),.6,.6,'black',6).box((-6,8,0),(6,9.4,1),'dark').done(),
 o+'projector_remote':loft(M(),[ring(1,3.4,.4,0,(-.15,.2)),ring(1.15,3.5,.5,.7,(-.15,.2)),ring(.9,3.2,.4,1.2,(-.15,.2))],'black','dark').done(),
 o+'radio':path(path(loft(M(),[ring(1.9,7.6,.5,0),ring(2.3,8.1,.6,1.4),ring(2.2,8,.6,8)],'dark','dark').box((2.2,-7.4,1),(2.35,7.4,7.6),'dark',front='radio'),[(0,-7.8,6),(0,-7.8,10.4),(0,7.8,10.4),(0,7.8,6)],.45,'black',6,1),[(-1.2,6.6,8),(-1.2,-1,20.1)],.14,'steel',4).done(),
 o+'shelves_metal':shelves(),
 o+'snowman_arm':path(path(path(M(),[(-6.2,0,-2.3),(-2,-.7,-1.4),(1,-1,.6),(3.4,-.4,1.2),(5.4,.2,2.4)],.42,'bark',5),[(3.4,-.4,1.2),(6.2,.4,1.5)],.2,'bark',4),[(3.2,-.4,1.2),(5.8,1.1,1)],.2,'bark',4).done(),
 o+'snowman_body':snowman(),
 o+'snowman_face':path(M().ball((0,-1.6,0),6.7,'snow',14,9,(1.05,1,.95)),[(0,4.4,.1),(0,6.4,.3),(.2,8.3,.6)],.7,'orange',7).ball((-2.6,3.9,2.2),.8,'black',7,5).ball((2.6,3.9,2.2),.8,'black',7,5).ball((-2,4,-2.4),.45,'black',6,4).ball((0,4.4,-2.9),.45,'black',6,4).ball((2,4,-2.4),.45,'black',6,4).done(),
 o+'snowman_hat':cap_(),
 o+'sofa':sofa(52.5,3),o+'sofa_chair':sofa(27.2,1),o+'table_coffee':coffee(),o+'table_meeting':table(),
 o+'trash_can':bin_(),o+'tv_plasma':screen_tv(),o+'vending_machine':soda(),
 o+'water_bottle':bottle(1.6,-5.2,5.2,'water'),
 **{o+k:v for k,v in railings.items()},
 'models/props_c17/handrail04_long':rail(),'models/props_c17/lamppost03a_on':lamp(),'models/props_c17/utilitypole01a':pole(),
 'models/props_foliage/shrub_01a':tree(5,30,1.1,4,spread=.34,start=7),'models/props_foliage/tree_deciduous_01a':tree(11,150,9.5,6,spread=.52),
 j+'garbage_milkcarton001a':path(lathe(M(),[(-8,5.2),(-7.4,5.8),(0,5.8),(4,4.6),(6.2,1.8),(6.6,1.6)],'white',n=8).tube((0,0,6.4),(0,0,8),1.9,1.9,'navy',8),[(0,2,6),(0,5.2,4.4),(0,5.7,0)],.7,'white',6).done(),
 j+'garbage_plasticbottle003a':bottle(3.1,-11.1,11.1,'green'),j+'glassjug01':bottle(3.2,0,11.7,'glass','dark'),
 j+'metalbucket01a':path(lathe(M(),[(-8,6.4),(7.4,8.3),(8,8.6),(8,8),(-6,6.2)],'steel',n=16).tube((0,0,-6.2),(0,0,-6),6.3,6.3,'dark',14),[(8.4,0,7),(6.4,5.4,5),(0,8.8,3.4),(-6.4,5.4,5),(-8.4,0,7)],.25,'dark',4).done(),
 j+'shoe001a':loft(loft(M(),[ring(6.5,2,1.2,-4.9,(0,-.4)),ring(6.6,2.1,1.2,-3.9,(0,-.4))],'black','black'),[ring(6.2,1.9,1.1,-3.9,(0,-.4)),ring(4.4,1.8,1.1,-1.6,(-1.8,-.4)),ring(2.7,1.7,.9,.4,(-3.6,-.4)),ring(2.9,1.7,.9,4.9,(-3.8,-.4))],'leather','dark').done(),
 j+'garbage256_composite002b':litter(),
 j+'trashdumpster01a':dumpster(),j+'trashdumpster02':skip(),j+'wood_pallet001a':pallet(),
 p+'pipeset08d_128_001a':straight(8,128),p+'pipeset08d_64_001a':straight(8,64),p+'pipeset32d_128_001a':straight(32,128),p+'pipeset32d_256_001a':straight(32,256),
 p+'pipeset08d_corner128r_001a':pipes(8,lambda z,y:[(63.8,-59+y,z),(-58+y,-59+y,z),(-58+y,63.8,z)]).box((60.2,-65,-14),(62.3,-63,14),'dark').box((-64,-51.3,-14),(-62,-49.2,14),'dark').done(),
 p+'pipeset08d_corner128u_001a':pipes(8,lambda z,y:[(63.8,y,z-50),(z-50,y,z-50),(z-50,y,63.8)]).box((60.2,-6,-64),(62.3,-4,-36),'dark').box((-64,-6,13.8),(-36,-4,15.9),'dark').done(),
 p+'pipeset32d_corner128d_001a':pipes(32,lambda z,y:[(63.8,y,z+39.2),(-40-z,y,z+39.2),(-40-z,y,-63.8)]).box((60,-19,14),(64,-17,64),'dark').box((-64,-19,-26),(-14,-17,-22),'dark').done(),
 'models/props_trainstation/bench_indoor001a':bench()}
for i,c in enumerate(paintings):models[o+'offpainting'+c]=painting('art'+c,frames[c],['black','walnut','brass'][i%3])
for c in posters:models[o+'offinsp'+c]=painting('insp'+c,(-23,22.5,-14,18.2))

if __name__=='__main__':
 for k,v in models.items():print(k[7:],len(v)//3,v[:,:3].min(0).round(1),v[:,:3].max(0).round(1))
 print('sheet used to',cur);sheet.save('sheet.jpg',quality=88)
