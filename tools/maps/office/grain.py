"""The close-up surface of each kind of material: red and green tilt the light, blue lightens or darkens.
Sixteen cells of 256, each a tile of 224 with 16 of its own other side around it."""
import numpy as np
from PIL import Image
from finish import KINDS
N=224;yy,xx=np.mgrid[0:N,0:N]/N;rng=np.random.default_rng(3)
def cloud(fx,fy,power=1.,seed=0):
 """Noise that repeats, about fx by fy blobs across."""
 r=np.random.default_rng(seed).normal(size=(N,N));F=np.fft.fft2(r);ky=np.fft.fftfreq(N,1/N)[:,None];kx=np.fft.fftfreq(N,1/N)[None]
 g=np.exp(-.5*((kx/fx)**2+(ky/fy)**2))*((kx/fx)**2+(ky/fy)**2+1e-9)**(power/2);a=np.fft.ifft2(F*g).real;return a/a.std()
def dots(n,r,seed,depth=1):
 q=np.random.default_rng(seed);a=np.zeros((N,N))
 for x,y,s in zip(q.uniform(0,1,n),q.uniform(0,1,n),q.uniform(.5,1,n)):
  dx=(xx-x+.5)%1-.5;dy=(yy-y+.5)%1-.5;a-=depth*np.exp(-(dx*dx+dy*dy)/(r*s)**2)
 return a
def lines(n,seed,long,width,angle=.12):
 q=np.random.default_rng(seed);a=np.zeros((N,N))
 for _ in range(n):
  t=q.normal(0,angle);c,s=np.cos(t),np.sin(t);dx=(xx-q.uniform()+.5)%1-.5;dy=(yy-q.uniform()+.5)%1-.5;u=dx*c+dy*s;w=dy*c-dx*s;a-=q.uniform(.4,1)*np.exp(-(w/width)**2)*np.exp(-(u/long)**6)
 return a
warp=.05*cloud(1.4,2.2,.5,1)
rings=np.sin(2*np.pi*(7*yy+1.6*warp*10*np.ones_like(yy)))
weave=np.maximum(np.abs(np.sin(np.pi*28*xx))*(np.floor(28*yy)%2),0)+np.abs(np.sin(np.pi*28*xx+np.pi/2))*((np.floor(28*yy)+1)%2);weave*=np.abs(np.sin(np.pi*28*yy))**.5
cells=np.abs(cloud(16,16,1,8))**.6
S={ # height, how strongly it shows in the light, and in the colour
 'woodx':(.55*rings+.8*cloud(4,60,.6,2)+1.2*lines(70,4,.09,.004),1.,.05),
 'paint':(.6*cloud(38,38,1,5)+1.1*lines(9,6,.16,.0022,3),.55,.016),
 'rough':(.9*cloud(26,26,.8,7)+1.6*dots(50,.012,9)+.7*cloud(5,5,.6,10),1.25,.06),
 'metal':(.9*cloud(3,90,.5,11)+.7*lines(26,12,.3,.0022,.05),.5,.03),
 'plastic':(.9*cloud(55,55,1,13),.6,.014),
 'cloth':(1.7*weave+.35*cloud(20,20,1,14),1.6,.085),
 'leather':(1.5*cells+.5*cloud(7,7,.6,15)+.8*lines(8,16,.14,.004,3),1.15,.05),
 'card':(.8*cloud(6,70,.6,17)+.5*np.sin(2*np.pi*32*yy)+.4*cloud(50,50,1,18),.6,.04),
 'bark':(1.8*np.abs(cloud(22,4,.7,19))+.7*cloud(40,18,1,20),2.4,.13),
 'snow':(.8*cloud(30,30,.8,21)+1.3*cloud(7,7,.5,22),.34,.012),
 'gloss':(.5*cloud(5,5,.6,23)+.8*lines(7,24,.12,.0016,3),.16,.006),
 'leaf':(.8*cloud(30,8,.8,25)+1.2*np.abs(np.sin(np.pi*8*(xx+.4*np.abs(yy-.5)))),.8,.07)}
S['woody']=S['woodz']=S['woodx']
def sheet():
 out=np.full((1024,1024,3),128,'u1')
 for name,(h,bump,tone) in S.items():
  h=h-h.mean();g=lambda ax:(np.roll(h,-1,ax)-np.roll(h,1,ax))*bump*.5;n=np.dstack([-g(1),-g(0)]);n/=np.sqrt(1+(n**2).sum(2))[:,:,None]
  a=np.dstack([128+127*n[:,:,0],128+127*n[:,:,1],128*(1+tone*np.clip(h/h.std(),-2.6,2.6))]);a=np.pad(np.clip(np.rint(a),0,255).astype('u1'),((16,16),(16,16),(0,0)),'wrap')
  k=KINDS.index(name);out[k//4*256:k//4*256+256,k%4*256:k%4*256+256]=a
 return Image.fromarray(out)
if __name__=='__main__':sheet().save('grain.png')
