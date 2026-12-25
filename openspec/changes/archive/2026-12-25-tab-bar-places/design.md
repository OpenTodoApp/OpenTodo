# Design

## Decisions

**D1. Four places, chosen in Settings.** The bar keeps four icons (calm-mobile D2): Settings → Appearance → Layout lists them as four rows, each a select of the places and a menu with Move up and Move down, and Reset under them once the bar differs from the default. The section shows only where a tab bar or the touch tablet's rail is drawn (a phone, a touch tablet, a native frame); the stored value is synced, so the person's other phones get the same bar.

**D2. One string field, ids the app already uses.** `user_prefs.tab_bar` is a comma-separated list of four entries: `inbox`, `today`, `upcoming`, `anytime`, `calendar`, `projects`, `notes`, `habits`, `view:<id>` or `project:<id>`, the forms the start view already stores. Empty means the default: the three lists in the sidebar's order, then Projects, so nothing changes for anyone who never opens the section. Last-writer-wins on the whole list, as for `sidebar_order`.

**D3. A place that is gone falls back, the stored value stays.** On read, an entry that is unknown, repeated, a view or project that no longer exists (deleted, archived), or a feature that is off in the current workspace (Calendar, Notes, Habits) is replaced by the first default place the bar does not hold. The row is never rewritten by reading, so turning the feature back on, or a newer client's entry, brings the place back.

**D4. The tabs keep their meaning.** Inbox and Today keep their counts and holds wherever they sit; Projects keeps returning to the project last shown; a place is current on its own screen (Projects also on a project, a saved view on its view, a project on its page, Calendar on any of its modes). The drawer leaves out the primary destinations the bar holds, and lists Inbox, Today or Upcoming when the bar does not.

**D5. Icons.** Built-in places use the sidebar's icons (Inbox `inbox`, Today `sun` as on the bar, Upcoming `calendar-days`, Anytime `coffee`, Calendar `calendar-range`, Projects `folder`, Notes `notebook-pen`, Habits `leaf`); every saved view shows `rows-3` (the Views icon) and every project `hash`, so the native frames draw them from a fixed set of icons and a project's own icon (any of the catalogue) never has to reach native code.

**D6. The contract carries the places.** `counts.bar` (contract version 3) lists the bar's places as `{id, icon, name}` (icon from a fixed enum); the web app sends it only to a shell of version 3 or later, and only when the person chose a bar. `navigated.barItem` names the place whose screen is open, so the shell needs no route matching for views and projects. A tap or hold on a place the shell received this way comes back as the `item` intent with the id. A shell that gets no `bar` draws its tabs as before, and an older shell never gets one, so it keeps today's bar.

## Proposal

The maintainer chose from a clickable canvas with three variants: **A, four places in Settings** (chosen), B, one extra fifth place from a screen's menu, and C, editing by holding the bar. The decision is recorded in `docs/design-decisions.md`.

## Interface budget

No chrome is added above a list; the bar keeps four tabs. Settings gains one section of four rows on an existing page. No shortcut.

## Data model

One additive `user_prefs` string field, `tab_bar`, default `""`, in the export like every preference. No dependency; no effect on the image size or memory.
