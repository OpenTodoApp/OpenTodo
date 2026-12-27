## MODIFIED Requirements

### Requirement: Manage safety copies
The restore section SHALL list the `opentodo.db.pre-restore-<timestamp>` safety copies and the `opentodo.db.pre-upgrade-<schema>-<timestamp>` copies in the data directory with their time and size, and SHALL let the owner delete one after a confirmation. Deleting SHALL require a fresh re-authentication.

#### Scenario: Free disk space
- **WHEN** the owner deletes an old safety copy and confirms
- **THEN** the file is removed from the data directory and the list and free space update

#### Scenario: Delete by non-owner
- **WHEN** a member calls the delete route for a safety copy
- **THEN** the response is 403 `forbidden` and the file remains
