## ADDED Requirements

### Requirement: Portal account offer on request pages
A request page of a desk whose `portal_signup` is on SHALL offer "Get a portal account" while the portal is enabled and outgoing email is configured, and SHALL say, after it is used, that a link was sent to the requester's address if it can receive one, without showing the address. A request page of a request linked to a client SHALL tell its visitor that the request is in the client's portal, and SHALL keep working as before. Any other request page SHALL offer nothing new.

#### Scenario: Offer shown
- **WHEN** a requester opens the page of a request in a desk with `portal_signup` on
- **THEN** the page shows "Get a portal account", and using it sends the `client_signup` link to the requester's address and says so without naming the address

#### Scenario: Offer hidden
- **WHEN** the desk has `portal_signup` off, or the portal is off
- **THEN** the page offers no portal account
