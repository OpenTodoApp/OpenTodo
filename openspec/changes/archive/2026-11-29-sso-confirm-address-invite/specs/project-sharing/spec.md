## MODIFIED Requirements

### Requirement: Membership invitations for strangers
Adding a member by email SHALL add an account at once only when the caller and that account already share a shared project or a created workspace. Otherwise `POST /api/v1/projects/{id}/members` SHALL answer `202 {pending: true}` the same way whether or not an account has that address, SHALL store a pending invitation that expires after 14 days (for an unknown address a placeholder that never notifies anyone), and SHALL notify an existing account in the app and, with outgoing email on, by an email sent after the answer that names the inviter and the role but not the project. At most 50 invitations SHALL be open per project (409 `limit_reached`), and each add by email SHALL count against the existing hourly add limit. Asking again for an open invitation SHALL update its role without a second notification, except that a placeholder whose address now names an account SHALL become that account's invitation and SHALL be announced like a new one, in the app and by email, with the same answer and with its creation and expiry unchanged, so the pending list looks the same whether or not the address gained an account; asking again after the person declined SHALL answer 202 and store nothing until the declined invitation would have expired.

The invitee SHALL list, accept and decline their open invitations (`GET /api/v1/me/member-invitations`, `POST /api/v1/me/member-invitations/{id}/accept`, `POST /api/v1/me/member-invitations/{id}/decline`), each requiring a session or a `full` or `admin` token and refused on a demo instance. Accepting SHALL add the membership through the same path as an immediate add, with the inviter as the acting member, after checking that the inviter is active and may still grant the role on a live project; otherwise it SHALL answer 410 `invitation_stale` and drop the invitation. An id that is not one of the caller's open invitations SHALL answer 404 `not_found`. Answering or cancelling an invitation SHALL mark its notification read. Invitations are server state, never synced; answering needs a connection, and the project reaches the invitee's devices by the usual membership sync once accepted, converging like any membership change.

#### Scenario: Stranger is asked
- **WHEN** a project owner adds by email an account with which they share no project or workspace
- **THEN** the answer is 202 `{pending: true}`, the account is not a member, and it sees an invitation in its notifications and in Settings with Accept and Decline

#### Scenario: Unknown address
- **WHEN** a project owner adds an address that has no account
- **THEN** the answer is the same 202 `{pending: true}`, the pending list shows the address like any other invitation, and nobody is notified

#### Scenario: Co-member added at once
- **WHEN** a project owner adds by email an account that is already a member of another shared project of theirs
- **THEN** the answer is 201 and the account is a member, as before

#### Scenario: Accept
- **WHEN** the invitee accepts while the inviter is still an owner or admin of the project
- **THEN** the answer is 200, the invitee becomes a member with the invited role, and the project appears on their devices after the next sync

#### Scenario: Decline
- **WHEN** the invitee declines and the owner adds the same address again the next day
- **THEN** the decline answers 204, nobody becomes a member, the repeated add answers 202 and no new invitation or notification is created

#### Scenario: Stale invitation
- **WHEN** the invitee accepts after the inviter lost the admin role
- **THEN** the answer is 410 `invitation_stale` and no membership is created

#### Scenario: Someone else's invitation
- **WHEN** an account accepts or declines an invitation id that was sent to another account
- **THEN** the answer is 404 `not_found` and nothing changes

#### Scenario: Anonymous or read token
- **WHEN** a request without credentials, or with a `read` or `agent` token, calls an invitation route
- **THEN** the response is 401 `unauthorized` or 403 `insufficient_scope` and nothing changes

#### Scenario: Demo instance
- **WHEN** a demo visitor calls an invitation route
- **THEN** the response is 403 `demo_restricted`

#### Scenario: Asked before the account could be found
- **WHEN** a project owner adds an address before it names an account, the person then signs up, signs on or confirms that address, and the owner adds the address again
- **THEN** the answer is the same 202 `{pending: true}`, the person sees the invitation in their notifications and in Settings and, with outgoing email on, receives the invitation email; the pending list shows the same dates and the same fields as for an address that still has no account; adding the address a third time sends neither again
