# Security

## What runs where

| You are | What you may supply | Who has to trust it |
| --- | --- | --- |
| A player | Commands, chat and cosmetics. The host checks each and decides every hit | Nobody |
| A fork with a public drill | [range-v1 settings](docs/sdk.md#range-presets): a title, numbers and gun names | Nobody. The shared site runs its own copy of the game |
| The host of a friends room | The whole match, from their browser | The guests. Hosts can cheat, but cannot run code in a guest's page |
| The author of a mode or mount | JavaScript with full access to the match and page | Whoever runs it. Read it first |
| The author of a pull request | Files, inspected as data by the workflow from main | Reviewers |

The [SDK](docs/sdk.md) is not a sandbox. Never run a mode from somebody you do not know on a machine or site with accounts or keys on it.

## What hosts guard against

- Commands are flat, small, limited per second and checked against the catalog. [Hostile players](test/hostile.test.mjs) and [hostile connections](test/hosting.test.mjs) are part of the tests. Extend them with every new command.
- An error in one match ends that match, not the other rooms of the host. Errors of a mode name the hook they come from.
- One visitor cannot take every connection, room or relay credential. This needs the address from Cloudflare Tunnel, so never expose the ports of the match host to the internet directly.
- In public matches a seat left alone for ten minutes goes to somebody else.

## Report a problem

Please do not open a public issue for something that can be used against players or hosts. If the Security tab of this repository offers **Report a vulnerability**, use it. Otherwise ask a maintainer for a private way to send the details.
