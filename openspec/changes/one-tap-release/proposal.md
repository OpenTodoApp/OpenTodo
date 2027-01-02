# Proposal

## Why

A release needs the owner three times today: they push the tag from a computer, approve the `release` environment on GitHub, and promote the Android build to production in the Play Console. The owner often has no computer at hand (they work with agents in the cloud, which cannot push tags), and says GitHub's mobile app does not show them the approval. Releases wait for them, sometimes for hours, and a wrong step (a tag on the wrong commit) cannot be taken back.

The owner asked for one yes per release, easy from a phone, with everything else automatic.

## What Changes

- **A Release workflow, the one yes.** After the release pull request is merged, an agent (or the owner) starts **Actions → Release** with the version and the commit. It checks the request (new version, commit on `main`, a `CHANGELOG.md` section for it), then waits in a new `release-approval` environment until the owner approves it on the run's page, from any browser. The run's name is the version and the commit, so the yes is for exactly that. It checks again and creates the annotated tag with a dedicated GitHub App, the only actor the "release tags" ruleset lets create a `v*` tag.
- **The tag's run no longer asks.** The tag is the yes: the `release` environment's jobs (Google Play, the browser extension, TestFlight and App Store, package managers) run without a second approval. To keep that safe, `ci.yml` refuses a run on a tag's ref that is not the tag's own push, and every workflow that can be run by hand with the `release` secrets (iOS TestFlight, iOS register IDs, Package managers when it publishes) first waits for the owner in `release-approval`.
- **Google Play production by itself.** After the internal track, the same build is released to production in a second edit. When Play refuses (the service account may only release to testing tracks), the job warns and the build waits on the internal track as today. Play still reviews every update.
- **Docs.** `RELEASING.md` describes the new flow and the owner's one-time setup.

No op, field, route, migration or environment variable of the server. Not **BREAKING**.

## Out of scope

- A button outside GitHub (in Factory or elsewhere): it would need a credential that can approve deployments, which an agent could then use. GitHub's own approval is tied to the owner's login.
- Staged Play rollouts: production is released to everyone after Play's review; the owner can still halt it in the Play Console.
- The winget, Chocolatey and AUR accounts (separate question).
- ROADMAP.md: no item; this is release tooling.
