# Design

## Context

The desktop web app (`web/src/app`) shares the row (`task-list-presentation`), the page template and the sidebar (`app-shell`) with every list. A clickable prototype of the whole desktop app was built outside the repository in three directions and reviewed with the maintainer on 2026-12-24 (canvas "OpenTodo: nuova UI desktop, tre direzioni", pages "B · Precisa e calma", "A · Calma ovunque" and "Tre direzioni").

## Goals / Non-Goals

**Goals:**
- One look across pages on a computer: the same header, the same row, the same quiet group headers.
- Dense enough for long lists, without feeling crowded: a column shows only when a row of the list has something to put there.

**Non-Goals:**
- The phone, the touch tablet and the native shells (calm-mobile stays as it is).
- New features or new data.

## Decisions

### D1. The proposal stories
`web/src/proposals/calm-precise-desktop.stories.tsx`, under **Proposals/calm-precise-desktop**: Desktop: Today, Desktop: Project, Desktop: Task beside the list, Desktop: Reminder line. Each story is the chosen alternative.

### D2. What was chosen, and over what
| Question | Chosen | Rejected |
| --- | --- | --- |
| Direction | "B · Precisa", calmer: one line per task, columns only when used, Calma's colours and spacing | "A · Calma ovunque" (centred column, a quiet second line under each task, task in a floating panel); "C · Un foglio solo" (the task opens in place as a card) |
| Header | The compact header on every page from 768 px | The large title on Today and Upcoming only (two templates) |
| Time | In the When slot at the row's end | A time column before the title (shifted every title by its width) |
| Group headers | Muted label, plain count, hairline | Filled 32 px bars with a count pill |
| Reminder | One line at the foot of the list with D and H | A toast with six buttons over the list |
| Opening a task | Beside the list, facts in a column on the right | As a separate page (still available as a choice, and through Expand) |

### D3. What stays as it is
The sidebar keeps its More row after the primary destinations and its Labels and Views groups (closed by default, shown only once used): the prototype had none to show, and moving them is not needed for the calm. The brand line and the bell stay in the footer. Habits stay pills on Today (today-habits-pills).

### D4. Patterns used
`docs/design-patterns.md`: Close or Done (the docked panel's ×), Words on screen. New decision rows in `docs/design-decisions.md`: one header on every desktop page; the time in the When slot; reminders in the list's footer line on desktop; the side panel as the default.

### D5. Interface budget
At most 2 rows of chrome above a list's first item: the header row, and on Today the briefing line while it is on (New task is the list's first row, as today). A docked task shows 3 facts by default. Six primary sidebar destinations, unchanged. Scroll regions: the sidebar, the list and the panel (3).

### D6. The default of `task_open`
An empty `task_open` now means `panel`. People who chose "As a page" keep it; people who never chose see tasks beside the list from 1024 px. No operation is written: only the reading of an empty value changes, so older clients keep opening pages until they update.

## Risks / Trade-offs

- Titles cut on one line → the whole title is in the tooltip, the accessible name and the panel; long titles were the exception in the review.
- The panel as the default narrows the list → the label and estimate slots already drop under 56 and 48 rem, so the title keeps its room.

## Data model impact

None. No dependency is added, so image size and memory are unchanged.
