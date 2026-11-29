# Design

## D1: The server validates the return target, twice

`return` is accepted only by the browser link flow (a session, no `app_*` parameters) and only when it matches `^/settings(/[a-z0-9][a-z0-9-]{0,39}){1,2}$`: a same-origin path in the app's own Settings, with no scheme, host, query, fragment, dot segment, backslash or encoded character. Anything else is dropped at `start`, so the flow behaves as before. The value travels in the HMAC-signed, HTTP-only flow cookie, and the callback checks it again before redirecting (defence in depth). It is used only for the `reauthenticated=1` outcome; a newly linked identity and every error go to the Security page, which explains them. This rules out an open redirect.

## D2: Remember the action, not the request

The client cannot keep the refused request: its body can hold a secret (a new password, a client secret). A page instead wraps a resumable call in `resumable(action, input, fn)`; while it is pending, the provider link stores `{action, input, page, at}` in `sessionStorage` (this tab only). `takeResume(action)` returns the input once, and only when the URL carries `reauthenticated=1`, the page is the one that started, and at most ten minutes (the provider flow's own limit) have passed; it removes the record either way. Inputs are the person's choices (token name, scope, workspaces).

## D3: The server stays the gate

The resumed request is an ordinary request to a *fresh* route: it succeeds only while the session's re-authentication is under ten minutes old, as for the password dialog. A tampered record or URL can at most repeat a request the server still checks; it cannot create freshness.

## Interface budget

No new control, row or text on any screen: the provider link's address changes, and a page reopens the dialog it already has. Data model: one optional field in the transient flow cookie; no stored data, no op change. Image size and memory: unchanged.
