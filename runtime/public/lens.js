// Arms and gun are drawn with a lens of their own (`view`). This gives the point, relative to the
// world's camera, that shows up on the same spot of the screen.
export function throughLens(out,point,camera,view){
 const wider=Math.tan(camera.fov*Math.PI/360)/Math.tan(view.fov*Math.PI/360)
 return out.set(point.x*wider,point.y*wider,point.z)
}
