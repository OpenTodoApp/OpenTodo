# Design

## D1. A web URL is an origin like an app link

`originWrite` accepts a `URL` that is an app link or passes `origin.ValidURL` (`http`/`https` with a host, at most `MaxURL`). Everything else about D5 of app-links holds: the provider `caldav` marks the origin as CalDAV's, a later `URL` replaces only such an origin, the `URL` line stays in `ical_extra` and is served back as it came.

Offline and convergence: the origin is written by the server in the same `ApplyStrict` batch as the rest of the VTODO, so devices receive it as any field change and converge on it; nothing is written on a device.

Data model: no new field (the existing `origin`). No dependency: image size and memory unchanged. No screen changes: the row and task page already show a `url` origin.

## Risks

- **A client that fills `URL` with something that is not a page for the person**, such as its own link to the task. → It shows as the origin, one item at the row's end, which the display option "Origin" hides; an origin of the task's own is never replaced.
