# A merged release asks for its tag

## Why

Only the maintainer can tag a release, and nothing says when it is time. Release 1.35.0 waited 61 minutes between the merge of its pull request and its tag.

## What Changes

- When a release's pull request is merged, a workflow comments on it, mentions the maintainer and gives the exact commands, so GitHub sends the notification to the phone.
- The workflow cannot create the tag: only organization admins can, as before.

No product change, no new dependency, no new environment variable.
