# Claims from the UserInfo endpoint

## Why

From 4.39, Authelia returns `email`, `email_verified` and `name` only from the UserInfo endpoint by default, not in the identity token, as OIDC Core 5.4 allows for the code flow. OpenTodo read those claims only from the identity token, so every first sign-in through Authelia was refused with `oidc_email_unverified` (GitHub issue #2494). Accounts already linked kept working, because they match on issuer and subject.

## What Changes

- Discovery reads `userinfo_endpoint` (https only; anything else is ignored).
- When the verified identity token has no `email`, the server reads UserInfo once with the access token of the code exchange. It takes `email` (with `email_verified` unless the token carries its own), `name`, `preferred_username` and `picture`, but only when UserInfo's `sub` equals the token's (OIDC Core 5.3.2). A claim in the identity token always wins.
- A UserInfo failure is logged, and sign-in goes on with the identity token alone, as before.

Not **BREAKING**: one more request, to the configured provider only, made only when the identity token has no email. No new setting, no new environment variable.

Out of scope: signed or encrypted UserInfo answers (`application/jwt`), which are ignored; reading UserInfo when the identity token already has an email.

ROADMAP: not on the roadmap; GitHub issue #2494.

## Capabilities

### Modified Capabilities

- `oidc-login`: ADDED "Claims from the UserInfo endpoint".
