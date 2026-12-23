---
title: Design decisions
summary: "The design decisions taken for the app, newest first, each with its date and the change it came from, so a settled question is not reopened."
audience: developer
section: Internals
specs: [design-system]
screens: []
order: 33
---
# Design decisions

Each row is a design choice the maintainer made, newest first. Read this page before proposing a design: a question answered here is not asked again. To change a decision, add a row that says which one it replaces; a row is never edited away. Where a decision became a rule, the rule is in [Design patterns](design-patterns.md) or the [interface guide](interface-guide.md).

| Date | Decision | From |
| --- | --- | --- |
| 2026-12-23 | A label's optional icon replaces its dot in the sidebar and on its page, and shows before the name on its chips; icon-only chips on the phone and an icon kept out of the chips were rejected. | `label-icons`, #3495 |
| 2026-12-21 | The shortcuts printed beside menu items activate those items in the open menu. Explicit bindings take precedence over type-ahead, and ordinary arrows, Enter and Space keep their menu navigation and focused-item behavior. The Single-key shortcuts preference applies here too. | `menu-shortcuts` |
| 2026-12-19 | Notes are a home, then pages (Atlante): the list opens on Today, tasks from notes and pinned cards; a note is a page with one toolbar (Insert at its end) and a margin. The docked note beside the list was dropped; the prototype's "Collections" are called Projects, the app's own word. | `notes-atlas` |
| 2026-12-20 | A list of rows keeps to a 64 rem column, left-aligned, once its surface is 100 rem or wider; a centred column and a second pane on the right were rejected. Board, timeline and Columns keep the surface. | `wide-screen-list`, #3260 |
| 2026-12-20 | The desktop When editor offers the day's slots as a short list under the calendar in Do on (at most four); chips above the calendar were rejected. | `schedule-slots-desktop`, #3171 |
| 2026-12-20 | The planning list keeps a project's sections and indents subtasks under their parent; a saved view keeps its groups. | `plan-list-sections`, #3169 |
| 2026-12-18 | Notes are a list with two-line snippets beside the open note drawn as a writing sheet: tabs for the notes left open, a large title with project and labels as chips under it (not fields at the bottom), the text at reading width, Outline and Versions beside the sheet. On a phone, filter chips over the list and the same chips on the note page. "Pagina" (a tree in the sidebar) and "Quaderno" (journal week strip) were not chosen. | `notes-foglio` |
| 2026-12-18 | An open note shows what it can hold: an Insert bar of named blocks (Heading, Checklist, Callout, Formula, Diagram, Table, Note, Image, Recording, More for all of them) over the text, and a Details panel (a sheet on a phone) with Outline, Links, Versions and Info. The journal's month sits in the sidebar's Notes space. "Casa delle note" (a home page of cards) and "Binari" (a + beside every line, a tool rail) were not chosen. | `notes-studio` |
| 2026-12-18 | Quick add sets a reminder by touch with a bell after the Date tool, on every quick add with a tool row (the phone's sheet, a list's line, the native sheets): one row of one-tap presets (At due time, 15 min, 1 hour and 1 day before while the line has a due, Tomorrow 09:00) and Custom…, which starts the reminder word. A pick writes reminder words into the line, as the Date tool writes date words. Chosen over a bell with a small picker and a Remind me row in the Date tool. | `quick-add-reminder`, #3059 |
| 2026-12-18 | Widgets on a home screen show the day as a ring (done of all) with the next task first and a Done button; the Lock Screen and the Apple Watch show it as a dial (tasks with a time as dots on the clock, the minutes to the next). Chosen from a prototype over "Calma" (plain lists everywhere) and the dial everywhere. | `widget-ring-dial` |
| 2026-12-18 | A request form can have a look of its own: a logo (PNG or JPEG), the name beside it, an introduction and a colour, all optional. The page stays sober: logo and name on top, then the form's name, the introduction and the form on the page's background, the colour only on the Send button, links and focus, derived as a custom accent so it stays readable in light and dark. Chosen from a prototype over a coloured band behind the heading and a two-column page with a tinted panel. | `desk-form-look` |
| 2026-12-18 | A background picture of your own is one Appearance row: Off, Veil (blurred behind the whole app) or Header (behind a day page's title), off by default, Header first chosen. Its strength is fixed: no opacity slider. Chosen from a prototype over "Rest" (the picture only when Today is empty). | `background-picture`, #3193 |
| 2026-12-17 | On a phone the tab bar and the round add button stay in place while the page scrolls, at full size, with no animation; the bar no longer minimises and the button no longer slides away (replaces phone-v2 D6). The bell stays in the menu (replaces "the bell only while unread" of 2026-12-16). | `calm-steady-bar`, `calm-mobile` |
| 2026-12-16 | The phone is "Calma": four icon tabs (Today, Upcoming, Inbox, Projects) in a floating pill beside a round New task button, search top-left, the bell only while unread, one quiet line under each task. Light finish "Luce", dark finish "Notte". Chosen over "Una riga" (no tab bar) and "Posti" (a home of tiles); four labelled tabs were rejected as cramped. | `calm-mobile` |
| 2026-12-16 | On a phone, Projects shows outlined cards with segmented progress and the next task; Notes, Habits and Calendar are tiles after them, only while on. Tinted cards with icon tiles were rejected as dated. | `calm-mobile` |
| 2026-12-16 | On a phone, habits are one row on Today that opens the Habits page; habit cards on Today were rejected because long names do not fit. | `calm-mobile` |
| 2026-12-16 | On a tablet, the tabs are a floating icon rail and a task opens in a floating panel; three columns with the task always open was rejected. | `calm-mobile` |
| 2026-12-16 | The app's default themes are Calma "Luce" (near-white canvas, ink text) and "Notte" (night blue surfaces, bright emerald text) on every platform, Watch included; offered only as extra themes, or only on phones and tablets, was rejected. | `calm-mobile` |
| 2026-12-16 | The first run is a full-page setup on one dark stage ("Notte": night blue, a dot grid, an accent glow, large tight Inter), chosen over a warm paper look with a serif ("Alba") and a ruled notebook ("Carta"). It runs Welcome, How do you work?, What is it for? (starts that preselect features), Turn on what you need, It's all set (with the support links). It replaces the start guide's first opening and the welcome note's. | `full-page-setup` |
| 2026-12-15 | Design is planned in the workbench, not in Figma: a new screen or pattern is first a proposal under Proposals, chosen by the maintainer, then built. | `design-guide` |
| 2026-12-15 | Settings → Features is one list of setting rows, each feature once, grouped Planning, Work, Notes and habits. "Plan" was rejected as a group name because it clashes with the Plan screen. | `features-one-list`, #3016 |
| 2026-12-15 | Habits is one row: on turns on the workspace's switch too (for someone who may), off turns off only the person's own preference. | `features-one-list`, #3016 |
| 2026-12-15 | Tiles with one line stay in the start guide's Add more and the footer sheet; Settings keeps rows. | `features-one-list`, #3016 |
| 2026-12-15 | What else OpenTodo can do is reached from a `blocks` icon button with a count beside the bell in the sidebar footer. A "7 more features" row among the destinations was rejected: that area is for places, not nudges. | `start-guide-discovery`, #3017 |
| 2026-12-15 | The start guide runs task, then Add more (tiles with one line each), then How you work. Suggestions (a habit, a repeat) are offered once per account. | `start-guide-discovery`, #3017 |
| 2026-12-15 | A new account starts with the core; the other features are switched on when wanted. | `simple-core`, #2981 |
| Earlier | A button that only dismisses says Close, never Done. | #801 |
