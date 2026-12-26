const buttons=['lobbyFull','touchFull','fullButton'].map(id=>document.getElementById(id))
const guide=document.getElementById('installGuide')
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
const standalone=matchMedia('(display-mode: standalone)')
const full=()=>document.fullscreenElement||document.webkitFullscreenElement
function sync(){
 const installed=ios&&(navigator.standalone||standalone.matches)
 for(const button of buttons){
  button.hidden=!!installed
  button.disabled=false
  button.textContent=full()?'Exit fullscreen':ios?'Full screen setup':'Fullscreen'
  button.onclick=fullscreen
 }
}
export async function fullscreen(){
 if(ios&&!full()){
  if(!navigator.standalone&&!standalone.matches&&!guide.open)guide.showModal()
  return
 }
 const root=document.documentElement
 try{
  if(full())await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
  else await (root.requestFullscreen||root.webkitRequestFullscreen).call(root)
 }catch{
  for(const button of buttons)button.textContent='Fullscreen unavailable'
  setTimeout(sync,3000)
 }
}
document.addEventListener('fullscreenchange',sync)
document.addEventListener('webkitfullscreenchange',sync)
standalone.addEventListener?.('change',sync)
sync()
