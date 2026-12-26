// Firefox can stall while resolving a JSON module shared by the worker
// and rules module. Load the preset once as data, just like the map.
const response=await fetch(new URL('config.json',import.meta.url))
if(!response.ok)throw Error('Missing game configuration')
export default await response.json()
