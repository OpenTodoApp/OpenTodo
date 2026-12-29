# Design

## Context

`ot` has a signed repository on GitHub Pages (`ot-package-managers` D5), in a Git repository that holds every version ever published. A release of the server adds about 110 MB, and Pages has soft limits of 1 GB and 100 GB a month.

## Decisions

### D1. Cloudflare R2 behind the project's own domain

`open-todo.app` is on Cloudflare already, R2 charges nothing for traffic, and five versions stay within its free storage. The address is the project's, so the storage can change without anyone editing their system. Rejected: a second GitHub Pages site (same limits), and GitHub release assets as the pool (APT needs paths relative to the repository).

The repository also carries `ot`, so one repository is enough on a server. Its files, key and names are those of the Pages one: adding the new repository replaces the old file instead of adding a second.

### D2. One script builds, another moves files

`linux-repo.sh` still turns a directory and a release into a signed repository. `r2-repo.sh` fetches the bucket, runs it, and uploads: packages first, then indexes, then the signed files that name them, and deletes last. APT reads each index by its hash, and the previous one stays for one release, so a client never sees an index that does not match its signature. An interrupted run is repaired by the next, which reads the published index the same way. Packages are served as immutable, everything else is revalidated.

### D3. Nothing is signed because it was there

The bucket's token is worth less than the signing key and must stay so. Before adding anything the script checks the published `InRelease` against the key, `Packages` against `InRelease` and each `.deb` against `Packages`, and each `.rpm` against the key alone. An `.rpm` must also hold the version its name says, so an old one cannot stand in for a new release. A file the index does not name, or outside its place, is dropped. A mismatch stops the run before it signs or uploads.

A published version never changes: publishing a release again keeps the files that are there, so checksums in clients' cached metadata stay true. This also stops `ot`'s repository from signing every old `.rpm` again at each release.

### D4. Checked from outside

`apt-server` installs on Ubuntu, where systemd runs, and asks the running server. `dnf-server` installs in a Fedora container and asks the program for its version. Both skip a release without server packages.

## Risks

- **One key for two repositories.** It lives in the `release` environment already, and a second key would double what must be kept safe.
- **Someone who controls the bucket can serve an older, validly signed state.** Clients keep their newer version; they would miss updates until the nightly check, which compares with the latest release, reports it.
