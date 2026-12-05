## ADDED Requirements

### Requirement: Client account events
The server SHALL record `client.invited`, `client.invitation_revoked`, `client.created`, `client.deactivated`, `client.reactivated`, `client.deleted`, `client.erased`, `client.exported`, `client.password_reset`, `client.desk_granted`, `client.desk_revoked`, `client.request_linked`, `client.request_unlinked`, `client.login_failed` and `client.locked`, in the transaction of the change. The actor SHALL be the account that acted, or none for a client's own sign-in and for links the server writes. Details SHALL be limited to `client_id`, `project_id`, `task_id`, `invitation_id`, the way a client was created or a request linked (`invitation`, `signup`, `portal`, `form_confirmed`, `admin`) and, for invitations, the invited address, as invitation events record it. No secret, password, client name or request content SHALL be recorded. A client's requests, replies and closes SHALL NOT be recorded, like every other task write.

#### Scenario: Client invited
- **WHEN** an admin invites ana@example.ch to the desk "Support"
- **THEN** the log contains `client.invited` with the admin as actor, the invitation id and address, and `client.desk_granted` is recorded when Ana accepts, with no link or secret

#### Scenario: Client deleted
- **WHEN** the owner deletes the client Ana
- **THEN** the log contains `client.deleted` with the owner as actor and Ana's client id, and no name or email

#### Scenario: Failed portal sign-in
- **WHEN** someone signs in to the portal as Ana with a wrong password
- **THEN** the log contains `client.login_failed` with no actor, Ana's client id and the reason, and not the submitted password

#### Scenario: Portal reply not recorded
- **WHEN** Ana replies to her request in the portal
- **THEN** no audit event is recorded for it, and the task's history shows the reply from the client portal
