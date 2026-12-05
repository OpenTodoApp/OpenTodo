## MODIFIED Requirements

### Requirement: Declared route policy
Every route SHALL be registered with one declared access policy: anonymous with a reason; signed in with the roles allowed (any, owner, owner and admins), the token scopes accepted, whether a session must have re-authenticated within ten minutes, and whether a demo instance refuses it; or a client of the portal (OpenSpec `client-portal`), which only a portal session satisfies. The server SHALL enforce it before the handler, role first. A test SHALL fail for a route without a policy and check the demo restrictions against the policies. A portal route SHALL live under `/api/v1/portal/`, SHALL be refused on a demo instance, and SHALL refuse every account session and API token; every other route SHALL refuse a portal session, and a test SHALL check both directions for every registered route.

#### Scenario: Member on an owner route
- **WHEN** a member with a stale session calls `PUT /api/v1/settings/oidc` or `PUT /api/v1/settings/smtp`
- **THEN** the response is a 403 `forbidden` error, not a re-authentication request

#### Scenario: Route without a policy
- **WHEN** a developer registers a handler on the mux without a policy
- **THEN** the route policy test fails and names the registration

#### Scenario: Demo restrictions follow the policy
- **WHEN** a route's policy says a demo instance refuses it
- **THEN** a demo instance answers it with 403 `demo_restricted` before authentication, and every route that changes credentials, administration or owner settings is among those refused

#### Scenario: Portal route outside the portal prefix
- **WHEN** a developer registers `GET /api/v1/tasks/mine` with the portal policy
- **THEN** the route policy test fails and names the registration

#### Scenario: Portal session on a member route
- **WHEN** a client's portal session calls `GET /api/v1/projects`
- **THEN** the response is 401 and nothing is returned
