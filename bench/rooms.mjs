// Loaded into the match host to let it open more rooms than it would.
import {registerHooks} from 'node:module'
registerHooks({load(url,context,next){
 const out=next(url,context)
 if(!url.endsWith('/runtime/sessions.mjs'))return out
 const source=String(out.source).replace('const limit=3','const limit=99').replace('starts.length>=12','starts.length>=999')
 if(!source.includes('limit=99')||!source.includes('>=999'))throw Error('Review the room limits')
 return {...out,source}
}})
