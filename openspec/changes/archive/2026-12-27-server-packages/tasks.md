# Tasks

- [x] 1.1 The unit, settings file, scriptlets and nfpm configuration in `packaging/server/`, built by `scripts/release/server-packages.sh` and `make server-packages`. Verified by building all four packages.
- [x] 1.2 `scripts/release/server-package-test.sh`. Verified by passing with the `.deb` on Debian 13 and the `.rpm` on AlmaLinux 9, from the released 1.31.0 to a build of this change.
- [x] 2.1 The Homebrew formula in `scripts/release/packages.mjs`. Verified by `node --test scripts/release/packages.test.mjs`, and by installing 1.29.0, changing the settings, upgrading to 1.31.0 and uninstalling with Homebrew on Linux.
- [x] 2.2 The release collects and requires the four packages. Verified by `node --test scripts/release/collect-assets.test.mjs`.
- [x] 2.3 `ci.yml` builds and tests the packages; `packages.yml` publishes the formula and checks it on macOS. Verified by `node --test scripts/repo-checks.test.mjs scripts/release/packages-check.test.mjs` and a full run started by hand. The macOS check first runs with the next final release.
- [x] 3.1 The guide page, the handbook, `README.md`, `RELEASING.md` and the changelog. Verified by `make docs` and `make docs-check`.
- [x] 3.2 The checks of `make check` that this change touches pass locally (`ci-checks`, `docs-check`); the Go, web and extension tests run in CI.
