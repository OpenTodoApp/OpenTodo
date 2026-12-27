# Tasks

`ot`, the server and the web app don't change, so `go test ./...` and `npm test` are only needed where a task touches Go or web code. The release scripts are verified with `node --test scripts/release/*.test.mjs`, which `make deploy-check` runs, and the workflows with `node --test scripts/repo-checks.test.mjs`. A publish job runs only on a final tag, so group 8 records the first real run of each channel.

## 1. Names and owner setup

- [x] 1.1 Check that `opentodo-cli` is free on Homebrew, Scoop's Main and Extras buckets, Chocolatey, the AUR (`opentodo-cli-bin`) and nixpkgs, and `OpenTodoApp.OpenTodoCLI` on winget. Verified by D1 recording each channel (free everywhere; winget is confirmed by its first pull request, task 8.4).
- [ ] 1.2 Owner: create `OpenTodoApp/homebrew-tap`, `OpenTodoApp/scoop-bucket` and `OpenTodoApp/packages` (GitHub Pages on, from `main`), each with a README that points back to this repository. Create the GitHub App installed only on those three repositories with Contents read and write. Verified by the App's installation listing exactly them.
- [ ] 1.3 Owner: create the dedicated OpenPGP signing key, the AUR account, the Chocolatey account, and the GitHub account with a fork of `microsoft/winget-pkgs`. Add the secrets that `RELEASING.md` lists to the `release` environment. Record who holds each account in `RELEASING.md`, and add the key's fingerprint to `docs/cli.md`. Verified by the `packages` run of the next release reporting no channel as skipped.

## 2. Linux packages as release assets (D3)

- [x] 2.1 `packaging/nfpm.yaml`: package `opentodo-cli`, `/usr/bin/ot`, the bash, zsh and fish completion files at each format's standard path, AGPL-3.0-only. Verified locally with `make cli-packages`: six packages built; `dpkg-deb -c` lists exactly the binary and the three completion files, the `.apk` holds the same, and the `.deb` installed with `dpkg -i` runs `ot version --json` and loads its bash completion.
- [x] 2.2 `linux-packages` job in `.github/workflows/ci.yml`, after `cli`, on full runs only (tags, the nightly, by hand), never on pull requests. It builds the six packages with nfpm v2.49.0 through `scripts/release/linux-packages.sh` and uploads them as `opentodo-cli-linux-packages`. Verified by `node --test scripts/repo-checks.test.mjs` (pins, timeouts, no expression in a run step, `release` and `docker` need it); its first run is task 8.1.
- [x] 2.3 `scripts/release/collect-assets.sh` allows the six package names (with a candidate's `~rc` spelling) and fails a release that lacks one; `release`, `docker` and `result` need `linux-packages`. Verified by `node --test scripts/release/collect-assets.test.mjs` (5 tests).
- [x] 2.4 The same job installs the amd64 `.deb` on the runner and the amd64 `.rpm` in Fedora (pinned by digest), runs `ot version --json` and loads the bash completion, before uploading. Verified locally for the `.deb`; the `.rpm` is verified by the job's first run (task 8.1).

## 3. Manifest generator (D2)

- [x] 3.1 `scripts/release/packages.mjs <version> <SHA256SUMS> <out-dir> [--channel <name>]` writes the Homebrew formula, the Scoop manifest, the three winget manifests, the Chocolatey `.nuspec` and install script, and the AUR `PKGBUILD` and `.SRCINFO`. It downloads nothing and refuses a candidate. Verified by `node --test scripts/release/packages.test.mjs` (8 tests): golden files per channel, every URL a release download with its SHA-256, a missing platform, a malformed sum, a candidate and an unknown channel refused.
- [x] 3.2 Syntax checks in the same tests: `ruby -c` on the formula, `bash -n` on the `PKGBUILD`, JSON for Scoop, YAML for winget and XML for the `.nuspec` (Ruby checks skipped with a note when Ruby is missing). The `PKGBUILD`'s `package()` runs against a stand-in binary and installs `ot` and the three completion files. Verified by the same command.

## 4. Publish jobs (D4, D5)

- [x] 4.1 `.github/workflows/packages.yml`, called by a `packages` job in `ci.yml` after `release` for final tags (`secrets: inherit`), by hand, and nightly for the check alone. Its `release` job refuses a candidate and reports which channels have their secrets. Verified by `node --test scripts/repo-checks.test.mjs`.
- [x] 4.2 `homebrew` and `scoop` jobs: download `SHA256SUMS` from the published release, generate their channel, and commit through `scripts/release/publish-repo.sh` with a GitHub App token, or warn without it. Verified by `node --test scripts/release/publish-repo.test.mjs` (one commit, a run again commits nothing, removed files are removed, no token no push) and the repo check (each job reads only its own secrets).
- [x] 4.3 `winget` job: `scripts/release/winget-submit.sh` opens the pull request in `microsoft/winget-pkgs` through the fork of `WINGET_TOKEN`'s account with the GitHub REST API alone, leaving an open one alone. It warns without the token. Verified by the repo check; its first pull request is task 8.4.
- [x] 4.4 `chocolatey` job on a Windows runner: `choco pack` and `choco push`; the install script checks the release's `.exe` with its SHA-256. It warns without `CHOCOLATEY_API_KEY`. Verified by the repo check and the golden files; its first push is task 8.5.
- [x] 4.5 `aur` job: pushes `PKGBUILD` and `.SRCINFO` with `AUR_SSH_KEY` after checking the host's Ed25519 fingerprint against the one aur.archlinux.org publishes. `linux-repo` job: takes the release's `.deb` and `.rpm` only if they match `SHA256SUMS`, then `scripts/release/linux-repo.sh` adds them, keeps the five newest versions, writes the APT indexes and the RPM `repodata`, signs indexes and packages, and publishes `opentodo.asc` and `opentodo.repo`. Verified by `node --test scripts/release/linux-repo.test.mjs` (signatures verify with the published key alone, indexes match the files, 1.6.0 pruned after six releases, no key no output), and locally by `apt-get` installing `ot` from the signed repository over `file://`.
- [x] 4.6 A repo check: the `packages` caller has the final-tag condition, every publish job needs `release`, runs in the `release` environment, warns when skipped and reads only its own secrets, the check runs after every publish job without secrets, and no other workflow reads these secrets. Verified by `node --test scripts/repo-checks.test.mjs` (132 tests).

- [x] 4.7 After the first publish (15 December 2026): the nightly check waited for the `release` environment's approval and, as runs of a workflow wait in one queue, held every later run, the publish of 1.21.1 included. The `release` job now reads no secret and runs outside the environment; each publish job reports whether it had its secrets, and a run without publishing takes the channels from the repository variable `PACKAGE_CHANNELS`. The Fedora container gives its files back, so the `linux-repo` job can clean up, and the APT and DNF checks wait until GitHub Pages serves the new version. Verified by `node --test scripts/repo-checks.test.mjs scripts/release/linux-repo.test.mjs` and by the next run.

## 5. Install check (D7)

- [x] 5.1 The `check` job of `packages.yml`: one leg per channel (macOS Homebrew; Windows Scoop, winget and Chocolatey; APT on Ubuntu; DNF in Fedora; the AUR with `makepkg` in Arch Linux, both pinned by digest), each installing as `docs/cli.md` says and comparing `ot version --json` with the release. Verified by the repo check; its first run is task 8.1.
- [x] 5.2 `scripts/release/packages-check.mjs`: ok, failed naming the channel, pending for winget and Chocolatey for three days, skipped without credentials. Verified by `node --test scripts/release/packages-check.test.mjs` (7 tests: day 1 pending, day 4 failure, skipped, the command's exit codes).

## 6. nixpkgs (D6)

- [ ] 6.1 Open the nixpkgs pull request for `opentodo-cli` (`buildGoModule`, `subPackages = [ "cmd/ot" ]`, completion with `installShellCompletion`, the agreed maintainer), then add the Nix line to `docs/cli.md`. Verified by the merged pull request and `nix run nixpkgs#opentodo-cli -- version --json` reporting the release.

## 7. Docs and changelog

- [x] 7.1 `docs/cli.md` Install: one line per channel, the APT and DNF setup with `signed-by`, openSUSE and Alpine, the release assets and `go install`, and what to do while a release has not reached a channel yet. "There is no Homebrew tap or Scoop bucket yet" is gone. The key's fingerprint follows with task 1.3. Verified by `make docs` and `make docs-check`.
- [x] 7.2 `README.md` install line for `ot`. `RELEASING.md`: the `packages` job, each secret, running it again by hand, and an after-release step. Verified by `make docs-check`.
- [x] 7.3 A row for `ot-package-managers` in `ROADMAP.md` (Now), `make docs`, and the fragment `changelog.d/Added/ot-package-managers.md`. Verified by `make docs-check` and the changelog check in `node --test scripts/repo-checks.test.mjs`.
- [ ] 7.4 Run `make check` before ticking the last box of this change. Verified by it passing.

## 8. The first release with the channels

- [ ] 8.1 The `linux-packages` job and the `packages` check pass on the first full run after merge (a nightly or a run by hand), including the `.rpm` in Fedora.
- [ ] 8.2 With tasks 1.2 and 1.3 done, the next final release publishes to Homebrew, Scoop, the APT and RPM repository and the AUR, and their check legs pass.
- [ ] 8.3 `apt install opentodo-cli` and `dnf install opentodo-cli` work on a real Debian and Fedora machine following `docs/cli.md`, with signature checking on.
- [ ] 8.4 The first winget pull request is validated and merged by Microsoft, confirming `OpenTodoApp.OpenTodoCLI`.
- [ ] 8.5 Chocolatey's moderators approve the first version; the check leg turns from pending to ok.
