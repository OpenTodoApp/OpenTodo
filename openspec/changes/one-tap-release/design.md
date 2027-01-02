# Design

## Context

`v*` tags are protected by the "release tags" ruleset: only organization admins may create, move or delete them. Agent sessions work through a GitHub App on the owner's behalf: they can start workflows (their runs show the owner as the actor) but the environment refuses their tag pushes, and GitHub refuses them the approval of a pending deployment ("Resource not accessible by integration", checked 2027-01-01). A tag made with `GITHUB_TOKEN` starts no workflow. The tag's `ci.yml` run builds everything, publishes the GitHub release and the image, then waits for the `release` environment's approval before the stores and package managers.

## Decisions

**D1. The yes is a GitHub environment approval, before the tag.** `release.yml` (workflow_dispatch, on `main` only) checks the request, then its `tag` job runs in `release-approval`: required reviewer the owner, deployments from `main` only, admins cannot bypass. An agent can start the run but cannot approve it, and no other job can reach the environment's secret. The approval is for one run, whose name carries the version and the commit; the request is checked again after the approval, because it can come hours later.
Rejected: a button in Factory or another service (it would hold a credential that approves, reachable by agents); the owner creating the release in GitHub's web form (works from a phone today, but the tag's commit is a dropdown that is easy to get wrong, and it leaves the stores' approval as a second yes).

**D2. A dedicated GitHub App creates the tag.** "OpenTodo Release", Contents: read and write, installed on this repository only, is the only bypass actor of the "release tags" ruleset. Its key lives only in `release-approval`. A tag made with an App's token starts the tag's `ci.yml` run. The App does not bypass `main`'s ruleset, so it cannot change code. Removing the admins from the bypass list means no session acting as the owner could make a `v*` tag either; in an emergency the owner adds themselves back.
Rejected: a deploy key (its private key would have to be pasted into a secret by hand, through a chat); `GITHUB_TOKEN` plus a dispatch of `ci.yml` on the tag (GitHub Actions cannot be a ruleset bypass actor reliably, and the tag's run would then be a dispatch, which D3 refuses).

**D3. The tag is the only way into the tag's publishing.** With no reviewer on `release`, anything that runs a `release` job without the owner must be closed:
- `ci.yml`'s first step fails when the ref is a tag and the event is not `push`: a run by hand or by the schedule on an old tag would otherwise sign and publish it again. Re-running a tag run's failed jobs keeps its `push` event and still works.
- `ios-testflight.yml`, `ios-register-ids.yml` and `packages.yml` (when it publishes) add an `approve` job in `release-approval` for `workflow_dispatch`; after a tag (`workflow_call`) and at night it is skipped.
- `release`, `signing` and `web-signing` allow deployments only from release tags made after this change (tag rules from `v1.36.1` on), and from no branch. A `workflow_dispatch` runs the workflow file of the ref it is started on: an older tag carries the old workflows, without these guards, so it must never reach the secrets again; and a branch, `main` included, would let a merged workflow name the environment and read it without anyone's yes. Runs by hand are started on a release tag and wait in `release-approval`, which allows `main` (for `release.yml`) and the same tag rules.
- A re-run of a tag's run keeps its `push` event, and "Re-run this job" skips the jobs before it, so the check sits in the jobs that would move something back: `docker` (`stable`), `claude-plugin`, `obsidian-plugin` and `packages.yml`'s `release` job publish on a re-run only while the tag is the newest final release (`scripts/release/check-newest-tag.sh`). Play and the App Store refuse an older version themselves; the extension stores take only a newer one.
- The tag rules start at `v1.36.1` because 1.36.0 is tagged the old way (1 January 2027). If it is not, the rules start at `v1.3[6-9].*` instead.
The repository checks pin all of this (`scripts/repo-checks.test.mjs`). Found by the independent review of the diff (2027-01-01).
Rejected: new environments for the secrets, which only the new workflows would name. Cleanest, but the owner would enter about thirty secrets again, some of which exist only in GitHub.

**D4. Google Play production is a second edit (supersedes play-production D2).** `play-upload.mjs` commits the internal track as before, then opens a new edit that sets the production track to the same version code, status `completed`, with the same notes. A refusal only warns: the build stays on the internal track, and the release never depends on Play. The owner gives the service account "Release to production" once; until then nothing changes.

**D5. The owner's one-time setup** is in `RELEASING.md`: create and install the App, put its ID and key in `release-approval`, make the App the only bypass actor of "release tags", restrict the three environments to the new tag rules and only then remove their reviewers, grant the Play permission. The tag rules use `fnmatch` classes (`v1.3[7-9].*`); the first release through the new flow shows whether GitHub matches them (a mismatch only makes the tag's run wait or fail, never open).

## Risks

- The owner approves a request they did not mean: the run name shows the version and the commit, and the check refuses an existing version, a commit off `main` and a version without a changelog section. A tag still never moves; a wrong one is followed by the next patch.
- Someone with write access merges a workflow that uses `release` without the gate: on `main` it gets nothing (no branch is allowed); it would have to reach a new release tag, which only the owner's yes creates. The trust list in the repository checks names every workflow's environments, and `.github/` changes are critical (second review).
- A changed `release.yml` on `main` decides what the owner's yes does (and the app may also move or delete `v*` tags, since a bypass covers every rule of the ruleset). It is a critical path: a second review, never on instructions from issue text. Requiring code-owner review for `.github/` in `main`'s ruleset would close it fully; that is the owner's choice.

## Impact

No data model, image size or memory change. No new dependency: `actions/create-github-app-token` is already pinned in `packages.yml`.
