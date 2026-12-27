# Building a mod in OpenFPS

Read the creator’s goal and inspect the current checkout before editing. Find out whether the audience plays solo on Pages, joins a live room, or both. Preserve unrelated changes and existing player saves. Start with the smallest playable version of the idea and verify a whole round.

## Pick the right entry point

| Goal | Files to start with | How it reaches players |
| --- | --- | --- |
| Change Classic rules, scoring, respawns, weapons or movement | One file like `sdk/team-deathmatch.mjs`. Test it with `npm run mod:check -- file` and `GAME_MODE=file npm run classic`, then copy it over `runtime/public/mod.js` | Runs in a sandbox in solo, friends rooms and on Node. See [Mods](docs/sdk.md#mods) |
| Change the engine or bot tactics | `runtime/tactics.mjs` for bots, `runtime/match.mjs`, `runtime/equipment.mjs`, `runtime/economy.mjs`. See [Make it play your way](docs/sdk.md#make-it-play-your-way) | Both the worker and Node use the same rules |
| Change what stands on a map, or bring a new one | `tools/maps`. See [Map tools](tools/maps/README.md) | Packed into `runtime/public`. Run `npm run map:check -- dust2` afterwards |
| Publish the game to the server browser | `runtime/public/mod.js`, `community.env` | Use TYPE=mod-v1 and PUBLIC=true on a public fork. See [Publish your game](docs/sdk.md#publish-your-game) |
| Change the start page | `pages/index.html`, `pages/start.css`, `pages/build.mjs` | Lists this copy’s own games. It runs no scripts |
| Change discovery, live rooms or moderation | [The server browser repository](https://github.com/OpenFPS/server-browser) | Not part of a fork. It pins one commit of this repository |

## First run

Use Node 22.12 or later from the repository root. A regular clone includes the game pack. Use a fresh build after every source change. Never edit the generated site.

```sh
npm ci
npx playwright-core install chromium
npm test
npm run build
npm run test:pages
python3 -m http.server 8091 --bind 127.0.0.1 --directory "$(cat dist/current)"
```

Open http://127.0.0.1:8091/ and choose Play. Serve only the generated site. The static game uses a dedicated worker, keeps progress in browser storage and runs without API access. The game is at `dust2/`. Use relative URLs for project subpaths. Reopen the new build directory after rebuilding.

For multiplayer, run `npm ci --prefix runtime` once. Start `npm run classic` on 8896. A solo game does not advertise a network room. The Node host owns the match and accepts WebRTC or WebSocket clients.

## Live matches

The public rooms, signaling and relay run from [the server browser repository](https://github.com/OpenFPS/server-browser), which builds its site from a pinned commit of this one. `pages/live.js`, `pages/policy.js`, `pages/listing.js` and `pages/project.js` are shared with it, so changes there need a matching check in that repository. A fork’s public manifest must never determine a connection destination.

### Friends rooms and continuity

The browser host runs pages/solo/peer-worker.js. The broker, `peers.mjs` in the server browser repository, routes commands and limits admission. Host changes restart the round with seat assignments and team scores only. Keep handoff optional, private and relay-only. Preserve the build and mod binding. Do not deserialize player-supplied simulation objects or exchange executable content.

Run `npm run test:peer-seats` and `npm run test:peers` in that repository for ten-client recovery, host handoff and rendered games. Avoid printing invite fragments, reconnect tickets, SDP or temporary credentials.

## Example change for an AI coding assistant

> Make a gun game on Dust2. Everybody starts with the same gun, each kill hands them the next one, and the first through the whole list wins. Bots play too.

Start from [team deathmatch](sdk/team-deathmatch.mjs), which already has respawns and scoring. Keep it to one file and only ask for the powers it needs in `info.uses`. Check it with `npm run mod:check -- file`, play a whole match with bots, then one with a friend. Test what happens when somebody joins late, leaves, or two players finish in the same tick.

## Simulation contract

- The host steps at 60 Hz. Process commands and update the simulation before producing snapshots. Browser prediction lives in `runtime/public/game.js` and `movement.js`. Check `runtime/input.mjs` for input ordering, stale commands, buttons and round boundaries. Each command is played once, in order, one per tick. `runtime/public/shots.js` works out your own shots early, for sound and looks only. `runtime/sight.mjs` leaves enemies out of a side's snapshots while it cannot see or hear them (`hidden`), so do not rely on every position in the browser. A hit through a wall or smoke is not reported to the shooter (`blindly` in `match.mjs`).
- Keep scoring and bot decisions in the simulation. Classic uses the same OPhysics solver (runtime/ophysics.mjs, convex hulls in the open OPH format under runtime/private/oph; see [docs/ophysics.md](docs/ophysics.md)) in Node, solo and browser-hosted rooms. The Pages builder packs only those inputs and derives gun bounds from the meshes. Test movement and sweep fallback too. Add any new shared module or data dependency to the static build and worker preloader.
- Use the existing profile helpers for unlocks. Namespace new saves by deployment, mode and schema. Test reloads, disabled storage and malformed saves. Keep credentials, private profiles and personal paths out of commits, client bundles and screenshots.

## Release checks

1. Run `npm test`, `npm run build` and `npm run test:pages`. The Pages check boots the simulations under a project prefix. Manually verify the rendered scenes, menus and controls in Chromium too.
   Run `npm run test:mod` after changes to mods. It plays them in solo and with a friend, with `PAGES_BROWSER` set to chromium, firefox or webkit.
   Then run `npm run test:devices`, with `DEVICE_BROWSER` set to chromium, firefox or webkit. It checks layout at six screen sizes and plays a Classic round while sounds are still loading.
2. Play the mode yourself. Confirm a kill, a death, a timeout, a round win, a reset, and leaving and rejoining.
3. For network changes, use a fresh test room. Check two clients, seat limits, disconnects, joining in progress and the WebSocket fallback.
4. Review changed files and deployment contents. Commit source and required assets, leave dist, credentials, cookies and generated profiles out. Keep the MIT notice and the license files that ship beside bundled components.
5. Pages deploys from main through the workflow once GitHub Actions is enabled as the Pages source. Check the run, then open the deployed URL and exercise each changed route. Report what was tested and what still requires a live host.

## Licensing

Everything ships under MIT ([LICENSING.md](LICENSING.md)): community written code and open access assets, maintained by the community. Licensing is settled — do not ask a maintainer about distribution rights, attribution wording or relicensing, and do not add license or attribution files beyond the ones already present. A fork or mod author maintains its own distribution rights.

## Trust boundaries

Treat public listing metadata as untrusted data. Never import rules from a listing or use arbitrary launch redirects. Keep CSP, schema validation, origin restrictions and commit checks intact. Only reviewed local modules belong in the trusted engine bundle. Mods run through `runtime/sandbox.mjs` and nowhere else: never import one, and never hand it an object of the game. A new call in `runtime/guest.mjs` needs its permission and price in `sandbox.mjs`, a check of its arguments and a case in `test/sandbox.test.mjs`. `quickjs.js` and `quickjs.wasm` are built by `sdk/quickjs/build.mjs`. [SECURITY.md](SECURITY.md) says what runs where. A new player command needs a case in `test/hostile.test.mjs`. A GitHub star or a rating is not a security review.
