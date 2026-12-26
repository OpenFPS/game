// Resolve before the worker advertises readiness, including on peer handoff.
export async function loadWorld(url,map){
  if(new URL(url).searchParams.get('mode')==='quickdraw')return null
  try{
    const {safeWorld}=await import('./vphysics.js')
    return safeWorld(map)
  }catch(error){
    console.error('OPhysics unavailable, using sweep physics',error)
    return null
  }
}
