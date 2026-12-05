## Context

The page runs under the iOS status bar and home indicator in both the installed web app and the iPhone app (`viewport-fit=cover`; the iOS shell sets `contentInsetAdjustmentBehavior = .never`). Two rules written for the installed web app apply to both:

- `[data-status-bar-backdrop]` (`web/index.html`, `web/src/index.css`): a fixed strip of the canvas, as tall as `--safe-top`, over everything but the overlays. Safari blurs whatever sits under the status bar in an installed web app unless an opaque fixed element spans the top edge (#999); the safe-area check (`topEdge` in `scripts/ux-audit/measure.mjs`) requires it.
- `TAB_BAR_FRAME` (`web/src/app/phoneFrame.tsx`): the tab bar sits `0.5rem` above `--safe-bottom` (phone-modern-look D1). The add button and the lists' reserved room (`TAB_BAR_ROOM`, `web/src/app/TabBar.tsx`) follow it.

In the iPhone app WebKit draws no blur, and a system floating tab bar sits lower than ours. Measured on an iPhone 18 Pro simulator, iOS 27, at 3×, by eye from screenshots (about ±2 pt): Files' tab bar ends about 21 pt above the bottom edge, ours about 43 pt (34 pt safe area + 8 px).

The Android shell pads its web view by the system bars, so `--safe-top` and `--safe-bottom` are 0 there and neither rule shows.

## Goals / Non-Goals

**Goals:**
- In the iPhone app, nothing covers the page under the status bar at rest, and the tab bar and add button sit where a system tab bar sits.
- Browsers, the installed web app and the Android app look exactly as today; the safe-area check passes unchanged.

**Non-Goals:**
- The tab bar's look (padding, pill shape, width beside the add button): a separate issue, constrained by tab names in every language (#2213).
- A new bridge capability or a change to the Swift shell.

## Decisions

### D1. The page learns it is in a native shell from the bridge, as one attribute on the root

When `shell()` (`web/src/lib/shell.ts`) finds a bridge at boot, the web app sets `data-native-shell` on `<html>` before the first render, beside the other root attributes the appearance code sets. CSS keys both rules off it:

- `[data-native-shell] [data-status-bar-backdrop]` is transparent (it stays in the document, so nothing else that measures or orders against it changes).
- The tab bar's and the add button's bottom offset, and `TAB_BAR_ROOM`, take the shell's value under `[data-native-shell]`.

The iOS shell reveals the web view at the page's first paint (shell-reveal-on-paint), so the strip is never seen before the attribute lands.

Alternatives considered:
- **`@media (display-mode: standalone)` for the strip.** Safari's blur exists only in the installed web app, which is the one standalone context, so the strip could show only there with no script. Rejected as the single mechanism because the tab bar offset needs a shell test anyway (a browser tab's `display-mode` is also `browser`), and two mechanisms for one idea is harder to follow. Kept as the fallback if the attribute cannot land before first paint.
- **Remove the strip everywhere.** Brings back #999 in the installed web app and fails the safe-area check.
- **A bridge capability from the shell.** Nothing the shell knows is needed; the bridge's presence is enough.

### D2. The tab bar's offset in the shell follows the home indicator, never below 8 px

In the shell the bar's bottom is `max(0.5rem, var(--safe-bottom) - <overlap>)`, where `<overlap>` is how far a system floating tab bar reaches into the home-indicator area. On a phone without a home indicator (`--safe-bottom` 0) the bar keeps 8 px, as today. `<overlap>` is measured during apply on at least three simulators (an iPhone SE, an iPhone 18 Pro and an iPhone 18 Pro Max) from pixel measurements of a system app's tab bar, and is recorded here with the values; the bar must match within 2 pt on each.

Alternative considered: a fixed bottom of about 21 pt. Rejected: it ignores phones without a home indicator and future insets, while the inset-relative rule follows them.

### D3. Lists keep their reserved room in step

`TAB_BAR_ROOM` and the add button's position are derived from the same offset, so "The last row is readable" keeps holding in the shell. The minimised bar keeps its size; only its distance from the bottom changes.

## Data model, size and interface budget

- Data model: none. No op field, no preference.
- Container image and memory: unchanged. First load: a few bytes of CSS and one attribute set at boot; `make bundle-budget` must pass.
- Interface budget (`docs/interface-guide.md`): no chrome is added; the list keeps at most 2 rows of chrome above its first item; no new scroll region; no shortcut.

## Risks / Trade-offs

- **A screen without the phone header scrolls under the clock with nothing behind it.** Every screen with the phone chrome has the sticky header that covers the status bar once scrolled; the task page and the routine editor have their own bars. Apply checks each screen of the layout check's list in the simulator, scrolled, and records any that needs its own cover.
- **Overlays and the drawer.** They pad their own tops by the inset already (the strip sat under them); checked in the same pass.
- **The measured overlap drifts with a future iOS.** The value lives in one place with the date and devices it was measured on; the device check list gets a row to re-check it.
- **Open work on the same bar.** PR #2218 (`keep-phone-task-add-visible`) changes the "Phone navigation" requirement and `TabBar.tsx` too. Whichever change lands second rebases its delta on the other's wording; the two do not disagree (that one keeps the add button on screen, this one moves the bar's baseline).
- **An older web app in a newer shell, or the reverse.** The attribute comes from the web app alone; an older web app keeps today's look in any shell.
