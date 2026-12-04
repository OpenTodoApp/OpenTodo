## MODIFIED Requirements

### Requirement: Published projects are marked
While online, the project header SHALL show the owner and admins that the project is public when it has at least one active link: its Share button SHALL read "Public" with a globe in place of its people icon, the same ghost button otherwise, and SHALL open the share dialog's public links section when activated; on a phone the line under the title SHALL say "Public". The mark is read from the server when the project opens and is absent offline; it never comes from synced data.

#### Scenario: Badge after creation
- **WHEN** the owner creates a public link and closes the dialog
- **THEN** the project header's Share button reads "Public" with a globe

#### Scenario: Badge after revocation
- **WHEN** the last active link is revoked
- **THEN** the Share button reads "Share" again without a reload
