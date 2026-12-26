// Trusted extension point for this checkout. Loaded in Node, a worker and
// the renderer. Keep module initialization independent of the DOM and Node.
export function createMode(api){
  // Return a fresh hook object per Classic match. See docs/sdk.md.
  return null
}
export function mount({scene,camera,renderer,THREE,hud}){
  // Return a draw(snapshot, localSeat) callback for the Classic renderer.
  return null
}
