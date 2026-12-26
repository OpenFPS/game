// Studio triangles wind clockwise against their authored normals. Three's
// double-sided lighting flips normals on back faces, so reverse the indices
// once at import. Keep the original positions, weights and normals together.
export function studioIndices(count,source){
 const indices=new Uint32Array(count)
 for(let i=0;i<count;i+=3){
  indices[i]=source?source[i]:i
  indices[i+1]=source?source[i+2]:i+2
  indices[i+2]=source?source[i+1]:i+1
 }
 return indices
}
