# Design

## Context

Settings → Capture is one page: quick add's rows, the Android notification's switch and "Other ways in". The phone's own ways (the tile, the widgets, Siri, the control) are only in the guides.

## Decisions

### D1. Rows under one picture

One card: a picture on top, the ways as rows below. The row pointed at is marked and its picture shows; pressing a row's control points at it too. The first way, the fastest, is shown first. Pictures are drawn with the app's own surfaces and are `aria-hidden`: the row's name says it all. Chosen by the maintainer over plain rows and over one way with the others behind a link (OT-1469).

### D2. What each device shows

| Device | Ways | Control |
| --- | --- | --- |
| Android app | Quick add notification (where the shell offers it), tile, widget | switch, Add, Add |
| iPhone and iPad app that lists `capture` | Siri, Control Center, Lock Screen | none, steps, steps |
| Desktop browser | the extension (Chromium and Firefox), Buddy | links |
| Anything else | no group | |

The Quick add notification leaves its own card, so its switch appears once. Safari has no extension, so it shows only Buddy. Buddy has no end-to-end encryption, so an encrypted account does not see it.

### D3. The Android app asks the system

Two capabilities, listed only by the visible app: `add-tile` from Android 13 (`StatusBarManager.requestAddTileService`), `add-widget` where the launcher can (`AppWidgetManager.isRequestPinAppWidgetSupported`). One method, `addToPhone("tile" | "widget")`, answers `added` or `not-added`. The system asks the person; the app never asks without a press. The system tells whether the tile was added. It does not tell a refusal of the widget, so the shell waits until its window has the focus again and counts its widgets. Without the capability the row's button shows the steps.

Rejected: remembering that the tile was added. Android has no way to ask, and pressing Add again answers `added`.

### D4. Steps

"Show me" opens a short numbered list under the row and closes it again. iOS lets no app place a control or a widget.

## Risks

- A launcher that takes the person to the home screen to place the widget: the shell stops waiting after two minutes and answers `not-added`; the widget is there all the same.
