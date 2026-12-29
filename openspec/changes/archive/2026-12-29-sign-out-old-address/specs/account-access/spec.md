## ADDED Requirements

### Requirement: Signing out at an old address
`POST /api/v1/auth/logout` with a session cookie SHALL be accepted when its `Origin` is the request's own host (over http or https), even when `OPENTODO_BASE_URL` names another host, so an app still open at a server's former address can sign out after a domain move. An `Origin` of any other site, and `Sec-Fetch-Site` other than `same-origin` without an `Origin`, SHALL still be refused with 403 `bad_origin`. Every other cookie write SHALL keep "Cross-site request protection" unchanged.

#### Scenario: A domain move
- **WHEN** the base URL became `https://todo.new.example` and the app still open at the old address signs out
- **THEN** the session ends and the cookie is cleared

#### Scenario: Another site
- **WHEN** a page on another site sends the sign-out with the session cookie
- **THEN** it is refused with 403 `bad_origin` and the session stays
