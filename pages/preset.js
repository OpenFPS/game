// Only these data fields cross the boundary from a fork into the stock engine.
export function preset(input,primary){
  if(!input||typeof input!=='object'||Object.keys(input).some(k=>!['title','goal','seconds','radius','distances','guns'].includes(k)))
    throw Error('Unknown SDK field')
  const {title,goal,seconds,radius,distances=[435,250,640,800],guns}=input
  const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max
  if(typeof title!=='string'||!title.trim()||title.length>32||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(title)||
    !integer(goal,1,100)||!integer(seconds,10,600)||!Number.isFinite(radius)||radius<4||radius>40||
    !Array.isArray(distances)||!integer(distances.length,1,16)||!distances.every(d=>integer(d,250,800))||
    !Array.isArray(guns)||!integer(guns.length,1,32)||!guns.every(g=>typeof g==='string'&&primary.includes(g)))
    throw Error('Invalid range preset')
  return {title,goal,seconds,radius,distances:[...distances],guns:[...guns]}
}
