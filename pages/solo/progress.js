import {blank,restore,choose,grant,packLoadout} from './profile-data.js'

// Keep the original solo key. Public and friends hosts can report awards,
// but their supplied profile objects never replace this browser's save.
export function progress(prefix,mode,variant=''){
  const suffix=':'+mode+variant
  const key='cc:solo:v1:'+prefix+suffix
  const legacy='cc:solo:v1:'+prefix+'solo/public/index.html'+suffix
  let data=blank(),last=0,joined=false
  try{
    data=restore(JSON.parse(localStorage.getItem(key)??localStorage.getItem(legacy)??
      localStorage.getItem(legacy.replace('/counter-strike-community-web/','/Counter-Strike-community-web/'))))
  }catch{}
  function save(){
    try{localStorage.setItem(key,JSON.stringify(data))}catch{}
  }
  function change(edit){
    if(mode!=='classic'||!choose(data,edit))return false
    save()
    return true
  }
  let pendingModel
  function join(i){
    pendingModel=i.model
    last=0;joined=false
    return mode==='classic'?{...i,loadout:packLoadout(data)}:i
  }
  function online(m){
    if(m.team!=null){
      joined=true
      change({team:m.team,model:pendingModel})
    }
    if(m.profile||m.lobby)m.profile=data
    const award=m.award
    if(award){
      delete m.award
      if(mode==='classic'&&joined&&Number.isSafeInteger(award.serial)&&award.serial>last){
        const earned=grant(data,award.code)
        if(earned){
          last=award.serial
          save()
          m.profile=data
          m.award=earned
        }
      }
    }
    return m
  }
  return {
    get data(){return data},
    solo(profile){data=restore(profile);save()},
    change,online,join,
    rejoin(i){return join({...i,model:data.models[i.team]})}
  }
}
