// Sounds made here instead of loaded: glass, cardboard, plastic, crockery, wood, a gate's motor and a
// soda machine. Each is a function of the time in seconds, played by sound.js like any other clip.
const TAU=2*Math.PI
// The same rattle every time, so that everybody hears the same thing.
const dice=seed=>()=>{seed=Math.imul(seed^seed>>>15,0x2c1b3c6d)+0x9e3779b9|0;return (seed>>>0)/2**31-1}
// Short rings or knocks at scattered moments. `low` to `high` in Hz.
function pieces(seed,count,low,high,fade,spread,first=0){
 const r=dice(seed),list=Array.from({length:count},(_,k)=>({at:k?first+(r()*.5+.5)**2*spread:first,f:low*(high/low)**(r()*.5+.5),a:.35+.3*(r()+1),d:fade*(.5+.5*(r()+1)/2)}))
 return t=>{let v=0;for(const {at,f,a,d} of list){const s=t-at;if(s>0&&s<6*d)v+=a*Math.sin(TAU*f*s)*Math.exp(-s/d)}return v/Math.sqrt(count)}
}
const hiss=(seed,fade,smooth=0)=>{const r=dice(seed);let last=0;return t=>{last+=(r()-last)*(1-smooth);return last*Math.exp(-t/fade)}}
const mixed=(...parts)=>t=>parts.reduce((s,[f,much])=>s+f(t)*much,0)
const recipes={
 glass:[1.1,()=>mixed([hiss(3,.05),.7],[pieces(5,46,2100,9200,.045,.55),1.5],[pieces(9,14,900,2600,.03,.06),.8])],
 cardboard:[.35,()=>mixed([hiss(11,.07,.72),1.5],[pieces(13,8,90,260,.03,.12),.9])],
 plastic:[.45,()=>mixed([hiss(17,.03,.3),.8],[pieces(19,16,420,1700,.018,.22),1.3])],
 pottery:[.7,()=>mixed([hiss(23,.03,.4),.6],[pieces(29,22,700,3100,.03,.32),1.3],[pieces(31,4,140,240,.05,.03),.7])],
 wood:[.5,()=>mixed([hiss(37,.035,.6),1],[pieces(41,10,160,620,.03,.14),1.4])],
 can:[.7,()=>mixed([pieces(43,4,110,190,.05,.3),1.1],[pieces(47,10,900,2300,.03,.3,.24),.9],[hiss(53,.03,.6),.5])],
 gate:[1.75,()=>{
  const r=dice(59),slam=pieces(61,9,60,420,.09,.05,1.28);let rough=0
  return t=>{
   rough+=(r()-rough)*.12
   const on=Math.min(1,t*12)*Math.min(1,Math.max(0,(1.3-t)*14)),chain=.55+.45*Math.sign(Math.sin(TAU*17*t))
   return on*(.34*Math.sin(TAU*58*t)+.2*Math.sin(TAU*116*t+.4)+.9*rough*chain)+1.3*slam(t)
  }
 }]
}
const made=new Map()
export const isNoise=name=>Object.hasOwn(recipes,name)
export function noise(ctx,name){
 if(made.has(name))return made.get(name)
 const [length,build]=recipes[name],rate=ctx.sampleRate,buffer=ctx.createBuffer(1,Math.ceil(length*rate),rate),out=buffer.getChannelData(0),wave=build()
 let top=0
 for(let k=0;k<out.length;k++){out[k]=wave(k/rate);top=Math.max(top,Math.abs(out[k]))}
 const end=out.length-rate*.03
 for(let k=0;k<out.length;k++)out[k]*=.85/top*(k>end?(out.length-k)/(out.length-end):1)
 made.set(name,buffer)
 return buffer
}
