## ADDED Requirements

### Requirement: Installation through package managers
The command-line client SHALL be installable and updatable with one command from the major package managers of each platform it is released for, under one package name, `opentodo-cli`, that installs the command `ot`:
- Homebrew on macOS and Linux, from the project's tap (`opentodoapp/tap/opentodo-cli`);
- on Windows, Scoop from the project's bucket, winget (`OpenTodoApp.OpenTodoCLI`) and Chocolatey;
- APT on Debian and Ubuntu and DNF or Zypper on RPM distributions, from the project's signed package repository, with the `.deb`, `.rpm` and `.apk` packages also attached to the GitHub release;
- the Arch User Repository (`opentodo-cli-bin`) and nixpkgs.

Every final release (a tag `vX.Y.Z` without a suffix) SHALL publish that version to every channel the project controls (the tap, the bucket, winget, Chocolatey, the package repository and the AUR); nixpkgs SHALL follow the releases through its own update process. A package SHALL install the release's own binary for the machine's platform and SHALL check it against the SHA-256 listed in that release's `SHA256SUMS`, so a binary that does not match is never installed. Homebrew, the Linux packages and the AUR package SHALL install the bash, zsh and fish completion that `ot completion` prints. A release candidate SHALL publish to no package manager.

Publishing SHALL start only after the GitHub release is published and SHALL never hold it up or change it. A channel whose credential is not configured SHALL be skipped with a warning naming the channel, and the run SHALL succeed. After publishing, a check SHALL install `ot` from every channel the project controls and SHALL fail, naming the channel, when one does not install or reports a version other than the release's. winget and Chocolatey review each new version before serving it, so for them a missing new version SHALL be reported as pending, not as a failure, for up to three days after the release, and SHALL fail the check after that. Installing or updating through a package manager SHALL change nothing on the server and SHALL keep the client's configuration file and profiles. `ot` SHALL NOT check for updates itself.

The client holds no task data, so installing it has no offline or convergence behaviour of its own: the online-only client and its convergence rules apply unchanged.

#### Scenario: Install on a Mac
- **WHEN** a person runs `brew install opentodoapp/tap/opentodo-cli` after release 1.16.0 is published
- **THEN** `ot version --json` reports 1.16.0, and Tab after `ot ` in zsh offers the commands without any further setup

#### Scenario: Install on Windows
- **WHEN** a person runs `winget install OpenTodoApp.OpenTodoCLI`, or `scoop install opentodo-cli` after adding the project's bucket, or `choco install opentodo-cli`
- **THEN** `ot` runs from a new terminal and reports the latest final release

#### Scenario: Install and update on Debian
- **WHEN** a person adds the project's APT repository with its signing key, runs `apt install opentodo-cli`, and a later release is published
- **THEN** `ot` is installed, and the next `apt upgrade` installs the later release's `ot`

#### Scenario: A package that does not match the release
- **WHEN** the file a package downloads differs from the binary whose SHA-256 is listed in the release's `SHA256SUMS`
- **THEN** the package manager refuses to install it and the previously installed `ot`, if any, stays in place

#### Scenario: A release candidate
- **WHEN** the tag `v1.16.0-rc.1` is pushed and the GitHub release is published as a pre-release
- **THEN** no package manager receives 1.16.0-rc.1, and every channel still serves the last final release

#### Scenario: A missing credential
- **WHEN** a final release is published and the Chocolatey key is not configured
- **THEN** the Chocolatey step warns that Chocolatey was skipped, every other channel is published, and the GitHub release is unchanged

#### Scenario: A channel serves the wrong version
- **WHEN** the check after publishing 1.16.0 installs `ot` from the tap and it reports 1.15.0
- **THEN** the check fails and names Homebrew as the channel

#### Scenario: A reviewed channel is still in review
- **WHEN** the check runs one day after 1.16.0 was published and winget still serves 1.15.0
- **THEN** the check reports winget as pending and does not fail; three days after the release it fails if winget still serves 1.15.0

#### Scenario: Configuration survives an update
- **WHEN** a person with two profiles in their configuration file updates `ot` through their package manager
- **THEN** both profiles and the default profile are unchanged, and `ot today` works without signing in again
