# Tasks

`ot`, the server and the web app don't change, so `go test ./...` and `npm test` are only needed where a task touches Go or web code. The release scripts are verified with `node --test scripts/release/*.test.mjs`, which is part of `make deploy-check`. The publish jobs run only on a final tag, so they are verified on the first release after each step lands (design, Migration Plan).

## 1. Names and owner setup

- [ ] 1.1 Check that `opentodo-cli` is free on Homebrew (core and taps), Scoop's main and extras buckets, winget, Chocolatey, the AUR and nixpkgs, and `OpenTodoApp.OpenTodoCLI` on winget. Record the result in design D1. Where a name is taken, amend D1 and the spec before group 3. Verified by D1 listing each channel with "free" or its exception, and by `openspec validate ot-package-managers --strict`.
- [ ] 1.2 Owner: create `OpenTodoApp/homebrew-tap`, `OpenTodoApp/scoop-bucket` and `OpenTodoApp/packages` (with GitHub Pages on), each with a README that points back to this repository. Create the GitHub App installed only on those three repositories with contents write. Verified by the three repositories existing and the App's installation listing exactly them.
- [ ] 1.3 Owner: create the dedicated OpenPGP signing key, plus the AUR, Chocolatey and winget-fork accounts. Add the secrets of design D4 to the `release` environment. Record in `RELEASING.md` who holds each account and how to hand it over. Verified by the `release` environment listing the secrets, and by the `RELEASING.md` section.

## 2. Linux packages as release assets (D3)

- [ ] 2.1 `packaging/nfpm.yaml`: package `opentodo-cli`, `/usr/bin/ot`, the bash, zsh and fish completion files at each format's standard path, AGPL-3.0, the project URL. Verified by running nfpm with it locally for `deb`, `rpm` and `apk` on linux/amd64, and by `dpkg-deb -c` and `rpm -qlp` listing exactly the binary and the three completion files.
- [ ] 2.2 `linux-packages` job in `.github/workflows/ci.yml`, after `cli`, not on pull requests. It generates the completion files once with the linux/amd64 `ot`, builds the six packages with nfpm pinned by version and checksum, and uploads them as an artifact. Verified by a nightly or manual run producing `opentodo-cli_<v>_amd64.deb`, `opentodo-cli_<v>_arm64.deb`, the two `.rpm` and the two `.apk` files.
- [ ] 2.3 `scripts/release/collect-assets.sh` allows the six package names, and `release` needs `linux-packages`. Extend `collect-assets.test.mjs`: the packages are collected and listed in `SHA256SUMS`, and a package with another name is left out. Verified by `node --test scripts/release/collect-assets.test.mjs`.
- [ ] 2.4 A test job installs the amd64 `.deb` in a Debian container and the `.rpm` in a Fedora container, then runs `ot version --json` and `bash -c 'source /usr/share/bash-completion/completions/ot'`. Verified by the job passing on a nightly run.

## 3. Manifest generator (D2)

- [ ] 3.1 `scripts/release/packages.mjs <version> <SHA256SUMS> <out-dir> [--channel <name>]` writes the Homebrew formula, the Scoop manifest, the three winget manifests, the Chocolatey `.nuspec` and `chocolateyinstall.ps1`, and the AUR `PKGBUILD` and `.SRCINFO`. It downloads nothing and refuses a version with a suffix. Verified by `node --test scripts/release/packages.test.mjs` with a fixture `SHA256SUMS` and golden files per channel, plus cases that fail: a missing platform, a malformed sum, and a candidate version.
- [ ] 3.2 Syntax checks of the generated files in the same test: `ruby -c` on the formula (skipped with a note when Ruby is missing), `bash -n` on the `PKGBUILD`, JSON parse of the Scoop manifest, YAML parse of the winget manifests, and XML parse of the `.nuspec`. Verified by `node --test scripts/release/packages.test.mjs`.

## 4. Publish jobs (D4, D5)

- [ ] 4.1 `publish-homebrew` and `publish-scoop`: `needs: [release]`, `environment: release`, final tags only. Each downloads `SHA256SUMS` from the published release, generates its channel and commits it to the tap or bucket with a token from the GitHub App. Without the App's secrets, it warns and exits 0. Verified on the first final release: the tap and bucket have a commit for that version, and `brew install opentodoapp/tap/opentodo-cli` and `scoop install opentodo-cli` install it.
- [ ] 4.2 `publish-aur`: pushes `PKGBUILD` and `.SRCINFO` to `opentodo-cli-bin` with `AUR_SSH_KEY`, the AUR host key pinned in the workflow. It warns without the key. Verified on the first final release by the AUR page showing the version.
- [ ] 4.3 `publish-winget`: komac pinned by version and checksum, submitting the portable installers to `microsoft/winget-pkgs` through the fork. It warns without `WINGET_TOKEN`. Verified by the pull request opened in `microsoft/winget-pkgs` for the version.
- [ ] 4.4 `publish-chocolatey`: `choco pack` and `choco push` in the pinned `chocolatey/choco` container. The install script checks the release's `.exe` with its SHA-256. It warns without `CHOCOLATEY_API_KEY`. Verified by the version appearing on the package's Chocolatey page, in moderation or approved.
- [ ] 4.5 `publish-linux-repo`: downloads the release's `.deb` and `.rpm` and checks them against `SHA256SUMS`. It adds them to `OpenTodoApp/packages`, keeps the five newest versions, regenerates the APT indexes (`Release`, `InRelease`) and the RPM `repodata`, signs indexes and packages with `PACKAGES_SIGNING_KEY`, and publishes `opentodo.asc`. It warns without the key or the App. Verified on the first final release by `apt install opentodo-cli` in a Debian container and `dnf install opentodo-cli` in a Fedora container, following the docs' setup lines, with signature checking on.
- [ ] 4.6 A workflow test checks that the six publish jobs need `release`, run in the `release` environment and carry the final-tag condition, so a candidate never publishes (cli-client "A release candidate"), in the same style as the existing workflow checks. Verified by the test failing when one job loses the condition.

## 5. Install check (D7)

- [ ] 5.1 `.github/workflows/packages-check.yml`: one leg per channel the project controls (macOS Homebrew; Windows Scoop, winget and Chocolatey; Debian APT; Fedora DNF; Arch AUR with `makepkg -si` as an unprivileged user). Each leg installs as `docs/cli.md` says and compares `ot version --json` with the expected version. It runs after the publish jobs on final tags and nightly against the latest final release. Verified by a manual run against the latest release passing, and by a run with a wrong expected version failing and naming each channel.
- [ ] 5.2 winget and Chocolatey report `pending` while the release is less than three days old and fail after that. A channel skipped for a missing credential reports `skipped`. Verified by unit tests of the leg's result logic (`node --test scripts/release/packages-check.test.mjs`) covering day 1 pending, day 4 failure and skipped.

## 6. nixpkgs (D6)

- [ ] 6.1 Open the nixpkgs pull request for `opentodo-cli` (`buildGoModule`, `subPackages = [ "cmd/ot" ]`, completion installed with `installShellCompletion`, the agreed maintainer). Verified by the merged pull request and `nix run nixpkgs#opentodo-cli -- version --json` reporting the release.

## 7. Docs and changelog

- [ ] 7.1 `docs/cli.md` Install: one line per platform for each channel that `packages-check` passes, then the release assets and `go install`. Add the APT and DNF setup with `signed-by`, the key fingerprint, and a note that winget and Chocolatey can lag a few days. Replace "There is no Homebrew tap or Scoop bucket yet". Verified by `make docs` and `make docs-check`.
- [ ] 7.2 `README.md` short install lines for `ot`. `RELEASING.md`: the publish jobs, their secrets, the accounts and their holders, signing key rotation, and re-running a job to repair a channel. Verified by `make docs-check` and by a review of `RELEASING.md` against design D4 and D5.
- [ ] 7.3 Add a row for `ot-package-managers` in `ROADMAP.md` (Developers) and run `make docs`. Add the changelog fragment `changelog.d/Added/ot-package-managers.md`. Verified by `make docs-check` and `make changelog-check` (or the fragment check `make check` runs).
- [ ] 7.4 Run `make check` before ticking the last box. Verified by it passing.
