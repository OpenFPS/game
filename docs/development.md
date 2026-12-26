# Development and hosting

[Player guide](../README.md) · [SDK](sdk.md) · [Two-worktree setup](../CONTRIBUTING.md) · [Live pilot](https://github.com/counter-strike-community/server-browser/blob/main/docs/live-matches.md)

## Preview a static build

To preview locally with Node 22.12+ and Python 3, run the following from a clone and open [the static site](http://127.0.0.1:8091/).

```sh
npm ci
npm run build
python3 -m http.server 8091 --bind 127.0.0.1 --directory "$(cat dist/current)"
```

For a separate multiplayer variant, copy the [included mode](../mods/quickdraw/README.md) and start its own room.

```sh
npm ci --prefix runtime
npm run mod:create -- precision-club 8910
npm run mod -- precision-club
```

Open [Precision Club](http://127.0.0.1:8910/). Edit `mods/precision-club/config.json` to change the round length, weapons and target size. Edit `rules.mjs` for scoring and `view.js` for the lobby, target and heads-up display.

## Host your own server

[Create your fork](https://github.com/counter-strike-community/game/fork), clone it and open its folder. Run `npm ci --prefix runtime` once. Choose the match you want to host and start it in a second terminal.

| Mode | Prerequisites | Start |
| --- | --- | --- |
| [Classic Dust2](#classic-runtime) | Included runtime | `npm run classic` |
| [Quickdraw](../mods/quickdraw/README.md) | Included runtime | `npm run quickdraw` |

Set `GAME_MIX` from 0 (Counter-Strike: Source) to 1 (CS:GO) to choose [how the guns, hits and grenades behave](sdk.md#between-source-and-csgo).

For a Wi-Fi match, set LAN_IP to the host’s private IPv4 address in .env. Restart the game and share the printed LAN URL with friends on the same trusted network. The game host runs Node and cannot run on GitHub Pages alone.

## Friends without a server

`pages/solo/direct.js` connects two browsers with two codes that people send each other. To `peers.js` it looks like the socket of the room service, so host, commands and updates are the same as in every friends room. A code holds the parts of a WebRTC session description that differ: names, key fingerprint and addresses.

- Browsers ask a public STUN server, Cloudflare's or Google's, for their own address. Without either it still works on one local network.
- Routers forget a connection after about 30 seconds, and browsers stop trying after 15. The guest keeps knocking until the host has pasted the code. Tested between two simulated home routers with 80 seconds in between, for Chromium and Firefox on either side.
- There is no relay. Two routers that use another port for every destination cannot connect.

`npm run test:direct` plays it in real browsers on a built site, and fails if a page asks any server for anything.

## Classic runtime

The launcher defaults to [runtime/](../runtime/), including the room and mod adapters. Use `CLASSIC_DIR` in the private .env to select an alternate compatible install for Node matches. The Pages build always uses the checkout. The older patch files are kept for external installs.

Run `npm run classic` in a second terminal. Start only one copy. Open the printed address to reach the game lobby. The first player chooses 1v1 through 5v5. Bots fill remaining positions. The listing counts human players and updates to the selected match capacity.

For Wi-Fi testing set `LAN_IP` in .env to this machine’s private IPv4 address and restart the game. Open the LAN URL it prints. Use only on a trusted local network.

## Checks

- `npm run build && npm run test:pages` checks the start page, static launches and both browser simulations.

- `npm run test:update` opens a page from before an update on the updated site and plays from it. Pages lets browsers keep files for ten minutes, so everything that must match is in one folder per release, `r/<id>/`, and `npm run keep` adds the last three published releases to a new build. Media named by its content is shared. See [pages/releases.mjs](../pages/releases.mjs).
- `npm test` checks the rules, assets, saves, room links and SDK metadata.
- `npm run test:quickdraw` runs the full weapon rotation with the included game runtime.
- `npx playwright-core install chromium firefox webkit` installs the browsers used for compatibility checks. After building, run `npm run test:pages`, `PAGES_BROWSER=firefox npm run test:pages` and `PAGES_BROWSER=webkit npm run test:pages`. These exercise worker startup, profiles and both game modes. Setting `PAGES_BROWSER` also runs a rendered Classic match and checks the clock on a WebGL-capable machine. Use `PAGES_BROWSER=chromium` for that check in Chromium.
- `npm run test:touch` uses a Chromium touch viewport and a test-only opponent. It verifies manual idle behavior, auto-shoot, a solo unlock, the next kill in a friends worker and settings with blocked storage. The fixture stays outside the deployed bundle.

## Changing the engine without changing the game

The same commands must give the same match in solo practice, public matches, LAN games and friends rooms. `test/parity.test.mjs`, part of `npm test`, plays one recorded match through the real code of each and compares everything the match knows after every tick. The commands are in [test/parity/script.mjs](../test/parity/script.mjs). WebRTC needs `npm ci --prefix runtime`.

- `npm run parity -- origin/main` plays that match, and ten bots, on another commit and on your working copy, at a `GAME_MIX` of 0, the usual one and 1. A change that is only about speed must be identical. For any other change it shows the first tick that differs, and how.
- `npm run bench` measures corrections on a poor connection, the match host with ten players, and the browser. Run it on a quiet computer after `npm run build`. Add `--save before.json` first and `--against before.json` after your change. Name `connection`, `host` or `browser` to run only that one. `npm run bench -- capacity` adds full matches to one host process until its ticks run late.

## Host controls and 5v5

With LAN_IP configured, open Classic at its loopback address on the host computer. In an empty room select **Public · Make invite only**. This closes waiting LAN connections, removes the room from discovery on the next poll and shows the invite link. Share that link only with intended players. The host can always enter through loopback. The private setting persists in the runtime's .community-private file. Restarting creates a fresh invite. A fixed ROOM_INVITE locks the switch. These controls govern a single Wi-Fi room. Local listing metadata can still appear as offline when the game process is stopped.

The Node simulation owns all ten seats. WebRTC and WebSocket clients connect to it. The browser does not host a peer mesh. A full local test uses the following commands.

- Run `node rtc-test.mjs` in runtime/ for ten network clients and reconnect checks.
- Start Classic with `npm run classic`, then run `npm run test:game` here. This starts a short 5v5 match with one rendered Chromium client and bots. Use an empty room. It also checks the host controls.

## The server browser

The directory, creator hub, favorites and live match service are in [the server browser repository](https://github.com/counter-strike-community/server-browser). It uses this repository as a pinned submodule. You do not need it to build, play or publish a mod.
