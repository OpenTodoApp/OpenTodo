# Releasing OpenTodo

A release is one pull request, one tag and one follow-up pull request. The release workflow builds, checks and publishes everything else. Versions follow [Semantic Versioning](https://semver.org): a patch for fixes only, a minor for anything new. `CHANGELOG.md` decides what the latest release is; every check that compares versions reads it.

## 1. Prepare the release (pull request)

On a branch from an up-to-date `main`:

```bash
make release-prepare VERSION=0.15.0          # or: node scripts/release/prepare.mjs 0.15.0 [--date 2026-11-02]
```

It makes every edit a release needs, in one go:

- `CHANGELOG.md`: a `## [0.15.0] - <today>` section right under `## [Unreleased]` with the changelog fragments as its entries (`changelog.d/<Section>/<name>.md`, assembled as Security, Added, Changed, Removed, Fixed and by file name within a section; [changelog.d/README.md](changelog.d/README.md)), which it then deletes, and the compare links (`[Unreleased]` from `v0.15.0`, a new `[0.15.0]` link). `## [Unreleased]` keeps only its pointer to `changelog.d/`; an entry written there by hand, or a fragment in the wrong place, makes it stop before it edits anything.
- The release in every pinned template in `deploy/` (CapRover, CasaOS, Dokploy, Easypanel, Helm, Runtipi, TrueNAS, Umbrel, the Home Assistant add-on, the Claude plugin) and in their READMEs, in `docs/self-hosting/`, in the bug report form (`.github/ISSUE_TEMPLATE/bug_report.yml`), in `web/package.json` and the two root entries of `web/package-lock.json`. (The in-app help reads the release from `CHANGELOG.md` when it is built.)
- Runtipi's `tipi_version` + 1 (Runtipi offers an update only when it changes).
- The store fields the version alone does not move: CasaOS's `update_at` (the release date), a `changeLog` entry in Easypanel's `meta.yaml` (`Update to 0.15.0`) and a patch bump of TrueNAS's own app `version` in `app.yaml` (as truenas/apps' Renovate does).
- On a new minor, the release line in the docs (`ghcr.io/opentodoapp/opentodo:0.15`, `:0.15`).
- A `## 0.15.0` entry in the Home Assistant add-on's `CHANGELOG.md`.
- F-Droid's notes for the Android version code, `fastlane/metadata/android/en-US/changelogs/1500.txt` (`major·10000 + minor·100 + patch`): a draft from the release's entries as plain text, at most 500 characters ([fastlane/README.md](fastlane/README.md)).
- The `upstream/` copies, regenerated from their templates (`node scripts/deploy/mirror.mjs`; `--check` only lists stale copies, and `make deploy-check` runs it).

A reference-device record is not required for any release yet: no real device was measured for 1.0, whose performance budgets are checked in CI only (owner decision 2026-11-07; real devices come after 1.0, [#990](https://github.com/OpenTodoApp/OpenTodo/issues/990)). When a minor release from 1.0.0 on has one, `docs/performance/results-x.y.0.md` measured as [scripts/perf/device.md](scripts/perf/device.md) describes, `make release-prepare` checks it and refuses the release when a value is over its budget of `scripts/perf/budgets.json` without a link to the issue that tracks it (`scripts/release/deviceRecord.mjs`, see [Performance budgets](docs/performance.md)).

Every minor release (x.y.0) also needs its upgrade fixture: `scripts/release/upgrade-fixture.sh x.y.0 HEAD` builds the server from the commit being released, drives the fixed scenario through its API and stores the data directory and a manifest under `internal/store/testdata/upgrade/x.y/`; commit them with the release. `make release-prepare` refuses a minor without it (`scripts/release/upgradeFixture.mjs`), and `go test ./internal/tenant -run TestUpgradeFromEveryRelease` upgrades every fixture to the current server from then on ([Stability and compatibility](docs/stability.md#upgrades)). After tagging, the fixture can be rebuilt from the tag (`scripts/release/upgrade-fixture.sh x.y.0`).

It changes the release only where the text names the project's version (an image tag, a `version`/`tag`/`placeholder` key, `ARG OPENTODO_VERSION`, a version in backticks), never a bare number: the lockfile has dependencies whose version can equal a release. `scripts/release/prepare.test.mjs` runs it on a copy of the tree for the next patch and the next minor, and checks the result against the files a hand-made release changed and against `make deploy-check`.

Then, by hand:

1. Write the release's summary paragraph under its heading in `CHANGELOG.md` (what a person upgrading should know first; for a security release, say so and ask people to upgrade), check the entries are in the right sections and in a sensible order (the most important first), and add **Upgrade notes** when there is a migration, a new setting or anything an operator must do. Add a word to the add-on's entry if the release needs one (for example "a security release"). Rewrite F-Droid's notes (`fastlane/metadata/android/en-US/changelogs/<versionCode>.txt`, at most 500 characters) as what changed for the Android app, or say that only the server changed; `make repo-check` fails while the latest release has none. Write the release's What's new entry, `news/<version>.md`: the summary as at most four plain sentences ([news/README.md](news/README.md)); `make news-check` fails while the newest release has none.
   If the release changes the data format or the upgrade steps (a migration an older release cannot read back, a new step or setting an operator must take, a changed data directory), say so first, at the top of the summary, and tell the owner before the tag, so the hosts that package OpenTodo (PikaPods, InstaPods and the platforms in `deploy/`) are warned before their users upgrade.
2. `make deploy-check docs-check` (the full `make check` runs in CI).
3. Run the AI security review on the release's changes: in Claude Code, `/security-review` over `git diff v<previous>..HEAD` (the previous release tag, a release candidate included), leaving out translations, test data and generated files. Fix a real finding in its own pull request with a regression test and start again from step 1; otherwise note "Security review: no findings" with the range in the pull request ([How we verify security](docs/security/how-we-verify.md#ai-security-review-before-each-release)).
4. Commit as `Prepare 0.15.0` and open the pull request. Merge it when the checks pass.

Umbrel's image keeps the previous release's digest until step 4: the check only looks at its shape, because the new digest exists only once the image is published.

### Release candidates

A release candidate (`x.y.z-rc.N`, N from 1) is a tag for testers, prepared the same way:

```bash
make release-prepare VERSION=1.0.0-rc.1
```

- **Only `CHANGELOG.md` changes.** It gets a `## [1.0.0-rc.1] - <today>` section with the changelog fragments as its entries and a `[1.0.0-rc.1]` link comparing from the latest release. The fragments stay in `changelog.d/`. Templates, docs, store fields, the Helm chart, the bug report form, `web/package.json` and the `upstream/` copies stay on the latest release, because a candidate is published to none of them (section 2). `[Unreleased]` keeps comparing from the latest release.
- **Each candidate lists everything since the latest release.** `1.0.0-rc.2` takes the fragments as they are then, including the ones added or changed since rc.1. Its number must be higher than the last candidate's.
- **The final release replaces its candidates.** `make release-prepare VERSION=1.0.0` builds one `## [1.0.0]` section from the fragments and deletes them, as for any release, and removes the `1.0.0-rc.N` sections and links from `CHANGELOG.md`. The candidates' notes stay on their GitHub pre-release pages. Write the release's summary there afresh, since a summary under a candidate goes with it.
- **One release at a time.** While `1.0.0-rc.N` sections are in `CHANGELOG.md`, preparing anything else (`0.23.1`, `1.1.0-rc.1`) is refused. To abandon a candidate, delete its section and link by hand.
- **The gates are those of `x.y.z`, with one more warning.** On a candidate, if the release has a reference-device record, an over-budget value without an issue is printed as `warning: …`, naming it. A missing device record is no warning: it is optional until real devices are measured (#990). The screen-reader passes (NVDA, VoiceOver on macOS and in the iOS shell, TalkBack) gate no release, candidate or final (owner decision 2026-11-07): they are recorded when someone runs them ([#9](https://github.com/OpenTodoApp/OpenTodo/issues/9)), and while some are pending every release prints one `warning: accessibility audit: N screen-reader passes pending …` line, so the release notes can say so. Every other gate refuses a candidate as it refuses the release: the upgrade fixture of a new minor, screenshots older than the app, the security review rule, the migration matrix dates, an audit more than 12 months old, and pending keyboard or zoom passes. For the final release every other gate is strict.

Then write a line under the candidate's heading saying what to test, commit as `Prepare 1.0.0-rc.1` and open the pull request.

## 2. Tag the release

Tag the merge commit on `main` with an annotated tag:

```bash
git checkout main && git pull
git tag -a v0.15.0 -m "OpenTodo 0.15.0"
git push origin v0.15.0
```

Only organization admins can create `v*` tags: a ruleset protects them. A tag with a suffix (`v0.15.0-rc.1`) is a release candidate: it is published as a pre-release, moves neither `stable` nor the `0.15` (or, from 1.0, the `1`) tag, publishes neither the Helm chart nor the Claude and Obsidian plugins, and is never submitted to a store (Google Play, TestFlight, F-Droid, the Home Assistant add-on). Its release notes are its `CHANGELOG.md` section ([Release candidates](#release-candidates)).

A pushed tag never moves. If the tag's run fails before anything is published, fix the problem on `main` and release the next patch (or the next `-rc.N`) from the fixed commit. Do not delete the tag and push it again on another commit: mirrors, caches, F-Droid's bot and anyone who fetched the tag would keep the old commit under the same name.

## 3. The release workflow

The tag runs the full CI matrix (`.github/workflows/ci.yml`: every binary, the WebKit, German and French layouts, Android, the image).

**Approve the web app's signature.** The `web-sign` job (Web app signature) waits in the protected `web-signing` environment until the maintainer approves it: open the run, **Review deployments**, tick `web-signing`, **Approve and deploy**. It signs the web app's file list with `WEB_SIGNING_KEY` after checking every file and that the version matches the tag; the binaries and the image are built around what it signed, and the image job checks the files the image serves against the list. Without the secret (before the keys exist) it warns and passes the release on unsigned ([Signed app code](docs/security/signed-app.md)).

**Approve the release keys.** The jobs that read a release key wait in the `signing` environment the same way: `android-sign` (the signed Android APK and AAB, before the release), and `claude-plugin` and `obsidian-plugin` (after it). Approve each under **Review deployments**. A manual **Promote stable** run waits in the `promote` environment.

Only when every gate passes:

- the image is pushed to `ghcr.io/opentodoapp/opentodo` as `0.15.0`, `0.15` and `stable`, signed with its SBOM and provenance;
- before the GitHub release is published, the release job checks that the new tag can be pulled without signing in (an anonymous ghcr.io token, then the manifest; `scripts/release/check-public-image.sh`). If the package was left private, it fails with a message naming the package's visibility setting;
- the **GitHub release** gets the binaries, the extension and skill zips, the Android APK and AAB, the site bundle, the web app's signed file list (`opentodo-web-manifest-<tag>.json`) and `SHA256SUMS` (only these, by exact name: `scripts/release/collect-assets.sh`) with attestations, and its notes from the `CHANGELOG.md` section (`scripts/release-notes.sh`; a tag without a section fails);
- for a final tag, the Helm chart is published (`.github/workflows/helm.yml`), the Claude plugin is pushed to `OpenTodoApp/opentodo-claude` and the Obsidian plugin to `OpenTodoApp/obsidian-opentodo`;
- the release also carries the signed Android APK and AAB (`opentodo-android-<version>.apk`, `.aab`), after the Android job proved the build reproducible (a second build in a fresh checkout, compared by `scripts/android-repro.sh`; a mismatch fails the release) and checked the certificate against the documented one;
- the AAB is the Google Play build, without location permissions until Play approves background location (`-Popentodo.play=true`; the Android job fails when it declares one or the APK lost one, `scripts/android-store-check.sh`);
- for a final tag, the `play` job puts the AAB on Google Play's **internal** testing track with the CHANGELOG notes (`scripts/release/play-upload.mjs`). It never touches production. Its secrets live in the `release` environment:
  - `PLAY_SERVICE_ACCOUNT_JSON` (required): the service account's key. Without it the job warns and succeeds, and nothing is uploaded.
  - `PLAY_UPLOAD_KEYSTORE_BASE64`, `PLAY_UPLOAD_KEYSTORE_PASSWORD`, `PLAY_UPLOAD_KEY_ALIAS`, `PLAY_UPLOAD_KEY_PASSWORD` (optional): Play's registered upload key. With them the job strips the release signature and signs the AAB with the upload key; without them it uploads the release-signed AAB as it is.
- for a final tag, the `ios-testflight` job archives the iPhone app, signs it with a certificate and profiles it makes for that run through the App Store Connect API, uploads it to **TestFlight** with the CHANGELOG notes as "What to test", waits until Apple has processed it, and then **submits it for App Store review**: the App Store version `x.y.z`, released after approval, What's New from the CHANGELOG section in every localization, the build attached (`.github/workflows/ios-testflight.yml`, `scripts/release/appstore.mjs submit`, secrets in the `release` environment; without them it warns and succeeds). The certificate stays valid once a build is uploaded, since Apple checks the signature again at review. The build number is the version code; a re-upload adds `.1`, `.2`. A release candidate is never submitted, a version already submitted, in review or approved is left alone, and a failed upload or submission does not touch the release. An earlier version still **Waiting for Review** is withdrawn and becomes the new release, its build replaced, so the App Store follows the server (#1976); one Apple is already reviewing, or that is approved, stops the submission. To upload or submit by hand: **Actions → iOS TestFlight → Run workflow** with the tag and **app_store** `dry-run` (the default, it only logs what it would write), `submit`, `skip`, or `submit-only` with **build_number** (no upload: submits a build already in TestFlight) ([mobile/README.md](mobile/README.md#the-ios-app-testflight-from-ci)).

- for a final tag, the `packages` job (`.github/workflows/packages.yml`) publishes `ot` to the package managers as `opentodo-cli`, from the release's own binaries and `SHA256SUMS` (manifests by `scripts/release/packages.mjs`), then installs it from each channel and compares `ot version --json`. The six `.deb`, `.rpm` and `.apk` files are assets of every release (the `linux-packages` job). Each channel warns and is skipped without its secrets, in the `release` environment:
  - `PACKAGES_APP_ID`, `PACKAGES_APP_KEY`: a GitHub App owned by OpenTodoApp, installed only on `OpenTodoApp/homebrew-tap`, `OpenTodoApp/scoop-bucket` and `OpenTodoApp/packages`, with **Contents: read and write**. It pushes the formula, the Scoop manifest and the Linux repository.
  - `PACKAGES_SIGNING_KEY`, `PACKAGES_SIGNING_PASSPHRASE`: the OpenPGP key of the APT and RPM repository (ASCII-armoured private key), used for nothing else. Its public key is published as `https://opentodoapp.github.io/packages/opentodo.asc`.
  - `AUR_SSH_KEY`: the private SSH key of the AUR account that maintains `opentodo-cli-bin`.
  - `WINGET_TOKEN`: a classic token (`public_repo`) of the GitHub account that owns the fork `<account>/winget-pkgs`; the job opens the pull request in `microsoft/winget-pkgs` from it.
  - `CHOCOLATEY_API_KEY`: the API key of the Chocolatey account that owns `opentodo-cli`.

  winget and Chocolatey publish after their own review (a few days; the check reports them as pending until then). To publish a channel again, or only check what each serves: **Actions → Package managers → Run workflow** with the tag (and **publish** off to only check). A run again changes nothing a channel already has. The check also runs every night against the latest release.

**Promote stable.** The release moves `stable` by itself. Check that `ghcr.io/opentodoapp/opentodo:stable` now has the release's digest (`docker buildx imagetools inspect`). Run **Actions → Promote stable** with the version only when it did not (a failed or re-run image job), or to roll back to an older release: it repoints `stable` without rebuilding.

## 4. After the release

1. **Umbrel digest** (pull request): `node scripts/deploy/pin.mjs` writes the published index digest into `deploy/umbrel/` and its upstream copy (`--check` only reports). Commit as `Pin the Umbrel image to the 0.15.0 index digest`.
2. **Store updates**: open the update pull request in each store that pins the version; [`deploy/README.md`](deploy/README.md#on-a-release) has the table, and each folder's README the exact steps. The Home Assistant add-on repository follows the release by itself within a day.
3. **Google Play: promote to production** (final releases only). In the Play Console, open **Test and release → Testing → Internal testing**, check the new version code (`major·10000 + minor·100 + patch`) and its notes, install it from the internal track on a phone and open a server. Then **Promote release → Production** as a staged rollout at **20 %**; after a day without new crashes or ANRs in **Android vitals**, raise it to **100 %**. A problem found during the rollout: **Halt rollout**, fix, release a patch. If Play rejects the update, the release of the server is not affected; answer the review from `mobile/android/store/play-review.md`.
4. **F-Droid: check the update.** F-Droid's bot sees the new tag (`UpdateCheckMode: Tags`), builds it from source and publishes the GitHub APK only when its own build matches it. Within a few days the version appears on [f-droid.org/packages/app.opentodo](https://f-droid.org/packages/app.opentodo/). If it does not, look at the app's build log on [monitor.f-droid.org](https://monitor.f-droid.org/builds) ("Unsigned and signed APKs differ" means the build stopped being reproducible): run `scripts/android-repro.sh v<version>` locally, fix the build settings, and release a patch. Changes to the recipe go to `mobile/android/store/fdroid/app.opentodo.yml` first, then to `fdroiddata` as a merge request. The listing F-Droid shows (texts, icon, screenshots, and the release's notes from `fastlane/metadata/android/en-US/changelogs/<versionCode>.txt`) comes from the `fastlane/` folder of the tag it built ([`fastlane/README.md`](fastlane/README.md)), so a listing change appears with the next release.
5. **iPhone: TestFlight and App Store review** (final releases only). In App Store Connect, open **TestFlight**: the new build (version `x.y.z`, build `major·10000 + minor·100 + patch`) appears once Apple has processed it, usually within half an hour; internal testers get it by themselves. Add it to the external group; the first build of a version goes through Beta App Review, with the notes from [`mobile/ios/store/review-notes.md`](mobile/ios/store/review-notes.md). App Store review needs nothing from you: the job submitted the version (its summary says so, or why not). Under **Distribution**, check that version `x.y.z` is **Waiting for Review**. If the build or the submission is missing, read the `ios-testflight` job's log: a build Apple had not processed in time, or a setting App Store Connect asks for (an agreement, App Privacy, the age rating, screenshots, the App Review information), is fixed there once; then run **Actions → iOS TestFlight** again for the tag with **app_store** `submit`. If the log says an earlier version was in review, run it once that version is released, with **app_store** `submit-only` and the **build_number** the log names: the build is already in TestFlight. A release never waits on either review.
6. **Package managers** (final releases only). Read the `packages` run's summary: each check leg says ok, pending (winget and Chocolatey under review), skipped (secrets missing) or failed, naming the channel. A failed channel is repaired by running **Actions → Package managers** again for the tag after the fix. Chocolatey's first version, the first winget pull request and the nixpkgs package (`opentodo-cli`, opened once by hand and then updated by nixpkgs' own bot) need a person.
7. **Review server.** `review.open-todo.app` (Coolify app `open-todo:review`, the `stable` image, not demo mode) is where Apple and Google reviewers sign in with the review account (`mobile/ios/store/review-notes.md`, `mobile/android/store/play-review.md`). Redeploy it after `stable` moved (Coolify → the app → Redeploy) so reviewers see the release, and check `https://review.open-todo.app/api/v1/health` names the new version.
8. **Roadmap** (minor releases). In `ROADMAP.md`, update the short range, the numbers in "Every week" (bugs closed and improvements shipped in the last 30 days, open bugs and how many are older than two weeks, with the date) and "Recently shipped"; move rows of "Not yet placed" in `openspec/roadmap.md` to their area. Run `make docs` ([roadmap-rethink](openspec/changes/roadmap-rethink/)).
