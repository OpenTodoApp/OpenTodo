## ADDED Requirements

### Requirement: A merged release asks for its tag
When a change that adds a new version to the changelog reaches the default branch, a workflow SHALL comment on the pull request that brought it, mention the maintainer and give the commands that tag the exact commit to release. The workflow SHALL hold no permission to create a tag or to write contents.

#### Scenario: The release's pull request is merged
- **WHEN** the pull request that prepares 1.36.0 is merged
- **THEN** it gets one comment that mentions the maintainer and tags the commit the pull request tested, or the squashed commit, as `v1.36.0`

#### Scenario: The changelog is corrected later
- **WHEN** a pull request corrects an entry of a version that was on the default branch before
- **THEN** no comment is written
