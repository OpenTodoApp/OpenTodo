# Tasks

## 1. The one yes

- [x] 1.1 `scripts/release/check-release-request.sh` with its test (`node --test scripts/release/check-release-request.test.mjs`): new version, commit on main, changelog section, malformed input refused
- [x] 1.2 `.github/workflows/release.yml`: check, approval in `release-approval`, check again, tag with the App (repository checks: `node --test scripts/repo-checks.test.mjs`)
- [ ] 1.3 @person Create the OpenTodo Release app and `release-approval`, change the "release tags" ruleset (RELEASING.md, One-time setup). Expect: the Actions → Release run of the next version waits for your approval, then the tag appears and its run starts.

## 2. No second approval

- [x] 2.1 `ci.yml` refuses a tag's run that is not its push (repository checks)
- [x] 2.2 `approve` job in `ios-testflight.yml`, `ios-register-ids.yml`, `packages.yml` (repository checks; zizmor and actionlint clean)
- [ ] 2.3 @person Remove the reviewer from `release`; restrict `release`, `signing`, `web-signing` to `main` and `v*` tags. Expect: the next release reaches TestFlight and the stores without a second approval.

## 3. Google Play production

- [x] 3.1 `play-upload.mjs` releases to production in a second edit, warns on a refusal (`node --test scripts/release/play-upload.test.mjs`)
- [ ] 3.2 @person Give the Play service account "Release to production". Expect: the next version shows in production in the Play Console without promoting it.

## 4. Docs

- [x] 4.1 `RELEASING.md`: the Release workflow, the one-time setup, Play and the approvals that no longer exist
- [x] 4.2 Changelog fragment
- [ ] 4.3 First release through it, then archive
