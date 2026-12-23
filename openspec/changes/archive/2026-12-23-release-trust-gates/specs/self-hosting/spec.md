## ADDED Requirements

### Requirement: Release trust gates
CI SHALL analyse the workflows statically on every pull request and fail on a high finding. The jobs that read signing keys SHALL first check that the tag's commit is on `main` or a `release/*` branch and stop otherwise. On release tags, builds SHALL use no dependency or image cache, and the shipped web app SHALL be installed without package install scripts. The repository checks SHALL list, per workflow, the secrets, environments and write permissions it may hold and fail on any difference, SHALL refuse `pull_request_target`, and SHALL fail when the signed web app's `refuse` switch goes from `true` back to `false`. CI SHALL fail on a known high or critical vulnerability in a shipped npm package, on a shipped npm package whose licence is not on the AGPL-3.0-compatible list, and on a new package with an install script.

#### Scenario: Tag on an unmerged commit
- **WHEN** a `v*` tag points at a commit that is on neither `main` nor a `release/*` branch
- **THEN** `web-sign` and `android-sign` fail before reading a key, and nothing is published

#### Scenario: A workflow gains a secret
- **WHEN** a pull request adds `secrets.NEW_TOKEN` to a workflow without adding it to the trust list
- **THEN** the repository checks fail and name the workflow

#### Scenario: Release without caches
- **WHEN** the tag `v1.28.0` is pushed
- **THEN** every setup step and the image build run without a cache written by another run

#### Scenario: Vulnerable shipped package
- **WHEN** a pull request adds a runtime npm package with a known high vulnerability
- **THEN** the `checks` job fails
