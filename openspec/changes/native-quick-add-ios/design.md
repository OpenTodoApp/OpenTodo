# Design: native-quick-add-ios

## Context

`native-quick-add` (archived) built the web side and the Android sheet; its design (D1 to D6) holds here: the `quick-add` view is asked as a one-shot `query` at most every 30 ms, a stale answer is dropped, adding is the `quick-add` intent, More options is the intent with `open`, and nothing in the app knows what a token means. `native-lists-polish` added the chip colours in the tint, the dashed placeholders and a section's "+". The iPhone frame (`native-chrome-ios`) and lists (`native-today-ios`, `native-lists-ios`) are in place; `SurfaceChannel.query` exists.

## Goals / Non-Goals

**Goals:** the same sheet as Android on iPhone, up with the keyboard; the same chips for the same line; the same task; no task semantics in Swift.

**Non-Goals:** the parts Android leaves to the web sheet; iPad.

## Decisions

### D1. `QuickAddSurface` is the Android surface in Swift

An `ObservableObject` with the same state and methods: `open(route:section:)`, `close`, `forget`, `warm`, `edit(text:caret:)`, `dismiss`, `openTool`, `pick`, `send`, `more`, `undo`, and the static `remap` that moves spans and dismissed parts with an edit. The throttle, the order of answers and the draft rules are Android's; `QuickAddSurfaceTests` are the cases of `QuickAddSurfaceTest`.

### D2. The field is a `UITextView`

SwiftUI's `TextField` cannot tint ranges of its own text. The field is a `UITextView` in a `UIViewRepresentable`: its `attributedText` carries the background colours of the spans (the chip's colour at the web's soft strength, 0.16 light and 0.30 dark, or the soft accent), set only when the spans change, with the caret kept. Return sends, and the keyboard's return key says Send; pasted lines keep their breaks, so several lines add several tasks. It becomes first responder when it appears, so the sheet rises with the keyboard. It grows to six lines, then scrolls.

### D3. The sheet is the kit's `Sheet` in a layer of the frame

`QuickAddSheet` draws the toast, the field, the chips row (scrolling sideways) and the tool row with SF Symbols at the hit target, as on Android. A tool's options are a second kit `Sheet` over it. The frame hosts it in its own hosting controller above the page and the lists, shown only while the sheet is open, and hides the bar meanwhile. VoiceOver reads a chip as "field: words" with the dismiss as a custom action.

### D4. Where it opens

As Android's D4: the add button opens the native sheet when `chrome.addTask` is true and a channel is up, else sends `open-quick-add`; the Inbox hold goes to the Inbox and opens the sheet over it; a native list's section "+" opens it for that section (`addWanted`), so `ListScreen` draws the "+" again. A locked answer or a web app without the view closes the sheet and opens the web one. The line is dropped on `locked` and `signed-out`, and not kept past the sheet for an encrypted account (`counts.encrypted`).

## Risks / Trade-offs

- [`UITextView` and SwiftUI layout] → the representable reports its height from `sizeThatFits` for the proposed width, so the sheet grows with the line.
- [No simulator on the device check yet] → the sheet is in the `kit-gallery-ios` shots and its surface is tested on CI; the device check waits for TestFlight like the other iPhone changes.

## Migration Plan

Behind Native screens and `addTask`, as on Android. To roll back, ship a release whose frame no longer opens the sheet.
