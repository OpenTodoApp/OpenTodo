# Tasks

- [x] 1.1 `linux-repo.sh` takes several packages, checks what is published and never signs an `.rpm` twice. Verified by `node --test scripts/release/linux-repo.test.mjs`.
- [x] 1.2 `r2-repo.sh`. Verified against a local S3 server: two releases published, installed and upgraded with `apt` on Debian 13 and `dnf` on AlmaLinux 9 with signature checks on, a changed `.deb`, an unsigned `.rpm` and an old one under a new name refused.
- [x] 1.3 The `server-repo` job and the check legs `apt-server` and `dnf-server` in `packages.yml`, `RELEASING.md`. Verified by `node --test scripts/repo-checks.test.mjs scripts/release/packages-check.test.mjs`.
- [ ] 2.1 The bucket, its domain and the three secrets exist (owner).
- [ ] 2.2 The guide, the handbook and the changelog. Verified by `make docs` and `make docs-check`.
- [ ] 2.3 The first release is served, and both check legs pass. `server-repo` is in `PACKAGE_CHANNELS`.
