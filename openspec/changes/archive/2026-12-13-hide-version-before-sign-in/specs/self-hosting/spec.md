## MODIFIED Requirements

### Requirement: Build version from source
An image built from source without an explicit version SHALL report a version that identifies the commit whenever the build receives Coolify's `SOURCE_COMMIT` build argument, and SHALL report `dev` otherwise. Release builds SHALL keep reporting the release version.

#### Scenario: Coolify build with the source commit available
- **WHEN** Coolify builds the Dockerfile with `SOURCE_COMMIT=0123456789abcdef` and no `VERSION`
- **THEN** `opentodo version`, and `/healthz` asked with an API token, report `dev+0123456`

#### Scenario: Release build
- **WHEN** the image is built with `VERSION=0.2.1`
- **THEN** it reports `0.2.1` whatever `SOURCE_COMMIT` is
