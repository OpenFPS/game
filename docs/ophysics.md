# OPhysics

OPhysics is the project's open, from-scratch rigid-body engine for Classic
props, grenades, dropped weapons and ragdolls. It replaces the retired
VPhysics/Havok/IVP WebAssembly solver while keeping the same
`createPhysics(map)` contract, so `match.mjs` and the server do not change.

- Engine: [runtime/ophysics.mjs](../runtime/ophysics.mjs)
- Tuning: [runtime/physics-tuning.mjs](../runtime/physics-tuning.mjs)
- Hull builder: [runtime/oph-build.mjs](../runtime/oph-build.mjs)
- Entry point used by the game: [runtime/vphysics.mjs](../runtime/vphysics.mjs)

## Architecture

| Layer | What it does |
| --- | --- |
| `createPhysics(map, {tuning})` | Creates the world: bodies, active list, world trace handle and tuning. |
| `prepareProps(match)` | Builds one body per `map.loose` prop and per movable map prop: those a map lists in `movers`, or else barrels, tyres and axles. Props start at their authored pose. |
| `tick(match)` | Fixed 1/60 s step: integrates awake props (gravity, linear/angular damping, velocity clamp), resolves ground contact through the shared world trace, drops entities to sleep, and writes the 11-field debris record back to `match.debris`. Also steps grenade bodies, dropped weapons and ragdoll skeletons. |
| `strike(id, point, dir, strength)` | Impulse at a point on a prop: velocity change + off-centre torque; wakes the body. Used by bullets, knife, player nudge and blast. |
| `blast(origin)` | Radial falloff (`5500*(1-r/330)`) around an HE detonation for every loose/heavy prop. |
| `drop(item, actor)` | Creates the tumbling weapon body from `gunBounds(map, code, quiet)`. [toss.mjs](../runtime/toss.mjs) works out how it leaves the hands. |
| `projectile(grenade, world, frame)` | Moves the grenade by the flight rules in [grenade.mjs](../runtime/grenade.mjs), which are the same with or without a physics world, and lets it knock props. |
| `fall(actor, points, dir, world, hit)` / `sampleFalls` | Spawns one ball per hit-pose joint, weighted by [body-parts.mjs](../runtime/body-parts.mjs), and links them. Pairs of joints stay between a nearest and a farthest distance, which stands in for a limit on every hinge. `hit` is the killing blow: `{dir, force, region, bone}`. Writes `actor.rag`. |
| `reset()` / `revive(id)` | Clears all bodies, drops, grenades and ragdolls for a new round. |

Everything that moves collides with everything else that moves. Barrels and
tyres are cylinders, junk and weapons are boxes, grenades and the joints of a
body are balls. `overlap` finds how two solids touch, `mingle` trades momentum
between them, and `ball` does the same for grenades and bodies. So guns stack,
a falling body shoves a barrel, and a rolling barrel carries a gun along. A
resting thing acts as a wall until something hits it faster than `wakeSpeed`.
Props and weapons move in `substeps` smaller steps per game tick.

### World trace

Movable props are brushes in the world tree. While props are simulated their brushes
are hidden, so each corner of a prop is tested against the floor straight below it.
The brushes are shown again for grenades, bullets and players. A prop,
weapon or joint is never allowed to end a tick on the far side of a surface.
Grenades use the shared `grenadeSweep`, so they hit terrain, brushes and players.

Props meet floors with their corners and walls with their whole outline: rays go from the middle out
to the rim or the corners (`wallContacts`), so a barrel cannot turn, roll or settle into a wall, a corner
or a low ledge. `test/prop-walls.test.mjs` throws them at everything.

### OPH hull format

`runtime/private/oph/*.oph` (built by `node runtime/oph-build.mjs`) is an open
convex hull built from the map's own prop meshes:

```
offset 0  "OPH1"   (4 bytes)
offset 4  u32      vertexCount (little-endian)
offset 8  vertexCount * (f32 x, f32 y, f32 z)  local-space vertices, centred on the body origin
```

`runtime/private/oph/index.json` maps prop model names to hull files. The Pages
builder packs the hulls into `engine/physics.bin`; there is no third-party
binary in the repo or the bundle.

## Behaviour contract

The engine's public API, used by `match.mjs`:

```
tick(match)                 step the world one 1/60 s frame
strike(id, point, dir, strength)
blast(origin, motion)       motion is the shared motion-sim handle (optional)
drop(item, actor)
projectile(grenade, motion, frame)
fall(actor, points, dir, motion, hit)
revive(id)
reset()
heavy                       [[id, x, y, z, r], ...] movable map props
statics, triangles          static body and terrain triangle counts for diagnostics
tuning                      the active tuning object
```

`match.debris[id]` is an 11-field array:

```
[x, y, z, vx, vy, vz, yaw, radius, eulerX, eulerY, eulerZ]
```

`eulerX/Y/Z` follow the renderer's `Euler(...,'ZYX')` convention. `statics` and
`triangles` (92 / 6944 on Dust 2) are diagnostics only.

## Reference oracle and feel metrics

One bounce amplifies tiny differences, so single paths cannot be compared between
engines. `test/physics-scenes.mjs` runs hundreds of hits, throws and falls and sums
them up as distributions (distance, height, tilt, time to rest), and counts faults
such as props hanging in the air. `test/physics-distributions.json` holds the same
scenes recorded from the original game's solver with the original settings (see
[the reference notes](../test/reference/README.md)); `test/physics-distributions.test.mjs`
compares the two. `node test/physics-scenes.mjs . bodies '{"ragdollGrip":.5}'` prints
one group with a changed value, which is the quickest way to tune.

`test/ophysics.test.mjs` and `test/feel.test.mjs` follow single paths and only catch
gross breakage. Movement is held to its recorded reference by
`test/movement.test.mjs`. The full suite is `npm test`.

## Tuning

All constants live in `runtime/physics-tuning.mjs`, grouped by world, props, hits
and explosions, dropped weapons, bodies and grenades, with a comment for each.

Override any subset per world: `createPhysics(map,{tuning:{gravity:-400}})`.
Or per map: add `"physics": {"gravity": -400}` to `map.json`. Unknown keys are
ignored so old maps stay loadable. `world.tuning` exposes the active values.

## Sandbox (Garry's Mod-style) mapping

The same engine is the physics core a sandbox mode needs. Nothing in the solver
depends on Classic: it takes a `map` (props, collision tree) and a tuning object.

| Sandbox feature | OPhysics building block |
| --- | --- |
| Spawn a prop at the crosshair | One `bodies` entry from `prepareProps` (they already exist for loose junk). Expose `spawn(name, pos, angles)` by using the same `newBody`/`hull` path; `map.props` needs a name entry. |
| Physgun / grab, carry, freeze | Done: `handle(match, 'hold' \| 'move' \| 'freeze', id, options)`, which modes reach as [api.props](sdk.md#props). |
| Rope and rod | Done: `handle(match, 'tie', id, options)`, between a prop and a point or another prop. |
| Weld, hinge, motor | Not done. Ragdolls already use `links` + `spherical()`, and ties are a second kind of joint to start from. |
| Blast (explosive) | `blast(origin)` already does radial falloff for every prop. |
| Bullets and impacts | `strike(id, point, dir, strength)` is what `match.shoot` calls already. |
| Prop physics feel per mod | `tuning` object: map/mod may set `gravity`, `restitution`, `friction`, `maxHorizSpeed`, etc. |
| Multiplayer determinism | Fixed 1/60 s step, no randomness, all state in plain arrays: snapshots already serialize `debris`. |

Frequency of steps, sleeping and the O(n) active list keep a sandbox with many
spawned props cheap; the velocity clamp and out-of-bounds recovery prevent
glitched props from leaving the world.

## Known differences from the original

The solver is a deliberate reimplementation: bounces are chaotic, so single
paths differ while the distributions stay close. Known gaps: bodies slide about
a quarter less far and rest with the head some 2 units higher, weapons settle a
little flatter, and barrels hit near the rim tip lower. A barrel that is only just knocked over rolls
about half as far as it should, and a body shoves one about 40% further. The
original has no barrels light enough to move, so ours are an invention: 18 kg
and empty. As in the original, bodies do not pile up on each other; set
`ragdollCrowd` for a mode that wants heaps. Two very thin boxes meeting at high speed can pass each other. All of
that is tunable through `physics-tuning.mjs`; the distribution test is the
place to track feel changes.
