# OpenFPS

Play a browser FPS with bots, host a multiplayer room or build custom mods with the community SDK.

[**Play Classic Dust2**](https://openfps.gg/dust2/) · [**Play Classic Office**](https://openfps.gg/office/) · [**Browse games**](https://openfps.gg/) · [**Host multiplayer**](https://github.com/OpenFPS/server-browser/blob/main/docs/live-matches.md) · [**SDK guide**](docs/sdk.md)

[Build a new mode](docs/sdk.md#building-a-new-mode) · [Team deathmatch example](sdk/team-deathmatch.mjs)

**Play with friends** — Select **Play** on a game, choose **Multiplayer → Friends · P2P** in its lobby and copy the invite. A friend can opt in to take over if you leave. [How hosting works](https://github.com/OpenFPS/server-browser/blob/main/docs/live-matches.md#friends-only-browser-hosting)

| Room | Runs on | Good | Not so good |
| --- | --- | --- | --- |
| Public | Our server | Fair: the server decides every hit. Nobody sees your IP address. Goes on when somebody leaves | Slower the farther you are from the server. Few rooms at a time. No community games yet |
| Private | Our server | The same, for those who have the invite and the password | The same |
| Friends · P2P, **Try direct** | The host's browser tab | The least delay between people who live near each other. A friend can take over. Community games work too | You see each other's IP address. The host's computer decides every hit, so play with people you trust |
| Friends · P2P, **Relay only** | The host's browser tab | Works on nearly every network and hides your IP address from the others | A little more delay, as everything goes through our relay |
| Friends · No server | The host's browser tab | Needs no server of ours at all, so it works even when they are down | One code to send for each friend. Some networks block it. It ends when the host leaves |

Movement, damage and hit registration are the same code in every kind of room and in solo.

## Play with a friend without any server

In a game's lobby choose **Multiplayer → Friends · No server → Host here**. Send the link to one friend, for example in a chat. They open it, press **Continue** and send you the code they get. Paste it and press **Connect**. Take your time, but both keep the page open. Make a new link for each friend.

Your browsers then talk to each other only, so this works on every fork's own page, and also while the server browser or its relay is down. You see each other's IP address. Some networks, mostly mobile and office ones, do not let two browsers connect directly. The game says so, and one of you needs another network. If the host leaves, the match ends.

## Publish on GitHub Pages

1. [**Fork this repo**](https://github.com/OpenFPS/game/fork) as a public project. Keep the default GitHub Pages address.
2. Enable **Actions** in your fork. In **Settings → Pages → Source**, choose **GitHub Actions**.
3. Put your game in [mod.js](runtime/public/mod.js): any rules, weapons, speeds and scoring you like, starting from Dust2. [The guide](docs/sdk.md#mods) lists what it can do, and [the examples](sdk) are good starts.
4. Set `PUBLIC=true` in [community.env](community.env) and commit to **main**.
5. Open the deployment link in **Actions** and play. [How others find and play it](docs/sdk.md#publish-your-game).

[Contributing and worktrees](CONTRIBUTING.md) · [Local development](docs/development.md) · [AI modding guide](AGENTS.md) · [MIT License](LICENSE) · [Licensing and distribution](LICENSING.md)

![A five-player team leaving spawn in Classic Dust2](docs/screenshots/classic-team4.jpg)

## Classic Dust2

Choose a side, shop between rounds and play bomb defusal from 1v1 to 5v5. These captures come from local playtests with bots. The buy, reload and gold AK previews use test loadouts.

| Team selection | Weapons and equipment |
| --- | --- |
| ![Classic team and character selection](docs/screenshots/classic-lobby.jpg) | ![Classic weapon buy menu](docs/screenshots/classic-store.jpg) |
| **AK-47 fire and reload** | **Live scoreboard** |
| ![AK burst and magazine change](docs/screenshots/classic-reload.gif) | ![Classic five versus five scoreboard](docs/screenshots/classic-board.jpg) |

### Make the loadout yours

Browse weapons by type and finishes by kind: colors, textures and animated. Match the whole weapon or pick a different finish for each part, then set the size and rotation of its pattern. Choose player models and gloves for your loadout.

| Yellow gold AK-47 | Glove preview |
| --- | --- |
| ![Gold AK-47 component editor and finish palette](docs/screenshots/classic-ak47.jpg) | ![Gloves with a first-person weapon preview](docs/screenshots/classic-gloves.jpg) |
| **CT model selection** | **In the field** |
| ![CT character selection](docs/screenshots/classic-model.jpg) | ![Crimson gloves and a yellow gold AK-47 in a Classic test match](docs/screenshots/classic-east3.jpg) |

## Classic Office

The second map: snowy yards, a garage and a floor of offices. It opens at `/office/`, and `GAME_MAP=office npm run classic` hosts it.

Four hostages wait upstairs. Counter-Terrorists walk up to one and press E to lead it to a rescue zone. They win once every hostage who can still be saved is home, as long as that is half of them or more. Terrorists win when the time runs out. Shooting a hostage costs $1500. Bots play both sides.

Its windows break, the garage gate opens for whoever comes first, both ladders can be climbed and the soda machines sell cans. Furniture blocks the way until you push it. Boxes, screens and plants break, and pictures fall once they are shot.

![Counter-terrorists crossing the front yard of Office](docs/screenshots/classic-office.jpg)

## Find a server

Choose **Play** for solo practice or **Find games** for public rooms. The [server browser](https://openfps.gg/) shows API availability and connected players. Use the Multiplayer tab to join a public match. To host, open a game with **Play**, then select **Multiplayer** in its lobby. Choose **Public** or **Private** and name the room. For a private game, share the lobby invite and password separately.

Search by name, map or mode. Star a game to save it on this device. With a controller use the D-pad, A to select, B to return and LB or RB to switch tabs.
