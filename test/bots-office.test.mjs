process.env.GAME_MAP='office'
const {bots}=await import('./bots.mjs')
bots(0)
