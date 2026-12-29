# Design

## D1. Names follow the API fields

`allowProvision` is `OPENTODO_OIDC_ALLOW_PROVISION`, as `ssoOnly` is already `OPENTODO_OIDC_SSO_ONLY`. Rejected: `OPENTODO_OIDC_ALLOW_SIGNUP`, which reads as if `false` closed sign-up through the provider. It does not when `OPENTODO_ALLOW_SIGNUP=true`; the guide says so.

## D2. Lock, never store

A variable wins in both directions (`false` overrides a stored `true`) and is never written to the settings table, so removing it brings back the value last saved. Rejected: a first-start preset, which is the drift the discussion describes.

## D3. Trusting a missing email_verified stays guarded

The variable switches the same setting with the same limits: it creates accounts only, never links one, and an explicit `false` is still refused. The panel's warning and the one in the log at every start read the effective value, so they appear for the variable too; the log line says which of the two set it. The warning is repeated beside the variable in the guide and `.env.example`.

## D4. The secret file is read at start

As for Google, Microsoft and IMAP: only one of the variable and its `_FILE` may be set, and an unreadable or empty file stops startup. The value never appears in a message.

## Impact

No data model change, no dependency, no new screen or layout: the panel already draws a lock for any field the server reports as `env`.
