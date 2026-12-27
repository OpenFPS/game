# Contributing and running your own mod

Use two worktrees to keep your mode separate from improvements for everyone. A worktree is a second working directory attached to the same Git history. Both directories share downloads and commit history. Each has its own branch, uncommitted edits, dependencies, environment and build output.

## Publish without a terminal

1. [Fork the original](https://github.com/counter-strike-community/game/fork) into a public project. Use a direct fork with a normal repository name. Keep its default branch on main.
2. In your fork, enable **Actions** and select **Settings → Pages → Source → GitHub Actions**. Keep the standard project URL. Leave the custom domain blank.
3. Copy [an example](sdk) over `runtime/public/mod.js`, change it to your liking and give it a name of its own in `info`.
4. Set `PUBLIC=true` in `community.env` and commit to main.
5. Check the latest **Check and publish Pages** run. Open your fork’s deployed page and try **Play**. On the [main browser](https://counter-strike.community/) click **All → Refresh games** and look for your game and your name. Allow time for the deployment and GitHub caches.

The directory checks the newest 100 direct forks through the public GitHub API, skips inactive or private projects, reads a small release from each eligible Pages site and compares the release commit with the default branch. Results include stars. GitHub availability, rate limits and stale Pages caches may delay discovery. Set PUBLIC=false and redeploy to withdraw a listing. A public repo remains visible on GitHub.

**One file reaches other players.** The official site takes your `mod.js`, pinned by its hash, and runs it [in a sandbox](docs/sdk.md#the-sandbox) after the player agrees. Everything else you change, such as the engine, pages or assets, runs on your own fork’s site only. Never put tokens in repository metadata.

The server browser, live match directory and moderation live in [their own repository](https://github.com/counter-strike-community/server-browser). Send changes to those there. Everything a mod needs is here.

## Set up two directories

Replace YOUR-ACCOUNT with your GitHub login. Run from the parent directory where both checkouts should live. These commands assume you kept the fork's original repository name.

```sh
git clone https://github.com/YOUR-ACCOUNT/game.git community-mod
cd community-mod
git remote add upstream https://github.com/counter-strike-community/game.git
git fetch upstream
git worktree add --no-track -b fix/shared-engine ../community-engine upstream/main
git worktree list
npm ci
npm ci --prefix runtime
(cd ../community-engine && npm ci && npm ci --prefix runtime)
```

| Directory | Branch | Purpose |
| --- | --- | --- |
| community-mod | main on your fork | Your mode, assets, Pages config and listing |
| community-engine | fix/shared-engine from upstream/main | Shared engine fixes, compatibility tests, docs and pull requests |

In community-mod, write your game as one file, check it with `npm run mod:check -- sdk/my-mod.mjs` and play it with `GAME_MODE=sdk/my-mod.mjs npm run classic`. Copy it over `runtime/public/mod.js` to publish it. For a complete custom Pages engine build, edit your own fork's bundled code.

In community-engine, reproduce the shared issue, add a test and make the smallest reusable fix. Run `npm test`, `npm run build` and `npm run test:pages` after installing Chromium with `npx playwright-core install chromium`. Commit the related files, then run `git push -u origin fix/shared-engine`. Open a pull request from that branch to the original project’s main branch. Include reproduction steps, screenshots for UI changes and any compatibility impact. Keep personal listings and art out of shared fixes.

After the fix merges, return to community-mod with a clean working tree. Run `git fetch upstream` and `git merge upstream/main`. Resolve conflicts while retaining your mode settings, rerun tests and push origin main to publish. Use separate ports or stop one test instance before starting another. All local secrets and runtime profiles stay private. Keep the copyright and license files that ship with the project, and follow [LICENSING.md](LICENSING.md) when you fork or publish — a fork maintains its own distribution rights.
