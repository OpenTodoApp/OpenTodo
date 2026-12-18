## ADDED Requirements

### Requirement: Request form link events
The server SHALL record `form_link.created` and `form_link.revoked` with the acting account, the link id, the form id and the desk's project id, in the transaction of the change. A link replaced by a new one SHALL be recorded as revoked by the account that created the new one. The secret, the form's name and its fields SHALL never be recorded. Submissions through a link are request creations and SHALL NOT be recorded, like every other task write.

#### Scenario: Link created
- **WHEN** the desk's owner creates a link for the form "Hardware problem"
- **THEN** the log contains `form_link.created` with the owner as actor and `form_link_id`, `link_form_id` and `shared_project_id` in its details, and no secret, name or link

#### Scenario: Link replaced
- **WHEN** an admin creates a new link for a form that has one
- **THEN** the log contains `form_link.revoked` for the old link and `form_link.created` for the new one, both with the admin as actor

#### Scenario: Link revoked
- **WHEN** an admin revokes a form's link
- **THEN** the log contains `form_link.revoked` with the admin as actor and the link, form and project ids in its details
