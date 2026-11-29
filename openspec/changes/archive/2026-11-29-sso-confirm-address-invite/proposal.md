# SSO accounts confirm their address and get invitations

## Why

GitHub issue #2174: on a server whose provider sends no `email_verified` (Synology SSO Server), sharing a project with a person who signs in through SSO reached them nowhere: not in their notifications, not under Invitations, not by email. Their account was created through "Accept a missing email confirmation" (`sso-missing-email-verified`), so its address does not count as confirmed and adding it by email stores a placeholder invitation. That rule is right, but the account had no way to confirm the address: it has no password, so its email is managed by the provider and the Profile card offered no confirmation link, and the server refused one.

A second gap made it worse: sharing again once the address names an account found the open placeholder and only refreshed it, which by design sends no second notification. The person had never received a first one, so nothing reached them by notification or email.

## What Changes

- An account whose email the sign-in provider manages can confirm its **current**, unconfirmed address through the existing mailed link (**Send a confirmation link** on the Profile card). It still cannot change the address.
- Adding by email an address whose open invitation is a placeholder, when the address now names an account, turns the placeholder into that account's invitation and announces it like a new one: in the app and by email. Its dates stay, so owners and admins see no difference from an address that still has no account.

No new route, no new field, no new environment variable, nothing in the op log.

## Out of scope

- Treating unconfirmed SSO addresses as known. Only confirmed addresses get invitations and mail, as before.
- Attaching placeholders to an account when it is created or confirms its address: the inviter adds the person again.

ROADMAP.md: none (a fix from an issue).

## Capabilities

### Modified Capabilities

- `account-profile`: "Changing the email": a managed address can be confirmed, not changed.
- `project-sharing`: "Membership invitations for strangers": a placeholder that now names an account is announced when the address is added again.
