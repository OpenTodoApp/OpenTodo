## ADDED Requirements

### Requirement: Searchable member picker
Adding a member to a created workspace SHALL search existing active accounts by name, email, pinyin or pinyin initials. Picking an existing account SHALL add or invite that account directly without asking for its email again. When no account matches, the same entry SHALL offer an explicit new-user invitation path that asks for an email address and sends an invitation, clearly labelled as a new-user invitation.

#### Scenario: Existing user found
- **WHEN** the manager types part of a registered user's name, email or pinyin
- **THEN** the matching account appears and selecting it adds or invites that user directly.

#### Scenario: No matching user
- **WHEN** the search matches no existing account
- **THEN** the picker offers "invite a new user by email"; choosing it shows an email field and the new-user invitation hint.
