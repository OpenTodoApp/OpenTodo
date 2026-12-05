## ADDED Requirements

### Requirement: Encryption refused for an account that owns a desk
An account that owns a project in desk mode (OpenSpec `desk-forms`) SHALL NOT turn end-to-end encryption on: storing the first encryption key record (`PUT /api/v1/encryption/keys`) SHALL be refused with 409 `desk_owned` naming the desks, and the encryption setup SHALL say that desk mode must be turned off first, because the server must read requests to serve forms, request pages, the client portal and request emails. While encryption stays on for an account for any other reason, the client portal and request pages SHALL serve none of its requests.

#### Scenario: Refused
- **WHEN** the owner of the desk "Support" starts turning encryption on
- **THEN** the setup stops before any key is created, says that "Support" is a desk, and `PUT /api/v1/encryption/keys` answers 409 `desk_owned` and stores no key record

#### Scenario: Desk mode off first
- **WHEN** the same owner turns desk mode off on "Support" and then turns encryption on
- **THEN** encryption is enabled as for any account
