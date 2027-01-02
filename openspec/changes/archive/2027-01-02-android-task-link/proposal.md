## Why

Android users who follow task links from calendar events, email or NFC tags arrive in the browser, even when they already use the app. Like Safari on iOS, the page can offer a way into the app that works on any self-hosted domain.

## What Changes

- Offer a dismissible, translated action on Android task pages, including pages from the service worker and the sign-in screen.
- Accept one task address in the Android app and open it only on the configured server. Keep completion links behind the existing confirmation.

## Capabilities

### Modified Capabilities

- `native-shells` — Extend the browser-first handoff to Android.

## Impact

The web app and Android shell share the existing task URL convention. The change needs no domain verification, server configuration, new permissions or dependencies. Safari and ordinary HTTPS navigation keep their existing behavior.
