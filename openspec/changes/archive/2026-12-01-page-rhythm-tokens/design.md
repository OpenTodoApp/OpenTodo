# Design

## Context

`PageBody` gave every page `px-4 md:px-8`; `PageHeader` had no top padding and a 46 px row; `TaskListView` did not use `PageBody` and added `py-5` with a `--page-head-top` variable so its sticky header could stick 20 px down with a pseudo-element painting the gap. Settings wrapped its header in its own `px-4 md:px-8` and its page column in `lg:px-16 lg:pt-10`. Five other places repeated the 32 px by hand.

## Decisions

### D1: The rhythm is five spacing tokens in the theme
`@theme { --spacing-page-gutter; --spacing-page-top; --spacing-page-row; --spacing-page-gap; --spacing-page-section }` (`page-section` is only the room above a page column's first section, Settings beside its pane; the room between sections stays with each page) in `index.css`, plain `@theme` (not `inline`), so Tailwind emits `px-page-gutter`, `-mx-page-gutter`, `pt-page-top`, `min-h-page-row`, `mb-page-gap` that read the variable, and the gutter changes from 1 rem to 1.5 rem in one `@media (min-width: 48rem)` rule. Views name the token, never a number.
- Rejected: a `--page-pad` custom property used through arbitrary values (`px-(--page-pad)`) — longer to write, invisible to Tailwind's spacing scale and its negative and inset utilities.
- Rejected: `.page-gutter` component classes — one more vocabulary beside the utilities, and the negative margin of the sticky header and the quick add's painted gutter would each need their own class.

### D2: 24 px gutter, 8 px above a 40 px row
The sidebar toggle (28 px, pulled 4 px into the gutter) then sits 20 px from the surface's left edge and 12 px from its top: the corner is balanced, and the title, the first row and the header's last action share the gutter. 40 px still holds the 28 px controls with their touch targets (`touch-target` extends them on a coarse pointer); a wrapped header (a long calendar range in German) keeps `py-1` between its lines. The phone keeps 16 px.
- Rejected: 0 px above the row on every page (Labels today) — the toggle then touches the 9 px the row leaves, closer to the top than to the side.
- Rejected: keeping 32 px with less above — the side room is what reads as wasted on a 1280 px screen beside a 256 px sidebar.

### D3: The room above the header belongs to the sticky header
The header carries `pt-page-top` and sticks at `top-0`, so when the list scrolls under it nothing shows in the 8 px above the row; the `--page-head-top` variable and its painted pseudo-element go. The list's wrapper keeps only the gutter and the bottom padding. The gap is 12 px: 8 px let a bordered first element (the Statistics cards, the Loop card) nearly touch the header's hairline. A day page's head (no hairline) ends with `pb-1 mb-page-gap`, 16 px; its title follows the 40 px top row with 8 px.
- Rejected: top padding on `PageBody` — a sticky header inside it would stick under that padding and let rows show above it.

### D4: Display mode is a menu item
Today's and Upcoming's headers had Filter, Display mode, Display options, the menu and Help. Display mode is a rare, whole-screen switch, already a menu item on a phone, in a project's menu and in a saved view's menu, so it joins the header menu (`useListMenu`) after the phone's items, before the briefing toggle. The menu skips it when the phone's items already carry it, so it is never listed twice.
- Rejected: keeping the icon and hiding Help — Help is the one action every page has in the same place.

### D5: A source check keeps the views on the tokens
`pageRhythm.test.tsx` reads every `.ts` and `.tsx` under `app/` (not the display and public pages, which have no shell) and fails, naming the file and the classes, on a page-scale side padding with a wider one from a breakpoint in either order (`px-4 md:px-8`, `md:px-8 px-4`), a negative side margin on a sticky bar on the page's background (`sticky -mx-4 bg-canvas`) or from a breakpoint (`md:-mx-8`), a painted inset into the gutter (`-inset-x-8`), Settings' old `lg:px-16`, or `page-head-top`. Component padding (`px-2 lg:px-3`, a card's `px-4 sm:px-6`), a dialog footer that bleeds its own padding on the surface, a fixed layer and the conversation tabs (which span their section's own 16 px) are left alone; the test lists those cases.

### D6: Settings' pane is 240 px
The pane's controls start at the gutter (24 px) instead of 12 px; to keep the names' room ("End-to-end encryption") the pane grows by the same 12 px, from 228 to 240 px, so every row is as wide as before. German's "Ende-zu-Ende-Verschlüsselung" was already cut at 228 px and stays cut with its full accessible name; showing it whole would take a pane of about 300 px.
- Rejected: 300 px for the German name — it takes 60 px from every page in every language.

## Pages audited

All pages render `PageHeader` inside `PageBody` or the list wrapper. Before: the lists (Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned, a label, a place, a project) started their header 20 px lower than every other page; Settings' page column had 64 px sides and 40 px top and its pane 12 px; the task page, the routine editor, the loading screen, the notes graph and the sticky quick add set 32 px by hand. After: all of them follow D1–D3. Pages whose header holds a back button or an icon before the title (Loop, Next, Waiting, Statistics, Review, Focus, Process the Inbox, the Settings breadcrumb) keep the same gutter; only the title moves right of that control.

## Data model, size, budget

No data, op or server change. No dependency; the CSS adds five variables. The interface budget is unchanged: the same rows of chrome, one fewer header button on Today and Upcoming.

## Risks

Every story baseline with a page header moves by a few pixels; they are regenerated from the UI baselines workflow.
