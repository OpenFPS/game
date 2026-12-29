# Community engine SDK v1

Choose the smallest extension that handles the idea.

| What you want | Start here | Where it runs |
| --- | --- | --- |
| Publish your own game | [Mods](#mods), then [Publish it](#publish-your-game) | In everybody's server browser: solo and friends rooms |
| Change rules, spawns or scoring in a moving game | [Mods](#mods) | Solo and friends rooms on your site, and your own Node host. In a sandbox |
| Add an engine capability for everyone | [Contribution worktrees](../CONTRIBUTING.md) | Upstream review, tests and release |

## Mods

A mod is one JavaScript file. It says what it is in `info` and returns its hooks from `createMode(api)`, which runs once per match. This one changes the starting weapon, makes everybody a little faster and counts eliminations on the screen:

```js
export const info = {name: 'Light feet', version: '1.0.0', uses: ['weapons', 'players']}

export function createMode(api) {
  let eliminations = 0
  return {
    round() { eliminations = 0 },
    spawn(player) {
      api.give(player.id, 'scout')
      api.speed(player.id, 1.1)
    },
    death(event) {
      if (event.from !== event.to) eliminations++
    },
    hud: () => [{text: 'Eliminations ' + eliminations, x: 4, y: 40, align: 'left'}]
  }
}
```

Check it, then play it on your own computer:

```sh
npm run mod:check -- sdk/my-mod.mjs
GAME_MODE=sdk/my-mod.mjs npm run classic
```

For solo games and friends rooms on your site, copy the file over [mod.js](../runtime/public/mod.js) and build. While that file holds only comments, players get the stock game and never download the sandbox. Mods do not run in public matches.

### Publish your game

1. [Fork this repository](https://github.com/OpenFPS/game/fork) as a public project. Enable **Actions**, and choose **GitHub Actions** under **Settings → Pages → Source**.
2. Put your mod in [runtime/public/mod.js](../runtime/public/mod.js) and set `PUBLIC=true` in [community.env](../community.env). Commit to main.
3. When Actions finishes, play it on your own site.

The name, version and description in the list come from `info`, next to your GitHub name, so several games may share a name. The build starts the mod once and stops if it is broken. It publishes the file under its SHA-256, as `mods/HASH.js`, and a `release.json` that names it.

The server browser links to `dust2/?mod=OWNER/REPOSITORY&v=HASH` on the official site. That page downloads the file from your site, refuses it if the hash differs, and starts it in the sandbox to read what it is. Players go straight to its lobby, with its name, yours and its descriptions. **Disclaimer** there tells them what it can do, and that nobody has reviewed it. The match starts once they join a team, in our copy of the game. Guests in a friends room see the same lobby. Listed games do not run in public rooms yet, and do not count towards unlocks.

Every change to the file is a new version with a new hash. Links to the last three releases before it keep working.

### Your game and new versions of the engine

A listed game always runs on the engine of the official site. You do not have to update your fork when Dust2, the weapons or the menus change here, and your game stays in the list for as long as your site has it. If publishing a change fails, the version before it stays up.

- **What `mod-v1` offers today it will still offer tomorrow.** Hooks, `api` calls, their meaning and the words in `uses` are only added to.
- **Every listed game is played with bots before a new engine goes out**, as `node sdk/play.mjs runtime/public/mod.js` does for yours. It reports errors and places where players cannot move.
- **Weapons follow the base game** unless your mod sets its own values under `weapons`.

### The sandbox

A mod runs in a small JavaScript engine of its own, inside WebAssembly, in solo, in friends rooms and on Node alike. It has no files, network, page, clock or accounts, and gets no object of the game: `api.match`, `api.map`, `api.shop` and the players it is handed are read-only copies. To change something, it calls `api`. It cannot import other files. `Date` and `Proxy` do not exist. `Math.random()` gives each match its own series.

`info.uses` lists what the mod may do. Anything else is refused with an error that names the missing word. Players find the list under **Disclaimer** in the lobby.

| Word | Allows |
| --- | --- |
| weapons | `give` |
| players | `respawn`, `place`, `speed`, `health` |
| damage | the `damageScale` hook, `bullets.remove` |
| input | the `command` hook |
| chat | the `say` hook |
| props | `props.move`, `hold`, `freeze`, `hide`, `show`, `tie` |
| explosions | `explode` |
| score | `finish`, `clock` |
| time | `timeScale` |
| rules | settings such as `movement`, `weapons`, `game`, `mix`, `customObjective`, `lockedLoadout`, `freeForAll` |

`name` has up to 32 characters, `version` three numbers, and the optional `description` up to 240 characters.
Players see it under the title. The optional `about` is the long description below it, up to 4000 characters.
Both may use Markdown: `**bold**`, `*italics*` and `` `code` `` in either, and headings, lists, quotes and rules in `about`. Links, pictures and HTML stay plain text.
`cover:'guns'` gives your game that picture in the list and beside its title. Covers ship with the engine, so to add one, send its `cover-NAME.jpg` in a pull request and add the name to `covers` in [mod-info.js](../runtime/public/mod-info.js).

```js
export const info={
 name:'Gun game',version:'1.0.0',uses:['weapons','players'],
 description:'Every kill gives you the **next weapon**.',
 about:`
## How it works
- Everybody starts with the Glock.
- A knife kill takes a level from its victim.
`
}
```

| Limit | Size |
| --- | --- |
| The file | 256 KB |
| Memory | 8 MB |
| Work | About 1.5 ms per tick on a desktop computer. Unused time is saved, up to about 20 ms |
| One message in or out | 64 KB |

Work is counted in steps, not in time, so a mod costs the same on a fast and a slow computer. Calls into the game cost some as well. A mod that goes over a limit ends its match, and the players are told. `npm run mod:check` plays half a minute with bots and prints what the mod uses.

### Hooks

| Hook | When it runs |
| --- | --- |
| round() | After the roster, gear and spawn locations reset. Timers from the previous round have been cleared |
| spawn(player) | Once per player after round setup and on explicit respawn |
| join(player), leave(player) | When a human takes or vacates a seat. At initial spawn seats are still bots |
| command(player, input) | After input selection, including bot commands. Return the fields to change. The rest stay as they were. Only what a player could press gets through |
| death(event) | During simulation. Fields include from, to, weapon, head, through and frame |
| tick() | Once per active simulation frame, including freeze time. Use match.frame > match.freeze for active play |
| hit(event) | A movable prop was shot, stabbed or caught in a blast. Fields: prop, from, weapon, amount, at. Once per pellet, at the end of the tick |
| say(player, text) | A player typed in chat. Return true to keep it out of the chat, for commands |
| end(team, reason) | After a round win. Team 0 is T and 1 is CT |
| state() | Each snapshot. Return compact public JSON, at most 4096 serialized characters. Keep secrets and server-only state out |
| hud() | Once per tick. Return what to show on the screen, see below |

`hud()` returns a list of items. The game draws them, as plain text and bars:

| Field | Meaning |
| --- | --- |
| text, bar | Up to 80 characters, and a bar filled from 0 to 1. One of them or both |
| x, y | Place on the screen in percent, from 2 to 98 and 4 to 96 |
| at | A point `[x,y,z]` in the map instead. Hidden while it is out of view |
| size, align, color | `'small'` or `'large'`, `'left'` or `'right'`, and `'#rrggbb'` |
| team | 0 or 1 to show it to one side only |
| player | A player's id to show it to that player only |

Each player sees up to 16 items, out of 64 in the list. Mods do not learn names. Write `{3}` in a text, or in the reason for `api.finish`, and players read the name of player 3.

The API exposes version, tickRate (60 Hz), match, map, shop and isHuman(id). `match` has frame, freeze (the frame play starts), time (ticks left), timeScale, round, score, size, result, bomb and players. Each player has an id, team, human, hp, armor, loadout, weapon, ammo, reserve, cash, kills, deaths, yaw, pitch, grounded and a movement array p. Positions occupy indices 0–2 and velocity occupies 3–5. Z points up. Input changes made only on the server may cause prediction corrections.

- Return `movement` to change how players move. Simulation and prediction both use it, so it causes no corrections:

  | Setting | Stock | Range | Effect |
  | --- | --- | --- | --- |
  | gravity | 800 | 0–4000 | Fall speed of players |
  | friction | 4 | 0–20 | How fast you stop on the ground |
  | airAcceleration | 10 | 0–1000 | Air control. Surf and bunny hop servers use 100 or more |
  | jumpHeight | 57 | 0–1000 | Units, at any gravity |
  | stamina | 1 | 0–4 | How long a jump slows you. 0 turns it off |
  | autoHop | false | | Holding jump hops again on landing |
  | hopCap | 1.1 | 0–100 | Fastest a jump may start, as a multiple of run speed. 0 means no cap |
  | topSpeed | 3500 | 100–10000 | Most speed along each axis |

  For example, `movement: {airAcceleration: 100, stamina: 0, autoHop: true, hopCap: 0}` for bunny hopping, or `{airAcceleration: 150}` for surfing. Set `damageScale` to 0 for falls as well.
- Return `game: 'csgo'` to play by CS:GO's rules instead of Source's: run speeds, friction, air control, jump stamina and bunny hop cap, [measured from the game](../test/reference/README.md). `movement` settings still apply on top. The default is `'source'`. It also sets the `slowdown`, `falls` and `grenades` shares of the [mix](#between-source-and-csgo) to 1 unless you set them.
- Return `mix` to choose [how much of each game](#between-source-and-csgo) the guns, hits and grenades take after.
- Return `weapons` to change [what the guns do](#weapon-stats-bullets-and-time).
- `api.give(id, code)` equips a catalog primary or pistol on a living player. It returns false for invalid gear. `api.give(id, code, {only: true})` takes the other gun away, and `api.give(id, 'knife')` takes both.
- `api.speed(id, scale)` sets how fast a player runs, from 0.1 to 3 times. Browsers predict it too.
- `api.health(id, hp, armor)` sets the health of a living player, from 1 to 100, and optionally armor. To kill, use `damageScale`, so that somebody gets the credit.
- `api.clock(ticks)` sets what is left of the round.
- `api.timeScale(scale)` sets [how fast time passes](#weapon-stats-bullets-and-time), from 0.1 to 2.
- `api.after(ticks, callback)` returns a cancellation function. Delays are positive integer ticks. Up to 256 timers may be pending in a match. Timers stop at round end.
- `api.respawn(id)` recreates a dead player on their current team. Resolve the player by ID again after respawn. Schedule respawns from death with `api.after(180, () => api.respawn(event.to))` so the original shot finishes first.
- `api.place(id, {at, velocity, turn})` moves a living player to the feet position `at`, sets their velocity, and turns their view `turn` radians to the left. Leave out what should stay. The view turns on the player's screen too, and lag compensation does not follow them back through the jump. Pick a clear spot: the hull is 32 wide and 72 tall. A portal, a jump pad and a checkpoint:

  ```js
  tick() {
    for (const a of api.match.players) {
      if (blue.crossed(a.id)) {
        const [x, y, z] = a.p.slice(3, 6), c = Math.cos(angle), s = Math.sin(angle)
        api.place(a.id, {at: orangeExit, velocity: [x*c - y*s, x*s + y*c, z], turn: angle})
      }
      if (pad(a.id)) api.place(a.id, {velocity: [a.p[3], a.p[4], 600]})
      if (pit(a.id)) api.place(a.id, {at: checkpoint[a.id], velocity: [0, 0, 0]})
    }
  }
  ```

- `freeForAll: true` lets everybody hurt everybody. Bots fight their teammates as well and look for a fight all over the map. Team markers, the team score and radar contacts are hidden, and the scoreboard is one list. Pair it with `customObjective` and count kills in `death`.
- `customObjective: true` disables the bomb carrier, site interaction and automatic elimination wins. Use `api.finish(team, reason)` to score a round. The standard clock awards CT the round on timeout unless overridden. Call `api.clock` in `round` for another length. Bot navigation still follows the stock map.

New public mode types need an upstream implementation, validation limits, tests and an explicit schema version. Surfing works on any collision steeper than about 45 degrees. Loading a new map, and entirely new bot behaviors, still require engine work.

## Between Source and CS:GO

Classic plays three quarters like Counter-Strike: Source (0) and one quarter like CS:GO (1). Both ends are [measured](../test/reference/README.md), and everything between is a weighted average. The AWP is the exception, with a share of its own.

| Setting | What it covers |
| --- | --- |
| damage | Damage (guns and knife), its loss with distance, armor piercing and rate of fire |
| recoil | Spray patterns, and the aim kick when hit |
| accuracy | Spread standing, moving and firing, and how fast it settles |
| walls | What is left of a bullet behind a wall |
| slowdown | How much a hit slows you |
| falls | Fall damage |
| timing | How long drawing, reloading and silencers take |
| grenades | Throws, bounces, HE damage and flash times |
| awp | The AWP's draw time, running and scoped speed, and loss of aim when moving. Classic sets this to 0.75, so it handles slower than in Source |

Two more are sizes, from 0 to 2, where 1 is what both original games do:

| Setting | What it covers | Classic |
| --- | --- | --- |
| kick | How far recoil and hits move the aim | .85 |
| pin | How long pulling the pin of a grenade takes | .8 |

A mode returns one number for all shares, with both sizes at 1, or only the settings to change: `mix: 0`, `mix: {damage: .75, recoil: 1}`. To set it for a whole server without a mode, start it with `GAME_MIX`:

```sh
GAME_MIX=0 npm run classic
GAME_MIX='{"damage":0.75,"recoil":1}' npm run classic
```

A mode's `mix` wins over `GAME_MIX`. Players' browsers receive it from the server. For solo games and friends' rooms, edit `usual` in [mix.js](../runtime/public/mix.js) and build. Movement is separate: it is `game`, one or the other. Only the speed with an AWP lies between.

`npm run balance` lets every gun duel the others of its class at four distances, with three levels of skill, with and without armor. It prints how far win rates lie apart, so lower is more even:

| Mix | Spread of win rates |
| --- | --- |
| 0, Source | .119 |
| .25, the default | .102 |
| .5 | .102 |
| 1, CS:GO | .087 |
| `{damage: .75, recoil: 1}` | .082 |
| `{damage: .5, recoil: 1}` | .094 |

The damage setting decides most of this and recoil little, so recoil needs no correction of its own. The AK-47 beats the M4 about two times in three in every mix. These are simulated players who stand still and ignore prices, so play your mix before you trust it.

## Weapon stats, bullets and time

Return `weapons` to change guns for everybody in the match. `all` goes for every gun, and a gun's own stats come on top. What you leave out stays as it is:

```js
weapons: {
  all: {bulletSpeed: 3000},
  ak47: {name: 'Blaster', damage: 45, rate: 450, magazine: 40, recoil: .3}
}
```

| Stat | Range | Meaning |
| --- | --- | --- |
| name | 24 characters | What the screen calls it |
| auto | true, false | Whether it keeps firing while the trigger is held |
| damage | 0–1000 | Per bullet, before distance, armor and where it hits |
| falloff | 0–1 | Damage left after each 500 units. 1 loses none |
| armorPiercing | 0–1 | Share of the damage that gets through armor |
| headshot | 0–100 | Multiple of the damage for the head |
| range | 100–16000 | How far bullets go, in units |
| penetration | 0–10 | Multiple of the usual power to go through walls. 0 stops at the first |
| rate | 10–1800 | Shots per minute |
| magazine, reserve | 1–500, 0–1000 | Bullets in the gun, and spare |
| pellets | 1–24 | Bullets per shot |
| price | 0–16000 | In the buy menu |
| spread, recoil | 0–10, 0–5 | Multiples of the usual. 0 turns it off |
| reloadSpeed, drawSpeed | .1–10 | 2 is twice as fast |
| runSpeed | 50–1000 | Units per second with this gun in hand |
| bulletSpeed | 0, or 100–20000 | Units per second. 0 hits at once, as usual |

A wrong name or value ends the match at the start with a message that says which one. The stats are fixed for the match. To change them for one player, give them another gun, or use `damageScale`.

With a `bulletSpeed`, bullets take their time, everybody sees them fly, and one can step aside. They do the same damage and go through the same walls as usual. `api.bullets.list()` tells which are under way: `{id, from, weapon, at, dir, speed}`. `api.bullets.remove(id)` stops one. They fly straight, without gravity. At most 256 are under way at once, and the oldest go first. They hit players where they are, not where the shooter saw them, so with much lag aim further ahead. Bots aim ahead too.

`api.timeScale(.3)` slows everything alike for everybody: players, bullets, grenades, props, animations and the round clock, and sounds get deeper. Aiming stays at full speed. 1 is normal again, and every round starts there. Only the time between ticks changes, so nothing plays out differently. Timers and `api.clock` count ticks, so they slow down as well. At a tenth of the speed there are six ticks per second, so a key press can take up to a sixth of a second to count.

Time that moves only when somebody does:

```js
tick() {
  const fastest = Math.max(...api.match.players.filter(a => a.human && a.hp).map(a => Math.hypot(a.p[3], a.p[4])))
  const scale = Math.max(.1, Math.min(1, fastest / 250))
  if (Math.abs(scale - api.match.timeScale) > .05) api.timeScale(scale)
}
```

## Props

`api.look(id, reach)` tells what a living player points at: `{from, dir, at, distance, normal, prop, player}`. `prop` or `player` is the ID of what was hit, if any. It returns null for the dead.

`api.props` handles the map's barrels, tyres and smaller loose things. Players push them and everything collides with them as usual.

| Call | Effect |
| --- | --- |
| `list()` | All of them, with ID and position |
| `move(id, {at, velocity, spin})` | Put it somewhere or throw it. Leave out what should stay |
| `hold(id, at, speed)` | Pull it to a point and keep it there, at most `speed` units per second (1200). It still bumps into walls. Call it each tick to carry, and with null to let go |
| `freeze(id, on)` | Fix it in place, or free it with false |
| `hide(id)`, `show(id, {at, velocity, spin})` | Take one off the map and bring it back, anywhere. For things that break or appear. A new round brings all of them back |
| `tie(id, to, {length, rigid, on})` | Rope to a point `[x,y,z]` or to `{prop: id}`. `rigid` makes it a rod. Returns a function that cuts it |

[The gravity gun example](../sdk/gravity-gun.mjs) carries a barrel with the use key and throws it with the trigger.

`api.explode(at, {by, power})` goes off like an HE grenade that player `by` threw. It hurts, pushes and calls `hit`, so one can set off the next.

[The breakables example](../sdk/breakables.mjs) uses all of this: barrels blow up in chains, junk breaks and `!barrel` in chat brings one back. Run any mode on your own server without touching the engine:

```sh
GAME_MODE=sdk/breakables.mjs npm run classic
```

With `LAN_IP` set, friends on your network can join.

Not there yet: more props than the map has, welds, hinges, motors, vehicles, doors, ladders and water.

## Collision for a new map

[collision.mjs](../runtime/collision.mjs) builds collision data from plain shapes. Players, bullets, grenades, dropped weapons, bodies and props all collide with the result.

```js
import {box, ramp, made, buildCollision} from '../runtime/collision.mjs'
const data = buildCollision({
  solids: [box([-900, -900, -32], [900, 900, 0]), ramp([100, -200, 0], [300, 200, 115], 'x')],
  props: map.props // barrels, tyres and axles move; list other solid props as solids
})
```

Play it with `{...map, movers: undefined, collision}`: `movers` lists where the solids of Dust2's own loose props are, and without it the barrels, tyres and axles you passed are found by themselves.

Give a solid a material with `made('wood', box(...))` and bullets pass through it as they would in the game: thin wood barely slows a rifle, thick concrete stops it. Solids without one count as concrete. The names are in [materials.mjs](../runtime/materials.mjs).

A solid is any closed convex list of planes. [The tests](../test/collision.test.mjs) build a small yard and play in it. Textures, lighting, bot navigation and bomb sites still come from the map the game started with. To change a map for good or to bring your own, use the [map tools](../tools/maps/README.md).

## Make it play your way

These are the places to change first in a fork. Each is a short table, and `npm test` says when an entry does not fit the map.

| What | Where | How |
| --- | --- | --- |
| Players on each side | [maps.js](../runtime/public/maps.js) | `size` of the map. Whoever opens a match can still pick 1v1 to 5v5 |
| Which places bots hold | [tactics.mjs](../runtime/tactics.mjs) | `areas`: `name: [x, y, z, radius]`. The spots inside, and where to look from them, are found by [posts.mjs](../runtime/posts.mjs) from the walking mesh |
| Who starts where | the same | `splits`: one line per setup, five area names each. The first two bots mostly stay. A round never repeats the setup before it |
| Where they move on to | the same | `next`: the neighbours of each area |
| How much they help each other | the same | `help` from 0 to 1, and `anchors` for how much of that goes for the first two |
| Ways in, on a map without a bomb | the same | `attack`: routes of a few stops. `cutoff`: where defenders wait for hostages |
| How bots get past each other | [crowd.mjs](../runtime/crowd.mjs) | `steer` goes round teammates or makes way, `skirt` goes round or over things |
| What stands on a map | [tools/maps](../tools/maps/README.md) | Recipes in Python for props, colliders, shadows and levels of detail, and a check that finds holes |
| Red dot sights | [scope.js](../runtime/public/scope.js) | One line in `sights`: where the glass is on the first-person model and on the one others see |

A map that is not in `plans` works too: its bots spread out around both spawns until you give it areas.

After changing a plan, let the bots play a few hundred rounds and count who wins. Both maps were tuned this way to between 45 and 55 percent for either side. Choices come from `spreadSeed`, which stays on the host, so nobody can work out from the page where the bots will be.

## Building a new mode

Start from [team deathmatch](../sdk/team-deathmatch.mjs). The host tracks points, issues equipment, protects new spawns for one second, respawns players after three seconds and ends the round at 20 eliminations or three minutes. CT wins ties. Its `hud` shows the score. This example uses the Classic slot and stock bots. It does not register another public game.

| Mode | Reusable pieces | Additional work before publishing |
| --- | --- | --- |
| Deathmatch | Example, respawns, team scoring, freeForAll, place | Spawn safety, scoreboard and spawn-aware bots |
| Gun game | death, give with `only`, freeForAll, place, hud with `player` | Weapon ladder, spawn spots and what late joiners get |
| Zombie | damageScale, movement speed, respawn | Infection roles, targeting and role-aware prediction |
| Hide and seek | command, zone, timeout | Hiding phase, seek AI and per-viewer visibility filtering |
| Slow motion | timeScale, weapons, bullets | Dodging animations and trails behind bullets |
| Shooter with its own guns | weapons, game, mix, movement | Its own models, sounds and art |
| Surf, bunny hop | movement, zone, crossed, place, timer, damageScale | A map with ramps |
| Portals | place, crossed, look, command, hud | Drawing the view through a portal. Move props through with `props.move` |
| Prop hunt, gravity gun | look, props, damageScale, command | Drawing players as props. Only the map's own movable props exist. `hide` and `show` them as needed |
| Hostage rescue | zone, customObjective, state | Reviewed map, collision, escort entities and navigation |

### Rules for hosts

- Return `lockedLoadout: true` to prevent buying and exchanging guns, including automatic pickup and gun drops on death. Existing weapons and knives remain available. Use spawn and command to enforce the intended selection.
- Return a multiplier from `damageScale({from,to,weapon,region,amount,through})`. A finite value from 0 to 10 scales damage before armor. The default is 1. Zero prevents damage. The host calls this per hit, including individual pellets, HE and falls. Fall events use the same seat for from and to.
- With customObjective enabled, call `api.finish(team, reason)` from `timeout()` to override the clock result. Otherwise the normal clock result applies.
- `const inside = api.zone([0,0,0],[160,160,96])` creates a reusable test for an axis-aligned volume in map coordinates. Call `inside(player.id)` in tick to check a living player's feet. Track prior membership for entry events. A fast player can cross a thin volume between ticks; `inside.crossed(player.id)` checks the whole path of the last tick, for finish lines and portals.

### When a mode fails

An error in a hook ends the match and tells the players so. The host stays up, and the next player to join starts a fresh match. The console names the hook, for example `Mode hook tick() failed: ...`. An error in `say` or `join` disconnects only the player who caused it. The engine also stops a match in which the mode left a player at an impossible position. An endless loop runs into the limit on work and ends the match like any other error.

### Reports and the off switch

The hash of its file identifies a mod, down to the last character. `npm run mod:check` prints it. The lobby line of a mod has a **Report** link that opens an issue here with the name, version and hash filled in. Maintainers can add a hash to [blocked-mods.mjs](../runtime/blocked-mods.mjs) with a reason. The sandbox then refuses that file on every site and host that updates to the new version. Forks that do not update, or that change the engine, are not reached.

### Publication and asset review

The official site takes one thing from forks: [mods](#publish-your-game), which run in players' browsers and only in the sandbox. The official host of public rooms runs the stock game only. A fork can change its own workflow, so a passing badge cannot authorize scripts, maps, links or media on the shared service. Never grant a submission access to host credentials or import its JavaScript. Mods from others run only through [the sandbox](../runtime/sandbox.mjs), and not yet on the shared host. In stock Classic matches a side does not receive enemies it cannot see or hear, or their money. Custom modes send everything, so there every snapshot is public to room participants. Do not use client-side hiding to protect hidden roles.

Run `npm run check:assets` before building. CI and the Pages builder check the bundled assets against [the inventory](../pages/assets.lock.json). Binary and data files are pinned by size and SHA-256. Entries marked source allow edits to existing client code and need normal code review. Directories and symlinks in the pack fail the check.

Review any change to the inventory and checker alongside the source and provenance of the changed files. A digest establishes byte identity only. For future uploaded content, quarantine outside the web root, bound file size and decoded dimensions, inspect content in an isolated job without credentials, decode and re-encode supported media, then publish only reviewed outputs under immutable IDs. [Magika Safety](https://huggingface.co/pearsonkyle/magika-safety) could add a second file-type check for supported formats. Its video and subtitle rules do not cover the full game pack. Keep malware scanning and human review separate.

`npm run inspect:assets` looks inside the pack. It parses every picture, sound and font to its last byte, and checks each raw buffer against the shape its manifest gives it: whole triangles, real bones, corners that exist and no unexplained bytes. It also searches each file for programs, scripts and archives, and checks code for signs of malware such as hidden eval, cookie theft, wallet requests and coin mining.

The [Inspect submitted assets](../.github/workflows/assets.yml) workflow runs the same checks on pull requests and reports them as the Submitted assets status. It uses the inspector from main and only reads the submission, so a pull request cannot change its own check. The summary lists new, replaced and removed assets with their digests for approval, and the code a person still has to read. The inspector cannot judge code, and it is not a virus scanner. A fork controls its own site, so this protects the shared project and not a fork's own downloads.

### Multiplayer transport

The public pilot uses encrypted WebSockets to a Node host. Local WebRTC connects each player directly to the host with reliable control and separate unreliable motion. Run `npm run test:rtc` after installing runtime dependencies to test ten seats, disconnects and fallback. The host owns time, scores, gear and hit decisions.

In [friends-only rooms](https://github.com/OpenFPS/server-browser/blob/main/docs/live-matches.md#friends-only-browser-hosting), one browser runs the trusted build in a worker. Each guest negotiates direct motion transport with WebSocket fallback. Keep these results separate from verified rankings. Extend the host worker and its command validation when adding mode-specific interactions. Test both transports and isolate all state by room.

## Test a change

Run `npm test`, then `npm run build && npm run test:pages`. Use [the local pilot](https://github.com/OpenFPS/server-browser/blob/main/docs/live-matches.md) for side-by-side solo and multiplayer testing. Exercise spawn, death, round reset, team switching across matches, disconnects and a second tab. Compare live controls with prediction in solo. Include a failing regression test with shared engine fixes.

## Launch paths

The game is at `dust2/`. Avoid hard-coded absolute paths because Pages projects live under a repository prefix. Keep query parameters for session state.

For a project named `gun-game`, the public URL is `https://OWNER.github.io/gun-game/`. Use a short lowercase name and keep it stable so saved progress remains accessible.
