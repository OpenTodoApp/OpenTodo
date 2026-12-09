# Proposal

## Why

`ot` already ships with every release for Linux, macOS and Windows on amd64 and arm64, and `go install` builds it. Neither is how most people install a command-line tool. A person who is not a Go developer has to download the right binary, check its sum, put it on their `PATH` and repeat all of it for every update. `docs/cli.md` says so itself: "There is no Homebrew tap or Scoop bucket yet". Community members ask how a client machine gets `ot`, often assuming it lives on the server.

The fix is distribution, not a new repository. `ot` stays in this repository: it shares the API types and the operation schema with the server, is released at the same version, and is tested against the server in the same commit.

## What Changes

- **One package name everywhere: `opentodo-cli`, installing the command `ot`.** `ot` is too short to be unique across package managers. `opentodo` stays free for the server.
- **Every final release publishes `ot` to the major package managers**, from the binaries and `SHA256SUMS` the GitHub release already has:
  - **macOS and Linux:** a Homebrew tap, `brew install opentodoapp/tap/opentodo-cli`.
  - **Windows:** a Scoop bucket (`scoop install opentodo-cli` after adding the bucket), winget (`winget install OpenTodoApp.OpenTodoCLI`) and Chocolatey (`choco install opentodo-cli`).
  - **Debian and Ubuntu, Fedora, RHEL and openSUSE, Alpine:** `.deb`, `.rpm` and `.apk` packages attached to the GitHub release. A signed APT and RPM repository serves them, so `apt install opentodo-cli` and `dnf install opentodo-cli` work and update with the system.
  - **Arch Linux:** an AUR package, `opentodo-cli-bin`.
  - **Nix:** a package in nixpkgs, `nix profile install nixpkgs#opentodo-cli`. It is submitted once by hand. nixpkgs' update bot follows the releases.
- **Packages carry shell completion.** Homebrew, the Linux packages and the AUR package install the bash, zsh and fish completion that `ot completion` prints, so Tab works without the steps in `docs/cli.md`.
- **Every package installs the exact release binary.** A manifest names the version of the tag and the SHA-256 from the release's `SHA256SUMS`. A package's install fails when the downloaded file does not match.
- **Publishing never holds up a release, and never runs for a candidate.** The publish jobs start after the GitHub release, for final tags only. Each one warns and succeeds when its credential is missing, like the Google Play and TestFlight jobs. A release candidate publishes to no package manager.
- **After publishing, a check installs `ot` from each channel and runs `ot version --json`.** A channel that serves another version or does not install fails that check, naming the channel.
- **Docs:** `docs/cli.md` lists one install line per platform first, with the release assets and `go install` after them. `README.md` gets the short form. `RELEASING.md` names the jobs and their secrets.

Nothing changes in `ot` itself, in the server, in the API or in the operation log. No new environment variable, no **BREAKING** change.

**Out of scope:**
- **homebrew-core.** It needs a formula that builds from source and is accepted by Homebrew's maintainers. That is a follow-up once the tap has run for a few releases.
- **Snap, Flatpak, npm or pip wrappers, and a `curl | sh` install script.** Snap's confinement and Flatpak's model fit a command-line client poorly, and an install script piped to a shell is the pattern the checksums are meant to avoid.
- **A container image of `ot`.**
- **Signing or notarising the macOS and Windows binaries themselves.** Packages install them without the browser's quarantine, so it isn't needed for this change.
- **Packaging the server.** It is distributed as the container image and the templates in `deploy/`.
- **An `ot` command that checks for updates.** That would be a call home: the package manager updates `ot`.
- **The website's Get page.** It lives in the website repository and follows once the channels are live.

ROADMAP.md: none of its rows. The change adds one row (Developers) and closes the gap `docs/cli.md` names.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `cli-client`: a new requirement, **Installation through package managers**: the package name, the channels, the release-binary-and-checksum rule, final releases only, a missing credential never blocking a release, and the install check after publishing.

## Impact

- **CI:** `.github/workflows/ci.yml` gets the `linux-packages` job and a `packages` job after `release` that calls `.github/workflows/packages.yml` (publish jobs in the `release` environment, the install check). `scripts/release/collect-assets.sh` and its test allow the `.deb`, `.rpm` and `.apk` assets.
- **New scripts:** `scripts/release/packages.mjs` writes every manifest from a version and `SHA256SUMS` (Homebrew formula, Scoop manifest, winget manifests, Chocolatey package, PKGBUILD and `.SRCINFO`), with tests. `packaging/nfpm.yaml` describes the Linux packages.
- **New repositories in the OpenTodoApp organisation, holding manifests only:** `homebrew-tap`, `scoop-bucket`, and `packages`, the signed APT and RPM repository served from GitHub Pages.
- **External accounts and secrets, set up by the owner:** a token that may push to the tap, the bucket and `packages`; a signing key for the Linux repository; an AUR account and SSH key; a GitHub account with a fork of `microsoft/winget-pkgs` and its token; a Chocolatey API key.
- **One build-time tool, pinned:** nfpm (MIT) for the Linux packages, run with `go run` at one version. winget goes through the GitHub API alone. Nothing ships in `ot`, the server or the image, so there is no effect on image size, bundle size or runtime memory.
- **Docs:** `docs/cli.md`, `README.md`, `RELEASING.md`.
