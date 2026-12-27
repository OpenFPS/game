// How fast a host plays a match. Every tick is the same as always. Only the time between them changes,
// so slow motion slows everything alike and changes no result.
export const tickTime=match=>1000/60/(match?.timeScale??1)
// Two ticks per update, but not in slow motion, where that would be too long.
export const due=match=>(match.timeScale??1)<.75||match.frame%2===0
