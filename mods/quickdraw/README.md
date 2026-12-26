# Build a firing-range mod

Quickdraw shows how to change a match while keeping the Dust2 map, first-person weapons, player models, sound, movement prediction and networking. The server scores shots. The client draws the target and scoreboard.

![Shooting a shared target with the AK on Long A](../../docs/screenshots/quickdraw.jpg)

## Run the reference mode

[Play solo](https://counter-strike.community/quickdraw/) or follow the [Pages guide](../../README.md#publish-on-github-pages) to publish a custom version. To launch a local multiplayer room, run the following from the repository root.

```sh
npm ci --prefix runtime
npm run test:quickdraw
npm run quickdraw
```

Open [Quickdraw](http://127.0.0.1:8907/) and select **Start range**. A friend can use the Wi-Fi address printed by the launcher when LAN_IP is configured. Classic can keep running on 8896. The two rooms have separate simulations and invite settings.

## Read your round stats

The results screen stays open for eight seconds. Hit rate counts targets won divided by shots fired. A shotgun shell counts once, using the pellet nearest the center. A bullseye lands within the inner 24% of the radius. Center precision averages the distance score across won targets, from 100% at the center to 0% at the rim.

Average hit interval measures the time between your successive wins. Average response measures time from a target becoming hittable to your winning shot. Timing uses the server clock. A dash means there were too few samples.

## Make a variant

```sh
npm run mod:create -- precision-club 8910
```

This creates a folder in mods/ and a listing in listings/. Choose an unused name and port. For a precision challenge, replace mods/precision-club/config.json with the following settings.

```json
{
  "title": "Precision Club",
  "goal": 6,
  "seconds": 45,
  "radius": 15,
  "distances": [250, 435, 640, 800],
  "guns": ["scout", "aug"]
}
```

Set `distances` to 1–16 integer depths from 250 to 800 map units. A single entry gives a fixed-distance exercise. The HUD displays lane depth along the Y axis. Far targets shift right to clear the wall.

All players have the Desert Eagle as their secondary. The primary rotates through the guns array each round. Choose a primary from the runtime catalog. For a different secondary, change the loadout and spare magazine together in the copied equip method.

```sh
npm run mod -- precision-club
```

Open [the new room](http://127.0.0.1:8910/). Restart the mod and refresh the game after changing its code. Adjust the listing description and title to match the mode.

## Extension points

| File | What to change |
| --- | --- |
| [config.json](config.json) | Set the title, targets to win (1–100), time limit in seconds (10–600), plate radius in world units (4–40) and primary rotation. |
| [rules.mjs](rules.mjs) | Set up firing lanes in reset, assign gear in equip and handle arrivals and departures in join and leave. |
| [rules.mjs](rules.mjs) | Place targets in next. The plate faces down Long A in the XZ plane. Keep a clear line from every lane to each position. |
| [rules.mjs](rules.mjs) | Test the weapon ray in shot and award points in finishTick. The closest pellet per shooter represents a shotgun blast. |
| [view.js](view.js) | Customize the lobby, 3D objects, hit pulse and leaderboard. The engine calls draw with the latest snapshot, local seat and Tab state. |
| [engine.patch](engine.patch) | Connect the runtime to these hooks. Only engine changes require updating the adapter. |

The info object goes into every snapshot as range. Keep it small, serializable and free of secrets. When adjusting target shape or orientation, update both shot and the rendered plate. A visible target and a scoring surface should agree at the edges.

This adapter supports fixed firing lanes on the existing map. Free movement, replacement maps, AI opponents and new collision meshes need additional engine work. The Node host runs local mod code with the host's permissions. Review any fork before running it. The directory reads listing metadata and does not install third-party code.
