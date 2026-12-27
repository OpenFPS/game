# Security

## What runs where

| You are | What you may supply | Who has to trust it |
| --- | --- | --- |
| A player | Commands, chat and cosmetics. The host checks each and decides every hit | Nobody |
| A game from the list | [One mod file](docs/sdk.md#publish-your-game) from its maker's site, pinned by hash, that runs in the sandbox after the player agrees | Nobody. The player is told so. It runs in the official copy of the game |
| A fork with a public drill | [range-v1 settings](docs/sdk.md#range-presets): a title, numbers and gun names | Nobody. The shared site runs its own copy of the game |
| The host of a friends room | The whole match, from their browser | The guests. Hosts can cheat, but cannot run code in a guest's page |
| The author of a [mod](docs/sdk.md#mods) | One JavaScript file that runs in a sandbox and changes the match through a short list of calls | Players, to play fair. It cannot reach the page, network, files or accounts |
| The author of a changed engine or a mode for `npm run mod` | JavaScript with full access | Whoever runs it. Read it first |
| The author of a pull request | Files, inspected as data by the workflow from main | Reviewers |

## The sandbox for mods

[sandbox.mjs](runtime/sandbox.mjs) runs a mod in QuickJS, a JavaScript engine compiled to WebAssembly. Only text goes in and out. Every request is checked on the game's side, against the permissions in `info.uses`. The engine's own code is [rewritten](sdk/quickjs/meter.mjs) to count its steps and stop when they run out, also inside built-in functions. After any failure the engine is thrown away. [The tests](test/sandbox.test.mjs) try to get out, use up time and memory, and fake requests. Extend them with every new call.

It is new, and nobody outside the project has reviewed it. So mods do not run in public matches yet, and hosts with keys on them should keep to mods they have read. A way out of the sandbox is a vulnerability: report it privately, as below. A mod that is merely nasty belongs in a [report](docs/sdk.md#reports-and-the-off-switch).

## What hosts guard against

- Commands are flat, small, limited per second and checked against the catalog. [Hostile players](test/hostile.test.mjs) and [hostile connections](test/hosting.test.mjs) are part of the tests. Extend them with every new command.
- A mod that fails or uses too much ends its own match.
- An error in one match ends that match, not the other rooms of the host. Errors of a mode name the hook they come from.
- One visitor cannot take every connection, room or relay credential. This needs the address from Cloudflare Tunnel, so never expose the ports of the match host to the internet directly.
- In public matches a seat left alone for ten minutes goes to somebody else.

## Report a problem

Please do not open a public issue for something that can be used against players or hosts. If the Security tab of this repository offers **Report a vulnerability**, use it. Otherwise ask a maintainer for a private way to send the details.
