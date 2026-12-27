// Starts somebody else's mod in the sandbox, away from the page, to learn what it is and what it asks for.
import {ownMod,told} from './own-mod.js'
postMessage({info:told(await ownMod(true))})
