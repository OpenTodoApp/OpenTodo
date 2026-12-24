## ADDED Requirements

### Requirement: A VAPID contact push services take
The VAPID `sub` claim of web push SHALL be the server's origin only when it is an `https:` address on a public name, or a `mailto:` address. For an origin on a private name (no dot, an IP address, or a name under `.internal`, `.local`, `.localhost`, `.lan`, `.home`, `.home.arpa`, `.corp`, `.intranet`, `.private`, `.test`, `.invalid` or `.example`) or without a base URL, it SHALL be the project's address, so Apple's push service accepts it. Nothing is configured and no new request is made.

#### Scenario: A private name
- **WHEN** a server runs with `OPENTODO_BASE_URL=https://todo.internal` and sends a reminder to Safari
- **THEN** the push carries the project's address as its contact and Apple delivers it
