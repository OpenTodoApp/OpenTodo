## ADDED Requirements

### Requirement: Client portal refused on the demo
With demo mode on, every portal route (`/api/v1/portal/*`), every client administration route (`/api/v1/clients*`, `/api/v1/client-invitations*`) and the portal switch SHALL be refused with 403 `demo_restricted` before authentication, through their declared route policy, and `portal.enabled` SHALL read off. No client message SHALL be sent.

#### Scenario: Invitation refused
- **WHEN** the demo account POSTs to `/api/v1/client-invitations`
- **THEN** the response is 403 `demo_restricted` and no invitation or message exists

#### Scenario: Portal sign-in refused
- **WHEN** an anonymous visitor POSTs to `/api/v1/portal/auth/sign-in` on the demo
- **THEN** the response is 403 `demo_restricted`
