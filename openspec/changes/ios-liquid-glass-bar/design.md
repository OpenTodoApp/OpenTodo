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

### D3. Only where it exists

Behind `#available(iOS 26.0, *)` and `#if compiler(>=6.2)`, so an older Xcode still builds the app and older systems keep today's capsule.

## Data model, size and budget

None: no op field, no dependency, no change to the image or the first-load budget.

## Interface budget

The bar keeps its places, its size and its position; no new chrome row, property, destination, scroll region or shortcut.

## Risks

Glass under a light page in a dark theme: the bar follows the kit's colour scheme (`Kit` sets `colorScheme`), so the glass is dark in Notte.
