## ADDED Requirements

### Requirement: One approval per release
A release tag SHALL be created only by the Release workflow, after the owner approves that workflow's run in the `release-approval` environment; the run SHALL name the version and the commit, and SHALL check before and after the approval that the version has no tag yet, that the commit is on `main` and that its `CHANGELOG.md` has the version's section. The tag's own run SHALL then publish everything without another approval. A run of `ci.yml` on a tag's ref that is not the tag's push SHALL stop before any job, and a run by hand of a workflow that holds the `release` secrets SHALL wait for the owner's approval first.

#### Scenario: The owner approves a release
- **WHEN** an agent starts Release with 1.37.0 and the merge commit of the release pull request, and the owner approves the run
- **THEN** the tag `v1.37.0` is created on that commit and its run publishes the GitHub release, the image, the stores and the package managers without asking again

#### Scenario: A request the owner could not want
- **WHEN** Release is started for a version that already has a tag, or for a commit that is not on `main`
- **THEN** the run fails before the owner is asked

#### Scenario: An old tag run again by hand
- **WHEN** someone starts `ci.yml` by hand on `v1.35.0`
- **THEN** its first job fails and nothing is signed or published

### Requirement: Google Play production after the release
For a final tag, the Android build SHALL be put on Google Play's internal track and then released to production in a second edit. When Play refuses the production release, the job SHALL warn and succeed, leaving the build on the internal track.

#### Scenario: Play refuses production
- **WHEN** the service account may only release to testing tracks
- **THEN** the build is on the internal track, the job warns that it needs promoting, and the release is not affected
