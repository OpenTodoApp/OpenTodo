# Design

## Context

The `cli` job in `.github/workflows/ci.yml` cross-compiles `ot` for six platforms (`ot-<os>-<arch>[.exe]`). On a tag, the `release` job collects those binaries with `scripts/release/collect-assets.sh`, writes `SHA256SUMS`, attests build provenance for every asset and publishes the GitHub release. The jobs after it, `play` and `ios-testflight`, show the pattern this change follows: they run in the `release` environment, only for final tags, and warn and succeed without their secrets.

`ot` is a static Go binary with no runtime dependency and no data of its own except its configuration file (`~/.config/opentodo/config.json` or the platform's equivalent). Its completion scripts are thin wrappers that call `ot __complete`, so a script is the same on every architecture.

## Goals / Non-Goals

**Goals:**
- One command to install, one to update, on every platform `ot` is released for.
- The release stays the single source of truth. Every package points at, or contains, the release's binary and is checked against its `SHA256SUMS`.
- No step a person has to repeat for each release once the channels are set up.

**Non-Goals:**
- Building `ot` from source inside any package manager we control. nixpkgs is the only one that builds from source, and it does so on its own infrastructure.
- Changing how `ot` is built, versioned or tested.

## Decisions

### D1. One name: `opentodo-cli`, installing `ot`

`ot` is two letters, and several managers already hold short names like that, or reserve them. `opentodo-cli` says what it is, sorts next to a future `opentodo` package for the server, and is the same everywhere a person might search. Where an identifier has its own format, it follows that format: winget `OpenTodoApp.OpenTodoCLI`, AUR `opentodo-cli-bin` (the `-bin` suffix is the AUR rule for prebuilt binaries).

Alternative: `ot` everywhere. It's shorter to type once, but it's ambiguous in search results, and on some channels it may already be taken. Rejected.

Checked on 2026-12-06 (task 1.1): `opentodo-cli` is free on Homebrew (no formula), Scoop's Main and Extras buckets, Chocolatey (no package with that id), nixpkgs (no `pkgs/by-name/op/opentodo-cli`) and the AUR (`opentodo-cli-bin`; the only similar name is the unrelated `opentodolist`). For winget, the `OpenTodoApp` publisher folder could not be listed from the session that checked; the first pull request (task 4.3) confirms `OpenTodoApp.OpenTodoCLI`, and validation there refuses a taken identifier.

### D2. One generator for every manifest

`scripts/release/packages.mjs <version> <SHA256SUMS> <out-dir>` writes all the manifests from the version and the sums:
- the Homebrew formula;
- the Scoop manifest;
- the winget manifests (version, installer and locale);
- the Chocolatey `.nuspec` and install script;
- the AUR `PKGBUILD` and `.SRCINFO`.

Each manifest names the release's download URLs and their SHA-256 values. The script never downloads anything and never pushes anything. Publishing is separate (D4). Its tests read a fixture `SHA256SUMS`, compare the output with golden files, and fail on a missing platform or a malformed sum. A pull request that touches the script runs them like any other `node --test` file.

Alternative: GoReleaser, which does most of this in one tool. It would take over the build and the release that the `cli`, `release` and provenance jobs already do and that the spec `Gated and verifiable releases` constrains, and it would add a second way of naming assets. Rejected. A small generator keeps the existing pipeline as it is.

### D3. Linux packages are release assets, built before the release

A new job, `linux-packages`, runs after `cli`. It uses nfpm (pinned, build-time only) and `packaging/nfpm.yaml` to wrap the linux/amd64 and linux/arm64 binaries in:
- `opentodo-cli_<version>-1_<amd64|arm64>.deb`;
- `opentodo-cli-<version>-1.<x86_64|aarch64>.rpm`;
- `opentodo-cli_<version>-r1_<x86_64|aarch64>.apk`.

These are the names nfpm gives them; a candidate's version is spelled the way each format writes a pre-release (`1.16.0~rc.1`). `scripts/release/linux-packages.sh` builds them for `make cli-packages` and the job alike.

Each package installs `/usr/bin/ot` and the three completion files, generated once with `ot completion` from the linux/amd64 binary. `collect-assets.sh` allows these names, so they get into `SHA256SUMS` and the provenance attestation like every other asset.

The job runs on `main`, the nightly and tags, so a packaging break shows up before a tag. It doesn't run on pull requests, the same as `cli` (ci-pr-shorter-chain).

### D4. Publishing: one job per channel, after `release`

The jobs live in a reusable workflow, `.github/workflows/packages.yml`, which `ci.yml` calls as one job, `packages`, after `release` (the way it calls `ios-testflight.yml`). The same workflow runs by hand (publish a tag again, or only check it) and every night (only check). A first job, `release`, resolves the tag, refuses a candidate, and reports which channels have their secrets, as booleans and never as values.

Each channel has its own job:
- `publish-homebrew`
- `publish-scoop`
- `publish-winget`
- `publish-chocolatey`
- `publish-aur`
- `publish-linux-repo`

The jobs share these rules:
- **Order and environment:** `needs: [release]` (the workflow's own first job), `environment: release`. The caller in `ci.yml` has the same condition as `play`: final tags only, no `-` in the tag.
- **Input:** each job downloads the release's `SHA256SUMS` from the published release, not from the artifacts, so it publishes exactly what people can download. It then runs the generator for its own channel.
- **Missing credential:** a job without its credential prints `::warning::<channel> skipped: <SECRET> is not set` and exits 0.
- **Failure:** a failed push fails that job and makes the run red, but the release is already published and nothing undoes it. Separate jobs mean one broken channel doesn't hide the others.

What each job does:
- **Homebrew and Scoop.** They commit the formula or manifest to `OpenTodoApp/homebrew-tap` and `OpenTodoApp/scoop-bucket` through `scripts/release/publish-repo.sh`, which clones, runs a command in the clone, and commits and pushes only what changed. Both repositories hold manifests only, and their README points back here. The formula installs the prebuilt binary for the machine's OS and architecture and generates completion with `generate_completions_from_executable`.
- **winget.** The job opens a pull request to `microsoft/winget-pkgs` with the GitHub REST API alone (`scripts/release/winget-submit.sh`): it syncs the fork of the account that owns `WINGET_TOKEN`, makes a branch from upstream's `master`, writes the three manifests and opens the pull request, or leaves an open one alone. The installer type is `portable`, pointing at the release's `.exe` files. Microsoft's bots validate and merge the pull request. This replaces komac, planned first: no third-party tool, and nothing to pin.
- **Chocolatey.** The job runs on a Windows runner, where Chocolatey is installed, and runs `choco pack` and `choco push` (no container). The install script downloads the release's `.exe` and checks it with `Get-ChocolateyWebFile -Checksum`. The first version goes through Chocolatey's moderation by hand. Later versions are usually approved automatically once the package is trusted.
- **AUR.** The job pushes `PKGBUILD` and `.SRCINFO` to `ssh://aur@aur.archlinux.org/opentodo-cli-bin.git` with a dedicated SSH key, after checking that the host presents the Ed25519 key whose fingerprint aur.archlinux.org publishes. `package()` installs the binary for `x86_64` or `aarch64` and runs it once to write the completion files.
- **Linux repository (D5).**

Credentials, all in the `release` environment:
- **`PACKAGES_APP_ID` and `PACKAGES_APP_KEY`:** a GitHub App installed only on `homebrew-tap`, `scoop-bucket` and `packages`, with contents write. That's preferred over a personal token: it isn't tied to a person and it can't reach this repository.
- **`WINGET_TOKEN`:** a token of the fork's account, scoped to public repositories.
- **`CHOCOLATEY_API_KEY`.**
- **`AUR_SSH_KEY`.**
- **`PACKAGES_SIGNING_KEY` and `PACKAGES_SIGNING_PASSPHRASE`:** the OpenPGP key for D5.

### D5. A signed APT and RPM repository on GitHub Pages

`OpenTodoApp/packages` serves a static repository from GitHub Pages:
- **APT:** a `dists/stable` suite with `main` for amd64 and arm64. `Release` and `InRelease` are signed. The script writes the indexes itself from `dpkg-deb -f`, so it needs no `apt-ftparchive` or `reprepro`.
- **RPM:** `rpm/x86_64` and `rpm/aarch64`, each with `repodata` from `createrepo_c` and a signed `repomd.xml`, and the packages signed with `rpmsign`. These steps run in Fedora (pinned by digest), since the Ubuntu runner has neither tool.
- **Signing key:** a dedicated OpenPGP key, used for nothing else. Its public key is at `https://opentodoapp.github.io/packages/opentodo.asc`, and its fingerprint is in `docs/cli.md`. The documented APT setup uses `signed-by` with a keyring under `/etc/apt/keyrings`, never `apt-key`.

`publish-linux-repo` adds the release's `.deb` and `.rpm` (from the release, checked against `SHA256SUMS`), keeps the five newest versions so the site stays far below the Pages size limit, regenerates the indexes and signs them. Alpine has no repository in this change. The `.apk` is a release asset for `apk add --allow-untrusted` or a local repository.

Alternatives:
- **Cloudsmith or packagecloud:** a third-party host with an account, quotas and terms. Rejected, because the project avoids depending on services it doesn't control when a static site does the job.
- **A Launchpad PPA or the openSUSE Build Service:** both build from source packages, which for Go means vendoring every dependency and maintaining Debian and RPM packaging rules. Rejected as more work than the binaries justify.

### D6. nixpkgs by hand, updated by its bot

nixpkgs builds `opentodo-cli` from source with `buildGoModule`, at `subPackages = [ "cmd/ot" ]`, with the owner, or someone they name, as maintainer. The first pull request is opened by hand. After that, nixpkgs' update bot (r-ryantm) proposes each new release, and a maintainer merges it.

A `flake.nix` in this repository would also work, but it needs its `vendorHash` updated on every dependency change and Nix in CI. Rejected for now. nixpkgs gives the one-line install without either.

### D7. The install check

The `check` job of `packages.yml` has a matrix with one leg per channel:
- **Homebrew:** a macOS runner.
- **Scoop, winget and Chocolatey:** Windows runners.
- **APT:** a Debian container.
- **DNF:** a Fedora container.
- **AUR:** an Arch Linux container, which runs `makepkg -si` as an unprivileged user.

Each leg installs `opentodo-cli` the way `docs/cli.md` says and compares `ot version --json` with the expected version.

The workflow runs at two points:
- **Release:** after the publish jobs, with the tag's version, even when a publish job failed or was skipped.
- **Nightly:** with the latest final release from the GitHub API.

winget and Chocolatey publish a new version only after review. For those two legs the check reports `pending` while the latest release is less than three days old and fails after that, as the spec says. A skipped channel (D4, credential missing) is reported as skipped, not failed.

## Data model impact

None. No entity, field, operation or route changes.

## Size and runtime

None. nfpm runs only in CI and `make cli-packages`. `ot`, the server binary, the container image and the web bundle are unchanged.

## Interface budget

No screen changes.

## Risks / Trade-offs

- **A name is taken on some channel by the time we publish** → Before any job is written, check `opentodo-cli` on Homebrew, Scoop's main bucket, winget, Chocolatey, the AUR and nixpkgs (task 1.1). If one is taken, record that channel's exception in D1 and the spec before going on.
- **Accounts tied to one person (AUR, Chocolatey, the winget fork, the nixpkgs maintainer)** → `RELEASING.md` lists each account, who holds it and how to hand it over. The GitHub App and the signing key belong to the organisation.
- **The signing key leaks or is lost** → Rotation is documented: a new key, published next to the old one for one release, then the old one is removed. The key never leaves the `release` environment.
- **Moderated channels lag** → The check gives them three days (D7). The docs say a new version can reach winget and Chocolatey a few days after the release.
- **A third party changes its tooling or rules** (the AUR, winget's validation, Chocolatey's moderation, the runner images) → nfpm and the Fedora and Arch images are pinned. A failure affects one job and one channel, never the release, and the nightly check names it.
- **The Scoop leg of the check installs Scoop with its own installer, unpinned** → that leg holds no secret and only reads; it checks the channel the way a person installs it.
- **Unsigned Windows binaries trigger SmartScreen** → Installs through winget, Scoop and Chocolatey don't go through the browser's download path, so SmartScreen doesn't prompt there. Signing the binaries stays out of scope.

## Migration Plan

1. Land the generator, `packaging/nfpm.yaml`, the `linux-packages` job and the asset names. The next release ships `.deb`, `.rpm` and `.apk` assets and publishes nowhere else yet.
2. The owner creates `homebrew-tap`, `scoop-bucket` and `packages`, the GitHub App, the signing key and the external accounts, and adds the secrets to the `release` environment.
3. Land the publish jobs and `packages-check`. On the next final release, each channel with a credential publishes. The first winget and Chocolatey submissions and the nixpkgs pull request are reviewed by their maintainers.
4. Once `packages-check` passes for a channel, `docs/cli.md` and `README.md` list it. A channel isn't documented before it works.

Rollback: removing a secret turns its job into a warning. A wrong version is fixed by publishing the right manifest again. Every job writes the whole manifest, so re-running it repairs a channel.

## Open Questions

- **The Linux repository's address.** It starts at `opentodoapp.github.io/packages`. A custom domain such as `packages.open-todo.app` can be added later without changing packages that are already installed, as long as the Pages address keeps redirecting.
- **Who holds the AUR, Chocolatey and winget-fork accounts, and who maintains nixpkgs.** This is for the owner to settle before step 3.
