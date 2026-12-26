// Who is asking, for sharing out seats and rooms fairly. Hosts listen on this machine only, so what
// comes through the tunnel carries the address Cloudflare saw. Without a tunnel nobody has one, and
// no limit applies. Many people can share one address: keep the limits well above a full match.
import {isIP} from 'node:net'
export function visitor(req){
 const address=req.headers?.['cf-connecting-ip']
 if(typeof address!=='string'||!isIP(address))return null
 if(isIP(address)===4)return address
 // One household gets a whole /64 of these.
 const [head,tail='']=address.toLowerCase().split('::'),front=head?head.split(':'):[],back=tail?tail.split(':'):[]
 const all=address.includes('::')?[...front,...Array(Math.max(0,8-front.length-back.length)).fill('0'),...back]:front
 return all.slice(0,4).map(part=>parseInt(part,16).toString(16)).join(':')
}
// At most this many at once for each visitor.
export function share(most){
 const held=new Map()
 return {
  has:who=>who===null||(held.get(who)||0)<most,
  // Gives back the function that returns it, or nothing when there is no room.
  take(who){
   if(who===null)return ()=>{}
   const n=held.get(who)||0
   if(n>=most)return
   held.set(who,n+1)
   let back=false
   return ()=>{
    if(back)return
    back=true
    const left=held.get(who)-1
    if(left)held.set(who,left)
    else held.delete(who)
   }
  }
 }
}
