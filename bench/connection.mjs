// How often does news from the server visibly move a player from where their own screen had them?
import {play} from '../test/connection.mjs'
const wires={
 'Wi-Fi, 60 ms':{delay:22,jitter:16},
 'uneven, 100 ms':{delay:35,jitter:30},
 '60 ms, 2% lost, WebSocket':{delay:22,jitter:16,loss:.02},
 '60 ms, 2% lost, WebRTC':{delay:22,jitter:16,loss:.02,ordered:false}
}
export default async()=>Object.fromEntries(Object.entries(wires).map(([name,wire])=>['corrected: '+name+' (%)',100*play({...wire,seconds:60})]))
