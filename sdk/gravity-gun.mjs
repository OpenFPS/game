// Trusted example. Copy createMode into runtime/public/mod.js and keep mount.
// Hold use on a barrel or tyre to carry it. Fire to throw it.
export function createMode(api){
  const carried=new Map()
  const drop=id=>{
    if(!carried.has(id))return
    api.props.hold(carried.get(id),null)
    carried.delete(id)
  }
  return {
    version:1,
    round(){carried.clear()},
    death({to}){drop(to)},
    command(player,input){
      const {id}=player
      const seen=input.use&&api.look(id,300)
      if(!seen){drop(id);return}
      if(!carried.has(id)){
        if(!Number.isInteger(seen.prop))return
        carried.set(id,seen.prop)
      }
      const prop=carried.get(id)
      if(input.fire){
        drop(id)
        api.props.move(prop,{velocity:seen.dir.map(x=>x*900)})
        return {...input,use:false,fire:false}
      }
      api.props.hold(prop,seen.from.map((x,i)=>x+seen.dir[i]*90))
    }
  }
}
