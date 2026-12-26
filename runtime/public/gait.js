// Horizontal map units per full left/right cycle, measured from the clips.
export const runThreshold=144
export function strideLength(speed,height){
 return height<63?70:speed<runThreshold?107:148
}
export function cycleDelta(from,to){
 return (to-from+1.5)%1-.5
}
// Run clip contacts occur near frames 6/16 and 14/16.
export function footfall(from,to){
 const advance=cycleDelta(from,to)
 return advance>0&&Math.floor((from+.125)*2)!==Math.floor((from+advance+.125)*2)
}
