# Design

## Context

The phone UI lives in `web/src/phone` (`PhoneChrome`, `screens/`), shared with the native shells through the web engine. A clickable prototype of the whole app (phone and tablet, light and dark) was built outside the repository and reviewed screen by screen with the maintainer on 2026-12-16. This document records what was chosen and why, so the build does not reopen it.

## Goals / Non-Goals

**Goals:**
- Fewer controls on screen at once on a phone, with every feature still reachable.
- One look for the phone and the tablet, in light ("Luce") and dark ("Notte").

**Non-Goals:**
- Desktop. The sidebar and the desktop task page are unchanged.
- New features. Everything shown exists today.

## Decisions

### D1. The proposal stories
`web/src/proposals/calm-mobile.stories.tsx`, under **Proposals/calm-mobile**: Phone: Today, Phone: Upcoming, Phone: Projects, Phone: Project, Phone: Task, Phone: Add detail, Tablet: Bar and panel. Each story is the chosen alternative; the rejected ones are listed in D2.

### D2. What was chosen, and over what
| Question | Chosen | Rejected |
| --- | --- | --- |
| Overall direction | "Calma": tabs, hairline rows, one quiet line per task | "Una riga" (no tab bar, the title switches lists, rows expand in place); "Posti" (a home of tiles, push navigation) |
| Finish | Luce for light, Notte (night blue, dot grid, accent glow) for dark | "Colore" (each list tints its title and checks) |
| Tabs | Four, icons only, in a floating pill | Three tabs; four with labels (cramped at 390 px) |
| Projects tab | Outlined cards with segmented progress and the next task | Tinted cards with icon tiles (read as dated); a plain list; large titles with a progress line |
| Habits on Today | One row that opens the Habits page | Small habit cards on Today (long names do not fit) |
| Upcoming | Fixed day circles and an agenda that scrolls to the tapped day | A calendar whose spacing changed with the selection |
| Tablet | Icon rail and a floating task panel | Three columns (sidebar, list, task always open) |

### D3. The task's facts
The existing requirement "What a task could have, in one Add row" changes: on a phone Do, Reminder and Project are always rows (quiet while unset, as in the prototype), within D5's three default facts; the other facts stay rows only once set, picked from "Add details". Removing a fact is the editor's existing Clear, which Priority now has too, rather than a second sheet with Change and Remove: one tap fewer and one pattern across the app. The sheet keeps its grouped list instead of tiles, which the shared menu already draws as a bottom sheet.

### D4. Patterns used
`docs/design-patterns.md`: Close or Done (the tablet panel's × is Close), One feature, one place (Notes, Habits and Calendar have one place: the Projects tab), Words on screen.

### D5. Interface budget
At most 2 rows of chrome above a list's first item (the top bar and the title block); the tab pill floats over the list and is not a row. A task shows at most 3 facts by default. Primary destinations stay 4. One vertical scroll region per screen.

### D6. The native bars
The iOS and Android frames draw the same pill: the person's three lists, then Projects, as icons, the current one in the accent on a raised pill. Search leaves the native bar because the page's own header has it. The frame learns this from the web app: `chrome` gains an optional `projects`, and `ShellTab` the value `projects` (both additive). A web app that does not send `projects` is from before this change and has no Search in its header, so its frame keeps Search last, and the frame never sends it the Projects tab. Before the first `chrome` the frame assumes Projects, so a cold start on a current server does not swap the last tab. On tablets the frames draw the web's touch layout too: a floating rail at the leading edge, the sidebar as a drawer from its menu button, and the task in a floating panel over the list (no more side-by-side panes at 900 dp). The iPad requirement still sits in the unarchived native-tablet-ios change, so its text is updated there.

### D7. Luce and Notte are the default themes
The maintainer chose the Calma finishes as the app's own light and dark themes everywhere (web, desktop, iOS, Android, Watch), not as extra themes. Luce: a near-white canvas (#f7f8fa) under white surfaces, ink text (#0e1116). Notte: night blue surfaces (canvas #080d1d, surface #0f1528 and up, the old lightness steps with a blue hue), cool grey text, and a brighter emerald for text and focus (#41d69a); buttons keep the light emerald with white text, so every accent's contrast pairs hold. The tokens stay in `index.css`; the theme documents, the derivation reference, the catalogue, the custom-accent vectors and the native kits are regenerated from it. The dot grid and the glow stay in the first-run setup only. The other built-in themes stay as they are; the catalogue's light themes move a little where the regenerated contrast pass asks for it.

## Risks / Trade-offs

- Icon-only tabs are less self-explaining → each has its accessible name, and the active tab carries the accent.
- The floating pill covers the end of a list → lists keep bottom padding equal to the pill's height.

## Data model impact

None.
