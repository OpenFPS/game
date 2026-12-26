# Counter-Strike Community

Play a browser FPS with bots, host a multiplayer room or build custom mods with the community SDK.

[**Play Classic Dust2**](https://counter-strike.community/dust2/) · [**Play Quickdraw**](https://counter-strike.community/quickdraw/) · [**Browse games**](https://counter-strike.community/) · [**Host multiplayer**](https://github.com/counter-strike-community/server-browser/blob/main/docs/live-matches.md) · [**SDK guide**](docs/sdk.md)

[Build a new mode](docs/sdk.md#building-a-new-mode) · [Team deathmatch example](sdk/team-deathmatch.mjs)

**Play with friends** — Select **Play** on a game, choose **Multiplayer → Friends · P2P** in its lobby and copy the invite. A friend can opt in to take over if you leave. [How hosting works](https://github.com/counter-strike-community/server-browser/blob/main/docs/live-matches.md#friends-only-browser-hosting)

## Play with a friend without any server

In a game's lobby choose **Multiplayer → Friends · No server → Host here**. Send the link to one friend, for example in a chat. They open it, press **Continue** and send you the code they get. Paste it and press **Connect**. Take your time, but both keep the page open. Make a new link for each friend.

Your browsers then talk to each other only, so this works on every fork's own page, and also while the server browser or its relay is down. You see each other's IP address. Some networks, mostly mobile and office ones, do not let two browsers connect directly. The game says so, and one of you needs another network. If the host leaves, the match ends.

## Publish on GitHub Pages

1. [**Fork this repo**](https://github.com/counter-strike-community/game/fork) as a public project. Keep the default GitHub Pages address.
2. Enable **Actions** in your fork. In **Settings → Pages → Source**, choose **GitHub Actions**.
3. Edit [the drill settings](mods/quickdraw/config.json) in your fork. Change the title, weapons or distances.
4. In [community.env](community.env), set `PUBLIC=true`, update the listing and commit to **main**. Add `STANDALONE=true` to open your drill directly at the project root.
5. Open the deployment link in **Actions** and select **Play** or **Start solo range**. In the [main browser](https://counter-strike.community/), select **All → Refresh forks**.

To request a [public multiplayer room](https://github.com/counter-strike-community/server-browser/blob/main/docs/live-matches.md#community-rooms), also set `MULTIPLAYER=true`. A fork publishes both solo games and your drill, with a plain start page. The [server browser](https://github.com/counter-strike-community/server-browser) is a separate project that loads validated SDK settings only.

[Example preset and worktrees](CONTRIBUTING.md) · [Local development](docs/development.md) · [AI modding guide](AGENTS.md) · [MIT License](LICENSE) · [Licensing and distribution](LICENSING.md)

![A five-player team leaving spawn in Classic Dust2](docs/screenshots/classic-team4.jpg)

## Classic Dust2

Choose a side, shop between rounds and play bomb defusal from 1v1 to 5v5. These captures come from local playtests with bots. The buy, reload and gold AK previews use test loadouts.

| Team selection | Weapons and equipment |
| --- | --- |
| ![Classic team and character selection](docs/screenshots/classic-lobby.jpg) | ![Classic weapon buy menu](docs/screenshots/classic-store.jpg) |
| **AK-47 fire and reload** | **Live scoreboard** |
| ![AK burst and magazine change](docs/screenshots/classic-reload.gif) | ![Classic five versus five scoreboard](docs/screenshots/classic-board.jpg) |

### Make the loadout yours

Preview animated finishes, match the whole weapon or pick a different finish for each part. Choose player models and gloves for your loadout.

| Yellow gold AK-47 | Glove preview |
| --- | --- |
| ![Gold AK-47 component editor and finish palette](docs/screenshots/classic-ak47.jpg) | ![Gloves with a first-person weapon preview](docs/screenshots/classic-gloves.jpg) |
| **CT model selection** | **In the field** |
| ![CT character selection](docs/screenshots/classic-model.jpg) | ![Crimson gloves and a yellow gold AK-47 in a Classic test match](docs/screenshots/classic-east3.jpg) |

## Find a server

Choose **Play** for solo practice or **Find games** for public rooms. The [server browser](https://counter-strike.community/) shows API availability and connected players. Use the Multiplayer tab to join a public match. To host, open a game with **Play**, then select **Multiplayer** in its lobby. Choose **Public** or **Private** and name the room. For a private game, share the lobby invite and password separately.

Search by name, map or mode. Star a game to save it on this device. With a controller use the D-pad, A to select, B to return and LB or RB to switch tabs.

## Quickdraw

Race to hit ten targets across four distances. Each round changes weapons. [Customize your drill](docs/sdk.md#range-presets).

| Long A target race | Round breakdown |
| --- | --- |
| ![Quickdraw gameplay](docs/screenshots/quickdraw.jpg) | ![Quickdraw precision and timing from an automated test round](docs/screenshots/quickdraw-stats.jpg) |
