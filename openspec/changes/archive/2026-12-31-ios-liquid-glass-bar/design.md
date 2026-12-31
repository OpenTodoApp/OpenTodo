# Design

## Context

native-chrome-ios D5 draws the tab bar in SwiftUI so that it looks like the Android and web bars: an opaque capsule with a border and a shadow, the current tab on a raised pill. The deployment target is iOS 16.4.

## Goals / Non-Goals

Goal: the bar looks like the system's on iOS 26 and later. Non-goals: Apple's `TabView` (it cannot hold a person's places, the holds or the Duo strip), any change on Android, the web or older iOS.

## Decisions

### D1. Glass on our bar, not Apple's tab bar

`glassEffect(.regular.interactive(), in: Capsule())` on the bar and the rail; `.regular.tint(accent).interactive()` in a circle on the add button. Both sit in one `GlassEffectContainer` so the bar and the button blend as the system's do. Alternative rejected: `TabView` with the system bar (loses the four chosen places, the holds and the Duo strip; native-chrome-ios D5).

### D2. The current place

On glass a raised opaque pill looks pasted on, so the current place sits on a faint wash (black 7 % on light themes, white 14 % on dark), as the system's bar marks its current tab. The icon takes the accent's text tone (`accentText`), which the dark themes lighten (mint on Notte): the plain accent was too dark on the wash in dark mode (maintainer, 2026-12-27).

### D4. What scrolls under the bar fades

The glass is clear, so a row under the bar read through it, distorted (maintainer's look on a Mac, 2026-12-31). Apple's bars soften the scroll edge under them. The bar draws a fade of its own behind the glass: from clear 36 pt above the bar to the page's background (`canvas`) by the bar's top edge, across the whole width and down to the screen's edge. A first try, full only from the bar's middle, still let a dark row and the gap beside the add button show through, because the glass bends in what lies just beyond its edge. It takes no touches and VoiceOver skips it. Alternative rejected: `UIScrollEdgeElementContainerInteraction` (iOS 26), which ties the edge effect to one scroll view; the bar floats over two kinds (the native lists in their own hosting view and the web page's `WKWebView`, where the interaction was reported not to work), so a fade of our own covers both the same way, also with Reduce Transparency and large text. Only on glass: before iOS 26 the bar is opaque.

### D3. Only where it exists

Behind `#available(iOS 26.0, *)` and `#if compiler(>=6.2)`, so an older Xcode still builds the app and older systems keep today's capsule.

## Data model, size and budget

None: no op field, no dependency, no change to the image or the first-load budget.

## Interface budget

The bar keeps its places, its size and its position; no new chrome row, property, destination, scroll region or shortcut.

## Risks

Glass under a light page in a dark theme: the bar follows the kit's colour scheme (`Kit` sets `colorScheme`), so the glass is dark in Notte.
