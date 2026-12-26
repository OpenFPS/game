# Contributing and running your own mod

Use two worktrees to keep your mode separate from improvements for everyone. A worktree is a second working directory attached to the same Git history. Both directories share downloads and commit history. Each has its own branch, uncommitted edits, dependencies, environment and build output.

## Publish a first drill without a terminal

1. [Fork the original](https://github.com/counter-strike-community/game/fork) into a public project. Use a direct fork with a normal repository name. Keep its default branch on main.
2. In your fork, enable **Actions** and select **Settings → Pages → Source → GitHub Actions**. Keep the standard project URL. Leave the custom domain blank.
3. Edit `mods/quickdraw/config.json`. Try the example below. Use the same title in your listing.
4. Copy [community.range.env.example](community.range.env.example) over `community.env`, personalize it and commit to main. `MOD=quickdraw` selects the folder. Use your own folder name if you created one with the CLI.
5. Check the latest **Check and publish Pages** run. Open your fork’s deployed page and try **Play**. On the [main browser](https://counter-strike.community/) click **All → Refresh forks**. Verify your repository name, version and commit. Allow time for the deployment and GitHub caches.

```json
{"title":"Precision Club","goal":6,"seconds":60,"radius":18,"distances":[250,800],"guns":["scout"]}
```

The directory checks the newest 100 direct forks through the public GitHub API, skips inactive or private projects, reads a small release from each eligible Pages site and compares the release commit with the default branch. Results include stars. GitHub availability, rate limits and stale Pages caches may delay discovery. Set PUBLIC=false and redeploy to withdraw a listing. A public repo remains visible on GitHub.

**A preset distributes settings.** Players run the directory’s own engine with a bounded set of fields. Instructions, scripts, external assets, custom links and host addresses from presets are ignored. A modified engine runs on your fork’s site. The shared directory only accepts the [SDK preset schema](docs/sdk.md). Forked scripts and HTML are never launched here. Never put tokens in repository metadata.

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

In community-mod, try `npm run mod:create -- precision-club 8910` and `npm run mod -- precision-club`. Edit the generated config and set MOD=precision-club in your range listing. The local launcher also runs your custom rules and view. The shared browser only imports preset data. For a complete custom Pages engine build, edit your own fork's bundled code.

In community-engine, reproduce the shared issue, add a test and make the smallest reusable fix. Run `npm test`, `npm run build` and `npm run test:pages` after installing Chromium with `npx playwright-core install chromium`. Run `npm run test:quickdraw` for range changes. Commit the related files, then run `git push -u origin fix/shared-engine`. Open a pull request from that branch to the original project’s main branch. Include reproduction steps, screenshots for UI changes and any compatibility impact. Keep personal listings and art out of shared fixes.

After the fix merges, return to community-mod with a clean working tree. Run `git fetch upstream` and `git merge upstream/main`. Resolve conflicts while retaining your mode settings, rerun tests and push origin main to publish. Use separate ports or stop one test instance before starting another. All local secrets and runtime profiles stay private. Keep the copyright and license files that ship with the project, and follow [LICENSING.md](LICENSING.md) when you fork or publish — a fork maintains its own distribution rights.
