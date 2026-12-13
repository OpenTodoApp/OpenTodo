# Design: native-lists-ios

## Context

- `native-lists-android` (archived) defines the `list` view keyed by the route (its D1), what each list adds (D2), folds as intents (D3), Move to project (D4), which routes are native through `navigated.list` (D5) and one surface and screen for every list with a cache by route (D6). `native-lists-polish` (archived) added Process, the row fold, a project's dot and header line, a section's "+", and Display options and layouts in the menu.
- `native-today-ios` built `ListSurface`, `ListModel` and `ListScreen` for iPhone with a route from the start (its D1), so the `list` view, the folds and the row fold already work in the surface and are tested on the `list-*` fixtures.

## Goals / Non-Goals

**Goals:** the Android native lists on iPhone, with the same content and behaviour, the same native routes, instant switching and a cold start from any native list.

**Non-Goals:** the native quick-add sheet and a section's "+", iPad, lists the promotion rule does not name.

## Decisions

### D1. The frame keeps lists by route

`FrameController` keeps Today's surface and a small cache of `ListSurface`s by route, the one shown and the four last used, as Android's `Frame.listFor`. The list wanted is Today's on Today, the route's own when the page's `navigated` says `list: true`, at depth 0, and none when the person asked for the list's own page over it (`pageWanted`, until the route changes). Only the list shown is subscribed; the others keep their last view for a return. The layer draws the wanted surface, keyed by it, so a list's scroll position is its own.

### D2. The kept list

The kept view (`frame-list.json`, `native-today-ios` D4) is the view of whichever native list is shown, under the same rules. Its `view` field says whether it is Today's or a list's; a list's is drawn for the kept route at launch.

### D3. The parts the lists add

- **Upcoming's week**: seven pills sharing the width, each its weekday, its date and up to three dots; a day with tasks scrolls the list to its heading and opens it if folded; a day without is drawn but not offered to VoiceOver as a button. The pills' text grows with Dynamic Type up to the size where a weekday still fits, as on Android.
- **A list's colour**: the kit's `PageGlow` takes the view's `hue` for its first wash; a project's `mark` is a dot before the large title.
- **The section's "+"**: not drawn until `native-quick-add-ios`, since it opens the native sheet.

Everything else (Process, the row fold, the header line, the menu's Display options and layouts, Move to project) is in the view and drawn by `native-today-ios`'s screen as it is.

## Data model, size and budget

- Data model: none.
- Size: about 20 KB of Swift.
- Interface budget: each list keeps the phone's chrome (the header, and the strip on Upcoming), at most 7 properties per row and one vertical scroll region.

## Risks / Trade-offs

- [Several lists subscribed at once cost the web app work] → Only the list shown is subscribed; the cache keeps views.
- [A project's layout changes while its native list shows] → `navigated` with `list: false` hands the route back to the page.

## Migration Plan

Behind Native screens. Rollback: the frame draws Today only, and the other lists are web pages again.
