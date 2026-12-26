// How a weapon leaves the hands, from measurements of the original game. It is
// aimed at a spot 100 units along the view from the middle of the body, or at
// the middle of the body itself when the owner has died, and lobbed there from
// just in front of the eyes. The flight peaks a fifth of the way's length above
// the higher end. Half the owner's speed and a little lift are added on top.
const gravity=800,forward=10,reach=100,lob=.2,lift=110,inherit=.5,turn=100*Math.PI/180

export function toss(a,thrown=true,blocked){
 const [x,y,z,vx,vy,vz]=a.p,tall=a.p[7],c=Math.cos(a.yaw),s=Math.sin(a.yaw)
 const middle=tall>60?36:27,flat=thrown?reach*Math.cos(a.pitch??0):0
 const p=[x+forward*c,y+forward*s,z+tall-8]
 const to=[x+flat*c,y+flat*s,z+middle+(thrown?reach*Math.sin(a.pitch??0):0)]
 const v=[vx*inherit,vy*inherit,vz*inherit+lift]
 if(!blocked?.(p,to)){
  const d=to.map((q,k)=>q-p[k]),apex=Math.max(0,d[2])+lob*Math.hypot(...d)
  const time=Math.sqrt(2*apex/gravity)+Math.sqrt(2*(apex-d[2])/gravity)
  v[0]+=d[0]/time;v[1]+=d[1]/time;v[2]+=Math.sqrt(2*gravity*apex)
 }
 return {p,v,spin:[turn,turn,turn]}
}
