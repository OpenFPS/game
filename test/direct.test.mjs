// The codes two friends hand each other when there is no server.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'
register('./parity/resolve.mjs',import.meta.url)
const {encode,decode}=await import('../pages/solo/direct.js')
const print=Array.from({length:32},(_,j)=>(j*7).toString(16).padStart(2,'0').toUpperCase()).join(':')
const sdp=['v=0','a=ice-ufrag:ab+/','a=ice-pwd:0123456789abcdefghijkl','a=fingerprint:sha-256 '+print,
 'a=candidate:1 1 udp 2113937151 370587d2-8271-4400-82ea-ef09fe65afae.local 59157 typ host','a=candidate:2 1 UDP 1677729535 203.0.113.2 43499 typ srflx raddr 0.0.0.0 rport 0',
 'a=candidate:3 1 udp 1 2001:db8::1 5000 typ host','a=candidate:4 1 tcp 1 192.0.2.1 9 typ host tcptype active','a=candidate:5 1 udp 1 192.0.2.7 9 typ relay',''].join('\r\n')
const raw=o=>Buffer.from(JSON.stringify(o)).toString('base64url')
test('a code carries what the other browser needs, and nothing more',()=>{
 const code=encode('offer','0123abcd',sdp),d=decode('https://example.org/dust2/?direct=1#'+code+'\n','offer')
 assert(code.length<400);assert.equal(d.id,'0123abcd')
 for(const part of ['a=ice-ufrag:ab+/','a=ice-pwd:0123456789abcdefghijkl','a=fingerprint:sha-256 '+print,'a=setup:actpass'])assert(d.sdp.includes(part+'\r\n'),part)
 assert.deepEqual(d.candidates.map(c=>c.split(' ').slice(4,8).join(' ')),['370587d2-8271-4400-82ea-ef09fe65afae.local 59157 typ host','203.0.113.2 43499 typ srflx','2001:db8::1 5000 typ host'])
 assert(decode(encode('answer','0123abcd',sdp),'answer').sdp.includes('a=setup:active'))
})
test('anything else is refused with a reason',()=>{
 const good=JSON.parse(Buffer.from(encode('offer','0123abcd',sdp),'base64url'))
 assert.doesNotThrow(()=>decode(raw(good),'offer'))
 const bad=[[0,2],[1,1],[2,'x'],[2,null],[3,'ab\r\na=evil:1'],[3,7],[4,'short'],[4,'0123456789abcdefghijkl\n'],[5,'AAAA'],[5,null],[6,null],[6,[['1.2.3.4',0,0]]],[6,[['1.2.3.4',1.5,0]]],[6,[['a b',5,0]]],[6,[['1.2.3.4\r\n',5,0]]],[6,[['1.2.3.4',5,2]]],[6,[[{},5,0]]],[6,[null]],[6,Array(13).fill(['1.2.3.4',5,0])]]
 for(const [k,v] of bad)assert.throws(()=>decode(raw(good.with(k,v)),'offer'),/invite is incomplete/,k+' '+JSON.stringify(v))
 for(const text of ['','   ','#','not a code!','a'.repeat(5000),raw({}),raw(null),raw([])])assert.throws(()=>decode(text,'answer'),/complete reply code/)
})
test('a friend who is quicker than the host still gets in',async t=>{
  const channel=()=>({readyState:'open',sent:[],send(m){this.sent.push(m)}}),made=[]
  class Fake{
    iceGatheringState='complete'
    connectionState='new'
    channels={}
    constructor(){made.push(this)}
    createDataChannel(name){return this.channels[name]=channel()}
    async createOffer(){return {type:'offer',sdp}}
    async setLocalDescription(d){this.localDescription=d}
    // The connection is up and the friend says hello before this has finished.
    async setRemoteDescription(){this.channels.control.onmessage({data:JSON.stringify({mode:'classic',build:'b'})})}
    close(){this.closed=true}
  }
  const print=Array.from({length:32},()=>'AB').join(':'),sdp='a=ice-ufrag:abcd\r\na=ice-pwd:'+'x'.repeat(24)+'\r\na=fingerprint:sha-256 '+print+'\r\n'
  const before=globalThis.RTCPeerConnection;globalThis.RTCPeerConnection=Fake;t.after(()=>{globalThis.RTCPeerConnection=before})
  const {host,encode}=await import('../pages/solo/direct.js')
  // Also while the page of the host is still loading its game, and has not said what it plays.
  for(const loading of [false,true]){
    const room=host(),wire=room.open(),begin=()=>wire.send(JSON.stringify({key:'new',mode:'classic',build:'b'}))
    if(!loading)begin()
    const id=JSON.parse(Buffer.from(await room.invite(),'base64url'))[2],accepted=room.accept(encode('answer',id,sdp))
    if(loading){await new Promise(r=>setTimeout(r,20));assert.equal(room.guests,0);begin()}
    await Promise.race([accepted,new Promise((_,no)=>{const late=setTimeout(()=>no(Error('Still connecting')),500);t.after(()=>clearTimeout(late))})])
    assert.equal(room.guests,1);assert(!made.at(-1).closed)
  }
})
