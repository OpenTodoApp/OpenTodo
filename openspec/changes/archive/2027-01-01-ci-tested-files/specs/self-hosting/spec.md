## MODIFIED Requirements

### Requirement: Tiered CI
CI SHALL run in tiers. The path tier SHALL run the repository checks and, when a change touches code, the web, server and image checks and one server binary; the browser layout and end-to-end checks in one engine at every width when it changes the web app, the server or their scripts; the workbench accessibility and visual checks and the accessibility gate on real screens when it changes the web app's sources or the workbench; the Android, iOS, extension and skill jobs only when their own files change; and a change to the docs alone SHALL run the repository checks and the docs website check, and outside pull requests the site bundle. A change to the CI workflow or its path filter SHALL turn on every job of the path tier (on a pull request or a push to the default branch, every job of their fast tier; the queue runs the rest). The merge queue SHALL run the whole path tier for what the queued change adds, and its result SHALL be the check that lets a change reach the default branch. A pull request, draft or not, SHALL run the path tier without the browser layout and end-to-end, workbench accessibility, real-screen accessibility, Android, iOS, binary and site bundle jobs, which the merge queue runs before the change lands; a pull request that changes the web app's sources or the workbench SHALL run the workbench visual check on the stories whose files import, directly or through others, a file it changes, on every story when it changes what all of them share (the styles, the workbench, its checks or a dependency), and SHALL fail when a story differs from its baseline; every other run of the visual check SHALL compare every story. The static checks of the Go code SHALL run beside the server tests, and only when the change touches Go or how it is built. A push to the default branch SHALL run the path tier for what it changed since the commit before, without the browser layout and end-to-end, workbench, real-screen accessibility, Android and iOS jobs, which the merge queue ran on the same tree; the image, its publishing and the CI result SHALL still run on it. A run by hand with a base SHALL run the jobs of the path tier that a pull request leaves out, and SHALL NOT report under the name of the required check unless it was asked to run the whole path tier. A change that only adds or changes visual baselines SHALL run, of the code jobs, only the workbench checks, and in a run by hand one that only removes them none. A release tag, the scheduled runs of the default branch, several a day, and a run by hand without a base SHALL run every job and every engine, width, language and platform, except tests that passed on the same files ("Tests are not repeated on the same files"), and a release SHALL publish only after all of them succeeded; a job skipped by a tier SHALL never be the reason a pull request or a queued change fails. The CI result SHALL fail when any other job it waits for ended in anything but success, also when GitHub never gave it a runner.

#### Scenario: A server-only pull request
- **WHEN** a pull request changes only `internal/sync`
- **THEN** CI on the pull request runs the checks, web, server and image, and skips the binary, layout and end-to-end, workbench, accessibility, Android, iOS, extension and skill jobs

#### Scenario: The queue runs the heavy jobs
- **WHEN** that pull request enters the merge queue
- **THEN** the queue's run also runs the single Chromium layout and end-to-end job and the linux/amd64 binary, and the change reaches the default branch only if every job of that run passed

#### Scenario: A pull request changes how a story looks
- **WHEN** a pull request changes `web/src` so that a workbench screenshot differs, and does not carry the new baseline
- **THEN** the visual check on the pull request fails, its CI result fails, and the failed run carries the report with the new screenshots

#### Scenario: A failure only the queue finds
- **WHEN** a pull request changes `web/src` so that a workbench story has a serious accessibility violation, and enters the merge queue
- **THEN** the queue's workbench accessibility check fails and the change does not reach the default branch

#### Scenario: The push after a queue merge
- **WHEN** a change that touches `web/src` lands on the default branch through the merge queue
- **THEN** the push run runs the checks, image and one binary, and the web and server tests unless they passed on the same files, publishes the image when they pass, reports the CI result, and skips the layout, workbench, accessibility and phone jobs the queue already ran

#### Scenario: A docs-only pull request
- **WHEN** a pull request changes only files under `docs/`
- **THEN** CI runs the repository checks (including the docs check) and the docs website check, and nothing else

#### Scenario: The push runs everything
- **WHEN** a release tag is pushed on files no full run tested
- **THEN** the run runs every layout leg (Chromium and WebKit at each width, German and French), all six binaries and the workbench checks, and the image is published only if every one of them passed

#### Scenario: The heavy jobs before merging
- **WHEN** someone starts CI by hand on a branch with `base: main` while its pull request's tests fail
- **THEN** the run runs the layout, end-to-end, accessibility, binary and phone jobs the change needs and none the pull request already runs, and the pull request's CI result stays failed

#### Scenario: Baselines leave the default branch
- **WHEN** the baselines workflow opens its pull request, which only removes baselines, and starts CI for it
- **THEN** that run runs the repository checks and reports the CI result, and builds and tests nothing else

#### Scenario: A pull request that changes one screen
- **WHEN** a pull request changes only a component that three stories show
- **THEN** the visual check compares those three stories on one runner, and the nightly run compares every story

#### Scenario: A pull request that changes the styles
- **WHEN** a pull request changes `web/src/index.css`
- **THEN** the visual check compares every story

#### Scenario: A job never gets a runner
- **WHEN** GitHub gives up finding a runner for the iOS job, and every other job of the run passes
- **THEN** the CI result fails

## ADDED Requirements

### Requirement: Tests are not repeated on the same files
On a release tag, a push to the default branch or a scheduled run, CI SHALL skip its test jobs when an earlier run of the same workflow in the same repository passed them on exactly the same files. The earlier run SHALL be a full run on a commit with the same Git tree, or, for a push to the default branch, the run of the pull request that brought it when that branch already held the commit the default branch was on. It SHALL have succeeded, with every test job this run would start successful in it, with no newer red run on the same files, at most 72 hours before a tag, 24 hours before a push and 20 hours before a scheduled run. When any of this cannot be established, every test SHALL run. A release tag SHALL always run the repository checks, the known-vulnerability checks, its own builds, the image's scan and smoke test and every signature itself, and SHALL take no file from the earlier run.

#### Scenario: The tag of a tested release
- **WHEN** a release's pull request passed a full run, is merged with a merge commit and its last commit is tagged the next day
- **THEN** the tag's run links that run, skips the web, server, layout, accessibility, workbench, Android and iOS tests, and builds, scans, signs and publishes the release

#### Scenario: One file differs
- **WHEN** the tagged commit differs from every tested commit in one file
- **THEN** every test runs on the tag

#### Scenario: The earlier run was partial
- **WHEN** the only green run on those files was started by hand with a base, or one of its test jobs was skipped
- **THEN** every test runs on the tag

#### Scenario: Red after green
- **WHEN** a full run passed on the tagged files two days ago and a scheduled run on the same files failed since
- **THEN** every test runs on the tag

#### Scenario: GitHub does not answer
- **WHEN** the earlier runs cannot be read
- **THEN** every test runs

#### Scenario: A pull request behind the default branch
- **WHEN** a pull request whose branch lacks the newest commit of the default branch is merged
- **THEN** the push to the default branch runs its tests

### Requirement: A red full run of the default branch is reported
A scheduled full run of the default branch that fails SHALL open an issue labelled `ci-main` naming the run and the failed jobs, or comment on the open one, and the next green one SHALL close it.

#### Scenario: A break only the full run sees
- **WHEN** a merged change breaks a WebKit layout that its pull request did not check
- **THEN** the next scheduled run fails and the `ci-main` issue names the layout job
