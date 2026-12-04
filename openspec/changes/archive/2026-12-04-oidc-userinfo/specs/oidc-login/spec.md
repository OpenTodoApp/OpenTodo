## ADDED Requirements

### Requirement: Claims from the UserInfo endpoint
When a verified identity token carries no `email` and the provider's discovery document names an https `userinfo_endpoint`, the server SHALL read that endpoint once with the access token of the code exchange. Only when the answer is JSON and its `sub` equals the identity token's SHALL it take `email`, `email_verified` (unless the token carries its own), `name`, `preferred_username` and `picture` from it; a claim the identity token carries SHALL always win. A failed or mismatched answer SHALL be logged and SHALL leave sign-in to the identity token alone. The request SHALL go only to the configured provider.

#### Scenario: Minimal identity token
- **WHEN** an unknown identity signs in through a provider that returns a verified email only from UserInfo, with new accounts allowed
- **THEN** the account is created with that email and name, and the person is signed in

#### Scenario: Another subject
- **WHEN** UserInfo answers for a different `sub` than the identity token
- **THEN** nothing is taken from it and a first sign-in without an email is refused with `oidc_email_unverified`

#### Scenario: Full identity token
- **WHEN** the identity token carries a verified email
- **THEN** no UserInfo request is made
