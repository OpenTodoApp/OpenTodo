// The shortcut registry (OpenSpec change ux-overhaul, keyboard-shortcuts "One
// shortcut registry with scopes", design D5): every keyboard shortcut declared once,
// with its keys, its scope and the section it is listed under. The dispatcher in
// `web/src/app/shortcuts` resolves a key press against this table and the scopes
// on screen; the `?` cheat sheet, the keyboard guide (`make docs` writes it into
// docs/keyboard.md) and the command palette's shortcut column read the same rows,
// so the four never disagree. `shortcuts.test.ts` fails on two entries that bind
// the same keys in one scope, or in a scope and an ancestor scope, without an
// explicit `overrides`.

export type ShortcutSection = 'everywhere' | 'go' | 'tasks' | 'board' | 'calendar' | 'filter' | 'arrange' | 'trash' | 'triage' | 'focus' | 'notes' | 'habits' | 'people' | 'routines' | 'review' | 'display' | 'comments' | 'settings' | 'vim'

/**
 * Where a shortcut applies. The dispatcher runs the innermost active scope first:
 * `global` → `view` (one named view) → `list` | `calendar` → `board` | `timeline`
 * (a project's layouts) → `panel` → `editor`; `vim` sits on top of all of them
 * while the layer is on.
 */
export type ShortcutScope = 'global' | 'view' | 'list' | 'panel' | 'board' | 'timeline' | 'calendar' | 'editor' | 'vim'

/** One registry entry. */
export interface Shortcut {
  /** Stable id, `<scope or area>.<action>`; handlers register against it. */
  id: string
  /**
   * The chords that run the action, each as shown to people: `Shift+K`, `Ctrl+K`,
   * `⌘+K`, `Alt+Shift+↑`, `g i` (a sequence), `Esc`, `Space`. Alternatives of one
   * action are separate items and are shown joined by " / ".
   */
  keys: string[]
  /** What it does, the action first. */
  description: string
  /**
   * A short name (at most 24 characters) where space is short: the sequence spotlight
   * and the cheat sheet. Required for sequences. `Name|context` picks a catalog context.
   */
  label?: string
  section: ShortcutSection
  scope: ShortcutScope
  /** For the `view` scope: the route views it applies to. */
  views?: string[]
  /** The state it needs, shown after the keys in the sheet and the guide ("ticked tasks"). */
  when?: string
  /** Fires while a text field has focus (most shortcuts do not). */
  typing?: boolean
  /** Fires while a dialog is open (global shortcuts always do). */
  dialog?: boolean
  /** A global shortcut that must NOT fire while a dialog is open (undo/redo behind a modal). */
  notInDialog?: boolean
  /** Does not call `preventDefault` after running (the key keeps its default too). */
  passive?: boolean
  /** Handled by the control itself (an input's Enter, the notes editor's keymap), never by the dispatcher; listed for the sheet and the guide. */
  local?: boolean
  /** Ids this entry deliberately shadows: a sibling in the same scope or an entry in an ancestor scope. */
  overrides?: string[]
  /** A row of the sheet and the guide that is not a key: a gesture, a typing rule. Never dispatched. */
  note?: boolean
  /** Dispatched but not listed (the per-scope Escape chain; one row says "Esc"). */
  hidden?: boolean
}

/** Section titles of the sheet and the keyboard guide, in order. */
export const SHORTCUT_SECTIONS: { id: ShortcutSection; title: string }[] = [
  { id: 'everywhere', title: 'Everywhere' },
  { id: 'go', title: 'Go to a view' },
  { id: 'tasks', title: 'Tasks in a list' },
  { id: 'board', title: 'Board and timeline' },
  { id: 'calendar', title: 'Calendar' },
  { id: 'filter', title: 'Views and dashboards' },
  { id: 'arrange', title: 'Group and order' },
  { id: 'trash', title: 'Trash and projects' },
  { id: 'triage', title: 'Process the Inbox' },
  { id: 'focus', title: 'Focus' },
  { id: 'notes', title: 'Notes' },
  { id: 'habits', title: 'Habits' },
  { id: 'people', title: 'People' },
  { id: 'routines', title: 'Routine editor' },
  { id: 'review', title: 'Reviews' },
  { id: 'display', title: 'Display mode' },
  { id: 'comments', title: 'Comments and notes' },
  { id: 'settings', title: 'Settings' },
  { id: 'vim', title: 'Vim keybindings' },
]

/**
 * Which scopes a route view hosts: the conflict test uses it to tell whether a
 * `view` entry and a `list`, `board` or `calendar` entry can ever be active at the
 * same time (the Trash has no task list, so its `j` never meets the list's).
 */
export const VIEW_SCOPES: Record<string, ShortcutScope[]> = {
  inbox: ['list'], today: ['list'], upcoming: ['list'], anytime: ['list'], someday: ['list'], completed: ['list'], assigned: ['list'],
  project: ['list', 'board', 'timeline', 'calendar'], label: ['list'], filter: ['list'], view: ['list', 'board'], views: [], labels: [],
  // The Month view keys are its own `view` entries (month-and-timeline-views): it hosts no lane-and-blocks calendar.
  dashboard: [], day: ['calendar'], week: ['calendar'], month: [], quarter: [], plan: [], trash: [], feed: [], ask: [], import: [], settings: [], share: [], task: ['panel'], help: [],
  // Process the Inbox (inbox-triage): one card, no task list; its keys are `view` entries.
  triage: [],
  // Display mode (display-mode D5): no shell, no list; its keys are `view` entries.
  display: [],
  // The reviews (open-loops-method D6): the project walk's and Close the day's keys are
  // `view` entries; the step lists pause their list keys while the walk owns the keyboard.
  review: [],
  // Waiting (open-loops-method D9) is a list.
  waiting: ['list'],
  // Focus (focus-mode D7): one task and a timer, no list; Space, Enter, b, n and Esc are its `view` entries.
  focus: [],
  // Notes (notes-overview D7): the page's own list of notes, not a task list; `q` and `/` are its `view` entries.
  notes: [],
  // Routines (routines-editor D13): the page's list and the editor's cards, no task list; the editor's keys are local.
  rules: [],
  // The theme editor (theme-editor D3): controls and an inert preview, no task list.
  'theme-editor': [],
  // Habits (habits-home D9): the habit rows, not a task list; Space, Shift+Space and Enter are local to a row.
  habits: [],
  // People (people-in-bulk D4): its own rows, not a task list.
  people: [],
}

/** The scopes an entry in `scope` shadows when it binds the same keys (`vim` shadows every scope). @internal */
export const SCOPE_ANCESTORS: Record<ShortcutScope, ShortcutScope[]> = {
  global: [],
  view: ['global'],
  list: ['view', 'global'],
  calendar: ['view', 'global'],
  board: ['list', 'view', 'global'],
  timeline: ['list', 'view', 'global'],
  panel: ['board', 'timeline', 'list', 'calendar', 'view', 'global'],
  editor: ['panel', 'board', 'timeline', 'list', 'calendar', 'view', 'global'],
  vim: ['editor', 'panel', 'board', 'timeline', 'list', 'calendar', 'view', 'global'],
}

/** Every shortcut, in the order the sheet and the guide list them within a section. */
export const SHORTCUTS: Shortcut[] = [
  // ---- everywhere
  { id: 'global.palette', keys: ['Ctrl+K', '⌘+K'], description: 'Search and commands: find any task, project, label, view or setting, or run a command by name (also while typing, except in notes)', section: 'everywhere', scope: 'global', typing: true, dialog: true },
  // Global since moments-and-onboarding D11: a list's own quick add where there is one, else the command bar in Add mode.
  { id: 'list.quick-add', keys: ['q'], description: 'Quick add a task (the command bar in Add mode on screens without a quick add)', section: 'everywhere', scope: 'global' },
  { id: 'list.quick-add-bar', keys: ['Shift+Q'], description: 'Quick add a task in the command bar from any screen, with the screen\'s defaults', section: 'everywhere', scope: 'global' },
  // The command bar's prefixes (moments-and-onboarding D7): characters typed into the bar, not shortcuts.
  { id: 'note.bar-prefixes', keys: ['+ · > · ? (first character in the command bar)'], description: 'Add a task, run a command, ask the assistant; the same character again returns to Search', section: 'everywhere', scope: 'global', note: true },
  { id: 'palette.add-task', keys: ['Ctrl+Enter', '⌘+Enter'], description: 'In the command bar: add what you typed as a task', section: 'everywhere', scope: 'global', local: true },
  { id: 'palette.add-open', keys: ['Shift+Enter'], description: 'In the command bar\'s Add mode: add the task and open it', section: 'everywhere', scope: 'global', local: true },
  { id: 'palette.fields', keys: ['↓', '↑'], description: 'In the command bar\'s Add mode: move over the fields; Tab edits the highlighted one', section: 'everywhere', scope: 'global', local: true },
  // Inside quick add's line (quick-add-notes D2); the command bar keeps Shift+Enter for add and open.
  // #3138: the list's line and the command bar's Add mode alike; the bar keeps Shift+Enter too.
  { id: 'quickadd.add-open', keys: ['Ctrl+Enter', '⌘+Enter'], description: 'In quick add: add the task and open it', section: 'everywhere', scope: 'global', local: true },
  { id: 'quickadd.notes', keys: ['Shift+Enter'], description: 'In quick add: write notes under the title; Enter adds the task with them', section: 'everywhere', scope: 'global', local: true },
  { id: 'global.assistant', keys: ['Shift+I'], description: 'Open the assistant (when the server owner has turned it on): ask about your tasks, review proposed changes; Enter sends, Esc closes', section: 'everywhere', scope: 'global' },
  { id: 'assistant.review', keys: ['Enter', 'Esc'], description: 'Apply the checked changes / discard the proposal; Space toggles an item', section: 'everywhere', scope: 'global', local: true, when: 'proposed changes', overrides: ['list.open', 'list.escape', 'calendar.escape', 'month.open', 'month.escape', 'plan.open', 'plan.escape', 'feed.open', 'dashboard.open', 'trash.confirm', 'trash.escape', 'dashboard.escape', 'share.escape', 'panel.escape', 'task.escape', 'routines.escape', 'list.archive-offer'] },
  { id: 'assistant.proposal-move', keys: ['Alt+↑', 'Alt+↓'], description: 'In a proposal’s calendar: move the focused item one day earlier / later (Alt+← and Alt+→ too); dragging it to a day does the same', section: 'everywhere', scope: 'global', local: true, when: 'proposed item in a calendar', overrides: ['list.move-up', 'list.move-down'] },
  { id: 'list.dictate', keys: ['Shift+V'], description: 'Dictate into quick add (turn voice capture on in Settings first); Esc or a pause stops, Enter saves', section: 'everywhere', scope: 'list' },
  { id: 'list.dictate-stop', keys: ['Esc'], description: 'Stop dictating', section: 'everywhere', scope: 'list', hidden: true, typing: true, overrides: ['list.escape', 'panel.escape'] },
  { id: 'global.row-menu', keys: ['.', 'Shift+F10', 'Menu'], description: 'Open the menu of the focused row: a label, view, section heading or project', section: 'everywhere', scope: 'global', local: true },
  { id: 'section.delete', keys: ['Delete', 'Backspace'], description: 'Delete the section; it asks first, and Undo restores it', section: 'everywhere', scope: 'global', local: true, when: 'focused section heading', overrides: ['list.delete'] },
  { id: 'labels.rename', keys: ['F2'], description: 'Rename the label in place; Alt+↑ / Alt+↓ move it, Alt+Shift+↑ / ↓ to the top / bottom', section: 'everywhere', scope: 'view', views: ['labels'], local: true, when: 'focused label' },
  { id: 'list.escape', keys: ['Esc'], description: 'Close the panel or the picker, else clear the selection', section: 'everywhere', scope: 'list', typing: true },
  { id: 'global.help', keys: ['?'], description: 'Toggle this cheat sheet', section: 'everywhere', scope: 'global' },
  { id: 'global.sidebar', keys: ['['], description: 'Collapse or expand the sidebar (from 1024 px)', section: 'everywhere', scope: 'global' },
  { id: 'global.undo', keys: ['Ctrl+Z', '⌘+Z'], description: 'Undo the last change', section: 'everywhere', scope: 'global', notInDialog: true },
  { id: 'global.redo', keys: ['Ctrl+Shift+Z', '⌘+Shift+Z', 'Ctrl+Y'], description: 'Redo the change undone last', section: 'everywhere', scope: 'global', notInDialog: true },

  // ---- go to
  { id: 'go.inbox', keys: ['g i'], label: 'Inbox', description: 'Go to Inbox', section: 'go', scope: 'global' },
  { id: 'go.today', keys: ['g t'], label: 'Today', description: 'Go to Today', section: 'go', scope: 'global' },
  { id: 'go.upcoming', keys: ['g u'], label: 'Upcoming', description: 'Go to Upcoming', section: 'go', scope: 'global' },
  { id: 'go.anytime', keys: ['g n'], label: 'Anytime', description: 'Go to Anytime', section: 'go', scope: 'global' },
  { id: 'go.someday', keys: ['g o'], label: 'Someday', description: 'Go to Someday', section: 'go', scope: 'global' },
  { id: 'go.assigned', keys: ['g a'], label: 'Assigned to me', description: 'Go to Assigned to me', section: 'go', scope: 'global' },
  { id: 'go.completed', keys: ['g c'], label: 'Completed', description: 'Go to Completed', section: 'go', scope: 'global' },
  { id: 'go.labels', keys: ['g l'], label: 'Labels', description: 'Go to Labels', section: 'go', scope: 'global' },
  { id: 'go.projects', keys: ['g Shift+P'], label: 'All projects', description: 'Go to All projects: every project with its health, find a project, archived projects', section: 'go', scope: 'global' },
  { id: 'go.filter', keys: ['g f'], label: 'New view', description: 'Open New view: build a query, then save it as a view', section: 'go', scope: 'global' },
  { id: 'go.views', keys: ['g v'], label: 'Views', description: 'Go to Views: built-in views, saved views and dashboards', section: 'go', scope: 'global' },
  // The start view (start-view-key-next-date D1): `g v` is Views, so the start view takes the shifted V.
  { id: 'go.start', keys: ['g Shift+V'], label: 'Start view', description: 'Go to your start view: the screen this device opens on launch', section: 'go', scope: 'global' },
  { id: 'go.day', keys: ['g d'], label: 'Day', description: 'Go to the Calendar as Day (the sidebar opens it as last used)', section: 'go', scope: 'global' },
  { id: 'go.week', keys: ['g w'], label: 'Week', description: 'Go to the Calendar as Week', section: 'go', scope: 'global' },
  { id: 'go.month', keys: ['g m'], label: 'Month', description: 'Go to the Calendar as Month', section: 'go', scope: 'global' },
  { id: 'go.quarter', keys: ['g q'], label: 'Quarter', description: 'Go to the Calendar as Quarter: three months at a glance', section: 'go', scope: 'global' },
  // The Plan (planner-view D1): `g p` is the Inbox's triage and `g Shift+P` All projects, so the Calendar's plan takes the shifted C.
  { id: 'go.plan', keys: ['g Shift+C'], label: 'Plan', description: 'Go to the Calendar as Plan: the next days as columns with their capacity', section: 'go', scope: 'global' },
  { id: 'go.trash', keys: ['g x'], label: 'Trash', description: 'Go to the Trash', section: 'go', scope: 'global' },
  { id: 'go.triage', keys: ['g p'], label: 'Process Inbox', description: 'Process the Inbox one task at a time', section: 'go', scope: 'global' },
  { id: 'go.feed', keys: ['g h'], label: 'Updates', description: 'Go to Updates: what changed in your shared projects', section: 'go', scope: 'global' },
  { id: 'go.ask', keys: ['g k'], label: 'Assistant', description: 'Go to the Assistant page: the conversation and its skills (when the assistant is on)', section: 'go', scope: 'global' },
  { id: 'go.settings', keys: ['g s'], label: 'Settings', description: 'Go to Settings', section: 'go', scope: 'global' },
  { id: 'go.import', keys: ['g Shift+I'], label: 'Import data', description: 'Go to Settings → Data → Import data', section: 'go', scope: 'global' },
  { id: 'go.help', keys: ['g ?'], label: 'Help', description: 'Open Help: the user guide, offline, with search', section: 'go', scope: 'global' },
  // Weekly review and Statistics (stats-and-review).
  { id: 'go.review', keys: ['g r'], label: 'Review', description: 'Go to the weekly Review', section: 'go', scope: 'global' },
  { id: 'go.stats', keys: ['g Shift+S'], label: 'Statistics', description: 'Go to Statistics: what you completed, created and let slip', section: 'go', scope: 'global' },
  { id: 'go.waiting', keys: ['g Shift+W'], label: 'Waiting|method', description: 'Go to Waiting: what is assigned to someone else or blocked', section: 'go', scope: 'global' },
  // Close the day (close-the-day D6): `g d` is the Day calendar and `Shift+D` alone duplicates in a list; a `g` sequence meets neither.
  { id: 'go.close', keys: ['g Shift+D'], label: 'Close the day', description: 'Close the day: how it went, carry over what is left, a line for tomorrow', section: 'go', scope: 'global' },
  // Habits (habits-home D9): `g h` is Updates, so the screen takes the shifted H; it does nothing while Habits is off.
  { id: 'go.habits', keys: ['g Shift+H'], label: 'Habits', description: 'Go to Habits: your habits, their last seven days and a check button, and the sidebar shows your habits (while Habits is on)', section: 'go', scope: 'global' },
  // Goals and People (space-switch-keys D1): every space of the sidebar's switch has a key; `g g` is vim's first task and `g p` Process Inbox. Off, they do nothing.
  { id: 'go.goals', keys: ['g Shift+G'], label: 'Goals', description: 'Go to Goals (while Goals is on)', section: 'go', scope: 'global' },
  { id: 'go.people', keys: ['g Shift+O'], label: 'People', description: 'Go to People (while People is on)', section: 'go', scope: 'global' },
  // The space switch by position (space-switch-digits D1): `g 1` is the first space that is on, `g 5` the fifth; a position with no space does nothing.
  { id: 'go.space1', keys: ['g 1'], label: 'Space 1', description: 'Go to the first space of the sidebar’s switch', section: 'go', scope: 'global' },
  { id: 'go.space2', keys: ['g 2'], label: 'Space 2', description: 'Go to the second space of the sidebar’s switch', section: 'go', scope: 'global' },
  { id: 'go.space3', keys: ['g 3'], label: 'Space 3', description: 'Go to the third space of the sidebar’s switch', section: 'go', scope: 'global' },
  { id: 'go.space4', keys: ['g 4'], label: 'Space 4', description: 'Go to the fourth space of the sidebar’s switch', section: 'go', scope: 'global' },
  { id: 'go.space5', keys: ['g 5'], label: 'Space 5', description: 'Go to the fifth space of the sidebar’s switch', section: 'go', scope: 'global' },
  { id: 'go.focus', keys: ['g Shift+F'], label: 'Focus', description: 'Go to Focus: one task, a timer, a break when you need one', section: 'go', scope: 'global' },
  // Daily notes (daily-notes D5): `j` for journal; it does nothing while Daily notes is off.
  { id: 'go.dailyNote', keys: ['g j'], label: 'Today\'s note', description: 'Open today\'s note (while Daily notes is on)', section: 'go', scope: 'global' },
  // Notes (notes-overview D7): `g n` is Anytime, so the page takes `g e`.
  { id: 'go.notes', keys: ['g e'], label: 'Notes', description: 'Go to Notes: every note with search, and the sidebar shows your notes', section: 'go', scope: 'global' },
  // Resurface (notes-resurface D5): `b` for "bring back".
  { id: 'go.resurface', keys: ['g b'], label: 'Resurface', description: 'Go to Resurface: a few older notes, one at a time', section: 'go', scope: 'global' },
  { id: 'go.find', keys: ['g /'], label: 'Find in sidebar', description: 'Find a project, label or filter in the sidebar (opens the sidebar when it is collapsed or a drawer)', section: 'go', scope: 'global' },

  // ---- tasks in a list
  { id: 'list.down', keys: ['j', '↓'], description: 'Move the selection down', section: 'tasks', scope: 'list' },
  { id: 'list.up', keys: ['k', '↑'], description: 'Move the selection up', section: 'tasks', scope: 'list' },
  { id: 'list.open', keys: ['Enter'], description: 'Open the selected task; accept "complete parent too?"', section: 'tasks', scope: 'list' },
  { id: 'list.complete', keys: ['c'], description: 'Complete / reopen the selected task (and its subtasks), or the ticked tasks', section: 'tasks', scope: 'list' },
  { id: 'list.wont-do', keys: ['w'], description: "Close the selected task, or the ticked tasks, as Won't do; on a Won't do task, reopen it", section: 'tasks', scope: 'list' },
  { id: 'list.add-subtask', keys: ['a'], description: 'Add a subtask to the selected task', section: 'tasks', scope: 'list' },
  { id: 'list.assign', keys: ['Shift+A'], description: 'Assign the selected task, or the ticked tasks (type to find a member, Enter assigns)', section: 'tasks', scope: 'list' },
  { id: 'list.indent', keys: ['Tab'], description: 'Indent the selected task under the previous sibling', section: 'tasks', scope: 'list' },
  { id: 'list.outdent', keys: ['Shift+Tab'], description: 'Outdent the selected task', section: 'tasks', scope: 'list' },
  { id: 'list.move-up', keys: ['Alt+↑'], description: 'Move the selected task, or the focused sidebar project, one place up within its list (it stays selected)', section: 'tasks', scope: 'list' },
  { id: 'list.move-down', keys: ['Alt+↓'], description: 'Move it one place down', section: 'tasks', scope: 'list' },
  { id: 'list.move-top', keys: ['Alt+Shift+↑'], description: 'Move it to the top of its list', section: 'tasks', scope: 'list' },
  { id: 'list.move-bottom', keys: ['Alt+Shift+↓'], description: 'Move it to the bottom of its list', section: 'tasks', scope: 'list' },
  { id: 'note.drag', keys: ["Drag (touch: drag the row's grip, or press and hold the row, then move)"], description: 'Reorder tasks in project lists, boards, the Inbox, Today and Upcoming, and projects in the sidebar; drop on the middle of a row to nest it; Esc cancels', section: 'tasks', scope: 'list', note: true },
  { id: 'note.swipe', keys: ['Swipe a task (touch)'], description: 'Right completes, left schedules; the same two actions start the task\'s menu', section: 'tasks', scope: 'list', note: true },
  { id: 'note.hold', keys: ['Press and hold the grip (touch)'], description: "Tick the task and show every checkbox (a tap on the grip at the row's edge does the same); Select tasks in the page menu does the same, Close hides them", section: 'tasks', scope: 'list', note: true },
  { id: 'note.sorted-views', keys: ['Assigned, Completed, filters'], description: 'Sorted by date (or their own rule): no Alt moves there', section: 'tasks', scope: 'list', note: true },
  // Expanded rows (row-expand D1): → shows more, ← shows less; the details open after folded subtasks unfold and close before they fold.
  { id: 'list.expand', keys: ['→'], label: 'Show details', description: 'Show the details of the selected task under its row (unfold its subtasks first when they are folded), or the sub-projects of the focused sidebar project', section: 'tasks', scope: 'list' },
  { id: 'list.collapse', keys: ['←'], label: 'Hide details', description: 'Hide the details of the selected task, else fold its subtasks (or go to its parent), or the sub-projects of the focused sidebar project', section: 'tasks', scope: 'list' },
  { id: 'project.move', keys: ['m'], description: 'Move the current project under another project or to the top level', section: 'trash', scope: 'view', views: ['project'] },
  // The Inbox's primary action (inbox-split D3): Process, one task at a time; `g p` still goes there from anywhere.
  { id: 'inbox.process', keys: ['p'], label: 'Process', description: 'In the Inbox: process its tasks one at a time', section: 'tasks', scope: 'view', views: ['inbox'] },
  { id: 'project.view-mode', keys: ['v'], description: 'Cycle the current project through list, board, timeline and calendar (remembered per project on this device)', section: 'tasks', scope: 'view', views: ['project'] },
  { id: 'project.share', keys: ['Shift+S'], description: 'Share the current project: add members by email, change roles, remove, leave, transfer', section: 'tasks', scope: 'view', views: ['project'] },
  // Custom fields (custom-fields): define the project's fields; editors and above.
  { id: 'project.fields', keys: ['Shift+F'], description: 'Manage the custom fields of the current project: add, rename, reorder, delete', section: 'tasks', scope: 'view', views: ['project'] },
  // The project note (project-notes D4): Shift+P is free in every scope a project hosts; Shift+N defers a task.
  { id: 'project.note', keys: ['Shift+P'], description: 'Edit the current project’s note (Esc saves and closes it)', section: 'tasks', scope: 'view', views: ['project'] },
  { id: 'list.priority', keys: ['1', '2', '3', '4'], description: 'Set the priority of the selected task, or of the ticked tasks', section: 'tasks', scope: 'list' },
  { id: 'list.labels', keys: ['Shift+L'], description: 'Labels of the selected task, or of the ticked tasks (type to find, Enter adds or creates); or drag the task onto a label in the sidebar', section: 'tasks', scope: 'list' },
  { id: 'list.edit-inline', keys: ['F2'], label: 'Edit in place', description: 'Edit the selected task\'s title in place (also click its selected title). Enter saves, Esc cancels, Shift+Enter opens the notes', section: 'tasks', scope: 'list' },
  { id: 'list.estimate', keys: ['e'], description: 'Edit the estimate of the selected task (type 20, 45m, 1h30; Enter)', section: 'tasks', scope: 'list' },
  // Time tracking (time-tracking D5): `y` is free in the list scope; the Inbox
  // triage's `y` is a view entry on a route without a task list.
  { id: 'list.track', keys: ['y'], description: 'Start or stop tracking time on the selected task', section: 'tasks', scope: 'list' },
  { id: 'list.deadline', keys: ['d'], description: 'Set the deadline of the selected task (type fri, 2026-11-06; Enter)', section: 'tasks', scope: 'list' },
  { id: 'list.blocked-by', keys: ['b'], description: 'Choose the tasks the selected task waits for (Blocked by)', section: 'tasks', scope: 'list' },
  { id: 'list.duplicate', keys: ['Shift+D'], description: 'Duplicate the selected task and its subtasks', section: 'tasks', scope: 'list' },
  { id: 'list.park', keys: ['n'], description: 'Park the selected task in Someday, or bring it back', section: 'tasks', scope: 'list' },
  { id: 'list.tick', keys: ['x', 'Space'], description: 'Tick the selected task for a bulk action (Space with Vim keybindings on)', section: 'tasks', scope: 'list' },
  { id: 'list.extend-down', keys: ['Shift+↓'], description: 'Extend the ticked range down', section: 'tasks', scope: 'list' },
  { id: 'list.extend-up', keys: ['Shift+↑'], description: 'Extend the ticked range up', section: 'tasks', scope: 'list' },
  { id: 'list.select-all', keys: ['Ctrl+A', '⌘+A'], description: 'Tick every task in the list', section: 'tasks', scope: 'list', when: 'once something is ticked' },
  { id: 'list.section-heading', keys: ['Shift+U'], description: 'Go up to the selected task’s section heading: . opens its menu, F2 renames it, Alt+↑ / Alt+↓ move it', section: 'tasks', scope: 'list' },
  { id: 'list.actions', keys: ['.'], description: 'Actions for the ticked tasks (or the selected one): complete, priority, labels, date, move, assign, Trash', section: 'tasks', scope: 'list', overrides: ['global.row-menu'] },
  // Date and project keys (date-and-move-keys, issue #3568): Todoist's T and V; `v` cycles a project's layout here.
  { id: 'list.date', keys: ['t'], description: 'Give the selected task, or the ticked tasks, a date (type fri, 3/11 or pick a day; Enter)', section: 'tasks', scope: 'list' },
  { id: 'list.move', keys: ['Shift+M'], description: 'Move the selected task, or the ticked tasks, to a project (type to find, Enter)', section: 'tasks', scope: 'list' },
  { id: 'list.defer', keys: ['Shift+N'], description: 'Defer the selected task: type its start date, Enter', section: 'tasks', scope: 'list' },
  { id: 'list.evening', keys: ['Shift+E'], description: 'Toggle This Evening on the selected task', section: 'tasks', scope: 'list' },
  { id: 'list.schedule', keys: ['s'], description: 'Schedule the selected task: Day view in placement mode', section: 'tasks', scope: 'list', overrides: ['filter.save'] },
  { id: 'list.row-actions', keys: ['Tab'], description: 'From a task, reach its Schedule, Priority and More actions (wide screens with a mouse; in a tree list Tab indents)', section: 'tasks', scope: 'list', local: true },
  { id: 'list.skip', keys: ['Shift+K'], description: 'Skip the current occurrence of the selected recurring task', section: 'tasks', scope: 'list', when: 'recurring task' },
  { id: 'list.detach', keys: ['Shift+O'], description: 'Recurring task: this occurrence only (standalone copy, series moves on)', section: 'tasks', scope: 'list' },
  { id: 'list.delete', keys: ['Delete', 'Backspace'], description: 'Move the selected task (and its subtasks), or the ticked tasks, to the Trash', section: 'tasks', scope: 'list' },
  { id: 'panel.zone', keys: ['z'], description: 'Fix a timed due to your time zone, or release it to a floating time', section: 'tasks', scope: 'panel', when: 'task panel open', overrides: ['board.fold'] },
  { id: 'panel.priority', keys: ['1', '2', '3', '4'], description: 'Set the priority of the open task while the panel has focus', section: 'tasks', scope: 'panel', hidden: true, overrides: ['list.priority'] },
  { id: 'panel.track', keys: ['y'], description: 'Start or stop tracking time on the open task while the panel has focus', section: 'tasks', scope: 'panel', hidden: true, overrides: ['list.track'] },
  { id: 'panel.skip', keys: ['Shift+K'], description: 'Skip the current occurrence of the open recurring task', section: 'tasks', scope: 'panel', hidden: true, overrides: ['list.skip'] },
  { id: 'panel.parent', keys: ['u'], description: 'Open the parent of the task in the panel', section: 'tasks', scope: 'panel', when: 'task panel open', overrides: ['task.parent', 'calendar.unschedule'] },
  { id: 'panel.escape', keys: ['Esc'], description: 'Close the panel', section: 'tasks', scope: 'panel', hidden: true, overrides: ['list.escape', 'calendar.escape', 'task.escape'] },
  // The task page (task-full-page): step through the list it was opened from, and back to it.
  { id: 'task.next', keys: ['j'], description: 'On a task page: open the next task of the list it was opened from', section: 'tasks', scope: 'view', views: ['task'] },
  { id: 'task.prev', keys: ['k'], description: 'On a task page: open the previous task of that list', section: 'tasks', scope: 'view', views: ['task'] },
  { id: 'task.escape', keys: ['Esc'], description: 'On a task page: back to the list, with the task selected where it was', section: 'tasks', scope: 'view', views: ['task'] },
  { id: 'task.parent', keys: ['u'], description: 'On a task page: open the parent task', section: 'tasks', scope: 'view', views: ['task'] },
  { id: 'task.rename', keys: ['F2'], description: 'On a task page: edit the title (Enter saves, Esc cancels)', section: 'tasks', scope: 'view', views: ['task'] },
  { id: 'task.complete', keys: ['c'], description: 'On a task page: complete or reopen the task', section: 'tasks', scope: 'view', views: ['task'] },
  { id: 'task.wont-do', keys: ['w'], description: "On a task page: close the task as Won't do, or reopen it", section: 'tasks', scope: 'view', views: ['task'] },
  { id: 'task.date', keys: ['t'], description: 'On a task page: set the date', section: 'tasks', scope: 'view', views: ['task'] },
  { id: 'task.deadline', keys: ['d'], description: 'On a task page: set the deadline', section: 'tasks', scope: 'view', views: ['task'] },
  { id: 'task.estimate', keys: ['e'], description: 'On a task page: edit the estimate', section: 'tasks', scope: 'view', views: ['task'] },
  { id: 'task.blocked-by', keys: ['b'], description: 'On a task page: add a task it waits for', section: 'tasks', scope: 'view', views: ['task'] },
  { id: 'list.archive-offer', keys: ['Enter'], description: 'Archive the project after completing its last task; any other key dismisses the offer', section: 'trash', scope: 'list', when: 'archive offered', overrides: ['list.open'] },

  // ---- board
  { id: 'board.column-prev', keys: ['h', '←'], description: 'Select the first task of the previous column; j / k move within a column', section: 'board', scope: 'board', overrides: ['list.collapse'] },
  { id: 'board.column-next', keys: ['l', '→'], description: 'Select the first task of the next column', section: 'board', scope: 'board', overrides: ['list.expand'] },
  { id: 'board.move-prev', keys: ['Shift+←'], description: 'Move the selected task to the previous column (it stays selected)', section: 'board', scope: 'board' },
  { id: 'board.move-next', keys: ['Shift+→'], description: 'Move the selected task to the next column', section: 'board', scope: 'board' },
  { id: 'board.fold', keys: ['z'], description: 'Fold or unfold the selected card’s column; on a folded column, unfold it', section: 'board', scope: 'board' },
  { id: 'board.add', keys: ['a'], description: 'Add a task to the selected task’s column', section: 'board', scope: 'board', overrides: ['list.add-subtask'] },
  { id: 'board.down', keys: ['j', '↓'], description: 'Select the next card in the column', section: 'board', scope: 'board', hidden: true, overrides: ['list.down'] },
  { id: 'board.up', keys: ['k', '↑'], description: 'Select the previous card in the column', section: 'board', scope: 'board', hidden: true, overrides: ['list.up'] },
  { id: 'board.indent', keys: ['Tab', 'Shift+Tab'], description: 'Nothing on a board: cards are not nested', section: 'board', scope: 'board', hidden: true, overrides: ['list.indent', 'list.outdent'], passive: true },

  // ---- timeline (a project's third layout, month-and-timeline-views; j / k / Enter stay the list's)
  { id: 'timeline.shift', keys: ['←', '→'], description: 'Timeline: move the selected task’s dates one day earlier / later', section: 'board', scope: 'timeline', overrides: ['list.collapse', 'list.expand'] },
  { id: 'timeline.deadline', keys: ['Shift+←', 'Shift+→'], description: 'Timeline: move the selected task’s deadline one day (from the do date when it has none)', section: 'board', scope: 'timeline' },
  { id: 'timeline.range-prev', keys: ['['], description: 'Timeline: show the previous week (or four with the week zoom)', section: 'board', scope: 'timeline', overrides: ['global.sidebar'] },
  { id: 'timeline.range-next', keys: [']'], description: 'Timeline: show the next week (or four)', section: 'board', scope: 'timeline' },
  { id: 'timeline.today', keys: ['t'], description: 'Timeline: back to today', section: 'board', scope: 'timeline', overrides: ['list.date'] },

  // ---- calendar
  { id: 'calendar.next', keys: ['j'], description: 'Select the next task (lane, then blocks)', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.prev', keys: ['k'], description: 'Select the previous task', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.nudge', keys: ['↑', '↓'], description: 'Move the selected task or event 15 minutes earlier / later (a lane task gets a time); with nothing selected, select the first item', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.shift-day', keys: ['←', '→'], description: 'Move the selected task or event one day earlier / later', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.span-end', keys: ['Shift+←', 'Shift+→'], description: 'Move the last day of the selected span; on a task without a time, Shift+→ makes it a two-day span', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.span-start', keys: ['Alt+Shift+←', 'Alt+Shift+→'], description: 'Move the first day of the selected span', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.estimate', keys: ['Shift+↑', 'Shift+↓'], description: 'Shorten / lengthen the selected task or event by 15 minutes', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.estimate-start', keys: ['Alt+Shift+↑', 'Alt+Shift+↓'], description: 'Start the selected task or event 15 minutes earlier / later, keeping the end', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.unschedule', keys: ['u'], description: 'Unschedule the selected task (keep the date)', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.place', keys: ['p'], description: 'Placement mode for the selected task: arrows move the ghost, Enter places it, Esc cancels', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.open', keys: ['Enter'], description: 'Open the selected task', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.add-to-slot', keys: ['Shift+Enter'], description: 'While placing over a slot: add the task to the slot', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.edit-estimate', keys: ['e'], description: 'Edit the estimate of the selected task', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.complete', keys: ['c'], description: 'Complete the selected task', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.delete', keys: ['Delete', 'Backspace'], description: 'Delete the selected event of a connected calendar (Undo for 8 seconds)', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.quick-add', keys: ['q'], description: 'In Day and Week: add a task to do on the focused day (the selected task\'s day, else today)', section: 'calendar', scope: 'calendar', overrides: ['list.quick-add'] },
  { id: 'calendar.range-prev', keys: ['['], description: 'Previous day or week', section: 'calendar', scope: 'calendar', overrides: ['global.sidebar'] },
  { id: 'calendar.range-next', keys: [']'], description: 'Next day or week', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.today', keys: ['t'], description: 'Back to today', section: 'calendar', scope: 'calendar' },
  { id: 'calendar.escape', keys: ['Esc'], description: 'Cancel placing or a drag, close the "+N" list or the panel, else clear the selection', section: 'calendar', scope: 'calendar', hidden: true, typing: true },
  // The Month view (month-and-timeline-views): a grid of due dates with a focused day, no lane or blocks.
  { id: 'month.move', keys: ['←', '→', '↑', '↓'], description: 'In Month: move the focused day; with a task selected, move it a day or a week (keeps its time)', section: 'calendar', scope: 'view', views: ['month'] },
  // A selected span's ends (multi-day-tasks D4) come before moving the focused day; with anything else selected Shift+←/→ still moves the focus.
  { id: 'month.span-end', keys: ['Shift+←', 'Shift+→'], description: 'In Month: move the last day of the selected span; on a task without a time, Shift+→ makes it a two-day span', section: 'calendar', scope: 'view', views: ['month'], overrides: ['month.focus'] },
  { id: 'month.span-start', keys: ['Alt+Shift+←', 'Alt+Shift+→'], description: 'In Month: move the first day of the selected span', section: 'calendar', scope: 'view', views: ['month'] },
  { id: 'month.focus', keys: ['Shift+←', 'Shift+→', 'Shift+↑', 'Shift+↓'], description: 'In Month: move the focused day while a task is selected', section: 'calendar', scope: 'view', views: ['month'], hidden: true },
  { id: 'month.next', keys: ['j'], description: 'In Month: select the next task of the month', section: 'calendar', scope: 'view', views: ['month'] },
  { id: 'month.prev', keys: ['k'], description: 'In Month: select the previous task', section: 'calendar', scope: 'view', views: ['month'] },
  { id: 'month.open', keys: ['Enter'], description: 'In Month: open the selected task', section: 'calendar', scope: 'view', views: ['month'] },
  { id: 'month.quick-add', keys: ['q'], description: 'In Month: add a task to do on the focused day', section: 'calendar', scope: 'view', views: ['month'], overrides: ['list.quick-add'] },
  { id: 'month.range-prev', keys: ['['], description: 'In Month: previous month', section: 'calendar', scope: 'view', views: ['month'], overrides: ['global.sidebar'] },
  { id: 'month.range-next', keys: [']'], description: 'In Month: next month', section: 'calendar', scope: 'view', views: ['month'] },
  { id: 'month.today', keys: ['t'], description: 'In Month: back to today', section: 'calendar', scope: 'view', views: ['month'] },
  // The Quarter (quarter-view-and-plan-spans D3): one keyboard grid over three months, stepping a quarter at a time; it reads and navigates, it never moves tasks.
  { id: 'quarter.move', keys: ['←', '→', '↑', '↓'], description: 'In Quarter: move the focused day a day or a week, across month edges', section: 'calendar', scope: 'view', views: ['quarter'] },
  { id: 'quarter.month', keys: ['PageUp', 'PageDown'], description: 'In Quarter: the same day of the previous or next month', section: 'calendar', scope: 'view', views: ['quarter'] },
  { id: 'quarter.edge', keys: ['Home', 'End'], description: 'In Quarter: the first or last day of the focused month', section: 'calendar', scope: 'view', views: ['quarter'] },
  { id: 'quarter.open', keys: ['Enter'], description: 'In Quarter: open the focused day in Day view', section: 'calendar', scope: 'view', views: ['quarter'] },
  { id: 'quarter.range-prev', keys: ['['], description: 'In Quarter: previous quarter, keeping the day', section: 'calendar', scope: 'view', views: ['quarter'], overrides: ['global.sidebar'] },
  { id: 'quarter.range-next', keys: [']'], description: 'In Quarter: next quarter, keeping the day', section: 'calendar', scope: 'view', views: ['quarter'] },
  { id: 'quarter.today', keys: ['t'], description: 'In Quarter: back to today', section: 'calendar', scope: 'view', views: ['quarter'] },
  { id: 'quarter.escape', keys: ['Esc'], description: 'In Quarter: return the focus to the page header', section: 'calendar', scope: 'view', views: ['quarter'], hidden: true },
  { id: 'month.escape', keys: ['Esc'], description: 'In Month: close the "+N more" list or the panel, else clear the selection', section: 'calendar', scope: 'view', views: ['month'], hidden: true },
  // The Plan (planner-view D6): the Month's model over the span's columns; projected and event rows are never selected.
  { id: 'plan.move', keys: ['←', '→', '↑', '↓'], description: 'In Plan: move the focused day; with a task selected, move it a day or a week (keeps its time)', section: 'calendar', scope: 'view', views: ['plan'] },
  { id: 'plan.focus', keys: ['Shift+←', 'Shift+→', 'Shift+↑', 'Shift+↓'], description: 'In Plan: move the focused day while a task is selected', section: 'calendar', scope: 'view', views: ['plan'], hidden: true },
  { id: 'plan.next', keys: ['j'], description: 'In Plan: select the next task, column by column (projected and event rows are skipped)', section: 'calendar', scope: 'view', views: ['plan'] },
  { id: 'plan.prev', keys: ['k'], description: 'In Plan: select the previous task', section: 'calendar', scope: 'view', views: ['plan'] },
  { id: 'plan.open', keys: ['Enter'], description: 'In Plan: open the selected task', section: 'calendar', scope: 'view', views: ['plan'] },
  { id: 'plan.complete', keys: ['c'], description: 'In Plan: complete the selected task', section: 'calendar', scope: 'view', views: ['plan'] },
  { id: 'plan.quick-add', keys: ['q'], description: 'In Plan: add a task to do on the focused day', section: 'calendar', scope: 'view', views: ['plan'], overrides: ['list.quick-add'] },
  { id: 'plan.range-prev', keys: ['['], description: 'In Plan: the span one week earlier', section: 'calendar', scope: 'view', views: ['plan'], overrides: ['global.sidebar'] },
  { id: 'plan.range-next', keys: [']'], description: 'In Plan: the span one week later', section: 'calendar', scope: 'view', views: ['plan'] },
  { id: 'plan.today', keys: ['t'], description: 'In Plan: back to today', section: 'calendar', scope: 'view', views: ['plan'] },
  { id: 'plan.escape', keys: ['Esc'], description: 'In Plan: close the panel, else clear the selection', section: 'calendar', scope: 'view', views: ['plan'], hidden: true },

  // ---- filter, saved views and dashboards
  { id: 'filter.jump', keys: ['Enter', 'Esc'], description: 'In New view: jump from the query to the first result / back to the query', section: 'filter', scope: 'view', views: ['filter'], local: true, typing: true },
  { id: 'filter.save', keys: ['s'], description: 'Save the query as a view, pinned to the sidebar', section: 'filter', scope: 'view', views: ['filter'], when: 'in New view results' },
  { id: 'view.edit-query', keys: ['/'], description: 'Edit the query of a saved view; Enter saves it, Esc discards', section: 'filter', scope: 'list', when: 'in a saved view' },
  { id: 'dashboard.panels', keys: ['Tab', 'Shift+Tab'], description: 'On a dashboard: move between panels; j / k inside a panel, Enter opens, o opens the view', section: 'filter', scope: 'view', views: ['dashboard'] },
  { id: 'dashboard.down', keys: ['j', '↓'], description: 'Select the next task in the focused dashboard panel', section: 'filter', scope: 'view', views: ['dashboard'], hidden: true },
  { id: 'dashboard.up', keys: ['k', '↑'], description: 'Select the previous task in the focused dashboard panel', section: 'filter', scope: 'view', views: ['dashboard'], hidden: true },
  { id: 'dashboard.open', keys: ['Enter'], description: 'Open the selected task of the dashboard panel, else its view', section: 'filter', scope: 'view', views: ['dashboard'], hidden: true },
  { id: 'dashboard.open-view', keys: ['o'], description: 'Open the focused dashboard panel’s view', section: 'filter', scope: 'view', views: ['dashboard'], hidden: true },
  { id: 'dashboard.complete', keys: ['c'], description: 'Complete the selected task of the dashboard panel', section: 'filter', scope: 'view', views: ['dashboard'], hidden: true },
  { id: 'dashboard.escape', keys: ['Esc'], description: 'Clear the dashboard selection', section: 'filter', scope: 'view', views: ['dashboard'], hidden: true },
  { id: 'dashboard.move-prev', keys: ['Shift+←'], description: 'On a dashboard: move the selected card to the previous panel that has a rule, applying it (the card stays selected)', section: 'filter', scope: 'view', views: ['dashboard'] },
  { id: 'dashboard.move-next', keys: ['Shift+→'], description: 'On a dashboard: move the selected card to the next panel that has a rule, applying it', section: 'filter', scope: 'view', views: ['dashboard'] },
  { id: 'filter.history', keys: ['↑', '↓'], description: 'In the query of New view: recall recent queries on this device', section: 'filter', scope: 'view', views: ['filter'], local: true, typing: true },

  // ---- group and order (display-keys): the Display options of a project's list, a label's page, a saved view, Today, Upcoming and the Inbox,
  // as `r` sequences; a list registers only the choices its panel offers.
  { id: 'arrange.group-section', keys: ['r g s'], label: 'Section', description: 'Group by section (in a project)', section: 'arrange', scope: 'list' },
  { id: 'arrange.group-project', keys: ['r g j'], label: 'Project', description: 'Group by project (on a label page, in a saved view or on Today)', section: 'arrange', scope: 'list' },
  { id: 'arrange.group-none', keys: ['r g n'], label: 'None', description: 'No grouping', section: 'arrange', scope: 'list' },
  { id: 'arrange.group-due', keys: ['r g d'], label: 'Do date', description: 'Group by do date', section: 'arrange', scope: 'list' },
  { id: 'arrange.group-deadline', keys: ['r g e'], label: 'Deadline', description: 'Group by deadline', section: 'arrange', scope: 'list' },
  { id: 'arrange.group-priority', keys: ['r g p'], label: 'Priority', description: 'Group by priority', section: 'arrange', scope: 'list' },
  { id: 'arrange.group-label', keys: ['r g l'], label: 'Label', description: 'Group by label (in a project, a saved view, Today or the Inbox)', section: 'arrange', scope: 'list' },
  { id: 'arrange.group-time', keys: ['r g t'], label: 'Time of day', description: 'Group by time of day (on Today)', section: 'arrange', scope: 'list' },
  { id: 'arrange.order-manual', keys: ['r o m'], label: 'Manual order', description: 'Order by manual order', section: 'arrange', scope: 'list' },
  { id: 'arrange.order-priority', keys: ['r o p'], label: 'Priority', description: 'Order by priority', section: 'arrange', scope: 'list' },
  { id: 'arrange.order-due', keys: ['r o d'], label: 'Do date', description: 'Order by do date', section: 'arrange', scope: 'list' },
  { id: 'arrange.order-created', keys: ['r o c'], label: 'Created', description: 'Order by creation date', section: 'arrange', scope: 'list' },
  { id: 'arrange.order-deadline', keys: ['r o l'], label: 'Deadline', description: 'Order by deadline', section: 'arrange', scope: 'list' },
  { id: 'arrange.order-title', keys: ['r o t'], label: 'Title', description: 'Order by title', section: 'arrange', scope: 'list' },
  { id: 'arrange.reverse', keys: ['r r'], label: 'Reverse order', description: 'Reverse the order: ascending or descending', section: 'arrange', scope: 'list' },

  // ---- trash, projects and updates
  { id: 'trash.down', keys: ['j'], description: 'In the Trash: select the next item', section: 'trash', scope: 'view', views: ['trash'] },
  { id: 'trash.up', keys: ['k'], description: 'In the Trash: select the previous item', section: 'trash', scope: 'view', views: ['trash'] },
  { id: 'trash.restore', keys: ['r'], description: 'In the Trash: restore the selected item', section: 'trash', scope: 'view', views: ['trash'] },
  { id: 'trash.purge', keys: ['Delete'], description: 'In the Trash: delete the selected item permanently (Enter confirms, Esc cancels)', section: 'trash', scope: 'view', views: ['trash'] },
  { id: 'trash.confirm', keys: ['Enter'], description: 'Confirm deleting permanently', section: 'trash', scope: 'view', views: ['trash'], hidden: true },
  { id: 'trash.escape', keys: ['Esc'], description: 'Cancel deleting permanently', section: 'trash', scope: 'view', views: ['trash'], hidden: true },
  { id: 'feed.down', keys: ['j', '↓'], description: 'In Updates: select the next change', section: 'trash', scope: 'view', views: ['feed'] },
  { id: 'feed.up', keys: ['k', '↑'], description: 'In Updates: select the previous change', section: 'trash', scope: 'view', views: ['feed'] },
  { id: 'feed.open', keys: ['Enter'], description: 'In Updates: open the task of the selected change (Tab reaches the filters)', section: 'trash', scope: 'view', views: ['feed'] },
  { id: 'share.escape', keys: ['Esc'], description: 'Leave the shared page without saving it as a task', section: 'trash', scope: 'view', views: ['share'], hidden: true, typing: true },

  // ---- Focus (focus-mode D7): one task and a timer; the panel's Esc runs first while it is open.
  { id: 'focus.toggle', keys: ['Space'], description: 'Start or pause the session', section: 'focus', scope: 'view', views: ['focus'] },
  { id: 'focus.complete', keys: ['Enter'], description: 'Complete the task and end the session', section: 'focus', scope: 'view', views: ['focus'] },
  { id: 'focus.break', keys: ['b'], description: 'Take a break now, or end the break', section: 'focus', scope: 'view', views: ['focus'] },
  { id: 'focus.next', keys: ['n'], description: "Next task of today's focus", section: 'focus', scope: 'view', views: ['focus'] },
  { id: 'focus.escape', keys: ['Esc'], description: 'Back to the previous view (the session keeps running)', section: 'focus', scope: 'view', views: ['focus'], hidden: true },

  // ---- Notes (notes-overview D7): `q` overrides the global quick add as the calendar's does; `/` focuses the search as in Settings.
  { id: 'notes.new', keys: ['q'], description: 'On the Notes page: start a new note', section: 'notes', scope: 'view', views: ['notes'], overrides: ['list.quick-add'] },
  { id: 'notes.search', keys: ['/'], description: 'On the Notes page: focus the search field, which finds notes by every word', section: 'notes', scope: 'view', views: ['notes'] },
  // notes-home: pin or unpin the focused note, handled by the list itself.
  // daily-notes D5: in an open daily note, outside text fields; registered only while one is open.
  { id: 'notes.day-prev', keys: ['['], description: 'In a daily note: the previous day', section: 'notes', scope: 'view', views: ['notes'], overrides: ['global.sidebar'] },
  { id: 'notes.day-next', keys: [']'], description: 'In a daily note: the next day', section: 'notes', scope: 'view', views: ['notes'] },
  { id: 'notes.record', keys: ['r'], description: 'On the Notes page: record a voice note', section: 'notes', scope: 'view', views: ['notes'], when: 'a browser that can record' },
  { id: 'notes.from-template', keys: ['Shift+Q'], description: 'On the Notes page: start a new note from a template', section: 'notes', scope: 'view', views: ['notes'], overrides: ['list.quick-add-bar'] },
  { id: 'notes.shelve', keys: ['e'], description: 'On the Notes page: shelve or unshelve the focused note, or the ticked notes', section: 'notes', scope: 'view', views: ['notes'], local: true, when: 'focused note you may edit' },
  { id: 'notes.make-task', keys: ['t'], description: 'On the Notes page: make a task from the focused note, which stays', section: 'notes', scope: 'view', views: ['notes'], local: true, when: 'focused note you may edit' },
  { id: 'notes.pin', keys: ['p'], description: 'On the Notes page: pin or unpin the focused note, or the ticked notes', section: 'notes', scope: 'view', views: ['notes'], local: true, when: 'focused note' },
  // notes-bulk-actions D2, D3: the task lists' ticking keys on standalone notes, handled by the list itself; `m` moves the ticked notes.
  { id: 'notes.tick', keys: ['x', 'Space'], description: 'On the Notes page: tick the focused note for an action on several (Shift+↑ / ↓ extend, Ctrl+A ticks all, . the Actions, Delete the Trash, Esc clears)', section: 'notes', scope: 'view', views: ['notes'], local: true, when: 'focused standalone note' },
  { id: 'notes.move', keys: ['m'], description: 'On the Notes page: move the ticked notes to a project', section: 'notes', scope: 'view', views: ['notes'], local: true, when: 'notes ticked' },
  // notes-graph-page D1: the List | Graph switch (the project's layout key). The graph's own keys are local to it, as the Connections dialog's are, and listed in its help.
  { id: 'notes.stream-save', keys: ['Ctrl+Enter', '⌘+Enter'], description: 'Save the note you are writing', section: 'notes', scope: 'editor', local: true, typing: true, when: 'in a note field' },
  { id: 'notes.view-mode', keys: ['v'], description: 'On the Notes page: switch between the list, the stream and the graph', section: 'notes', scope: 'view', views: ['notes'] },
  // ---- Habits (habits-home D9): handled by the focused habit row itself.
  { id: 'habits.check', keys: ['Space'], description: 'On the Habits screen: check in the focused habit', section: 'habits', scope: 'view', views: ['habits'], local: true, when: 'focused habit' },
  { id: 'habits.tiny', keys: ['Shift+Space'], description: 'On the Habits screen: log the tiny version of the focused habit', section: 'habits', scope: 'view', views: ['habits', 'today'], local: true, when: 'focused habit' },
  { id: 'habits.open', keys: ['Enter'], description: "On the Habits screen: open the focused habit's page", section: 'habits', scope: 'view', views: ['habits'], local: true, when: 'focused habit' },
  { id: 'habits.move', keys: ['Alt+↑', 'Alt+↓'], description: 'On the Habits screen: move the focused habit one place up / down within its part of the day', section: 'habits', scope: 'view', views: ['habits'], local: true, when: 'focused habit', overrides: ['list.move-up', 'list.move-down'] },

  // ---- People (people-in-bulk D4): moving over the rows; the focused row takes the rest itself.
  { id: 'people.down', keys: ['j', '↓'], description: 'In People: the next person', section: 'people', scope: 'view', views: ['people'] },
  { id: 'people.up', keys: ['k', '↑'], description: 'In People: the previous person', section: 'people', scope: 'view', views: ['people'] },
  { id: 'people.open', keys: ['Enter'], description: "In People: open the focused person's page", section: 'people', scope: 'view', views: ['people'], local: true, when: 'focused person' },
  { id: 'people.heard', keys: ['c'], description: 'In People: you were in touch with the focused person today', section: 'people', scope: 'view', views: ['people'], local: true, when: 'focused person' },
  { id: 'people.tick', keys: ['x', 'Space'], description: 'In Everyone: tick the focused person (Shift+↑ / ↓ extend, Ctrl+A ticks all, . chooses a circle, e archives, Esc ends)', section: 'people', scope: 'view', views: ['people'], local: true, when: 'focused person' },
  { id: 'people.clear', keys: ['Esc'], description: 'In Everyone: end the selection', section: 'people', scope: 'view', views: ['people'], hidden: true },
  // The routine editor (routines-editor D13): handled by the editor itself, only while it is open.
  { id: 'routines.move-up', keys: ['Alt+↑'], description: 'In the routine editor: move the focused step up (Alt+↓ moves it down)', section: 'routines', scope: 'view', views: ['rules'], local: true, when: 'focused step' },
  { id: 'routines.move-down', keys: ['Alt+↓'], description: 'In the routine editor: move the focused step down', section: 'routines', scope: 'view', views: ['rules'], local: true, when: 'focused step', hidden: true },
  { id: 'routines.add-step', keys: ['a'], description: 'In the routine editor: add a step below the focused step; Delete asks to delete it', section: 'routines', scope: 'view', views: ['rules'], local: true, when: 'focused step' },
  { id: 'routines.save', keys: ['Ctrl+S', '⌘+S', 'Ctrl+Enter', '⌘+Enter'], description: 'In the routine editor: save the routine', section: 'routines', scope: 'view', views: ['rules'], local: true, typing: true },
  { id: 'routines.test', keys: ['Ctrl+Shift+Enter', '⌘+Shift+Enter'], description: 'In the routine editor: test the routine (writes nothing)', section: 'routines', scope: 'view', views: ['rules'], local: true, typing: true },
  { id: 'routines.review', keys: ['Enter', 'Esc'], description: 'In a routine’s proposal: apply the ticked changes / close the review; Space toggles an item', section: 'routines', scope: 'global', local: true, dialog: true, when: 'routine proposal', overrides: ['assistant.review', 'list.open', 'list.escape', 'calendar.escape', 'month.open', 'month.escape', 'plan.open', 'plan.escape', 'feed.open', 'dashboard.open', 'trash.confirm', 'trash.escape', 'dashboard.escape', 'share.escape', 'panel.escape', 'task.escape', 'routines.escape', 'list.archive-offer'] },
  { id: 'routines.escape', keys: ['Esc'], description: 'On a routine\'s page: back to Routines, asking first about unsaved changes; on a starter\'s page: back to the starters', section: 'routines', scope: 'view', views: ['rules'], hidden: true },
  { id: 'routines.words', keys: ['←', '→'], description: 'In the routine editor: move between the words of a step; Esc closes a picker, then goes back to Routines', section: 'routines', scope: 'view', views: ['rules'], local: true },

  // ---- Process the Inbox (inbox-triage): one Inbox task at a time, a key per decision; every decision but Labels moves on to the next task.
  // Resurface (notes-resurface D5).
  { id: 'resurface.keep', keys: ['→'], description: 'In Resurface: keep the note, it comes back later', section: 'notes', scope: 'view', views: ['notes'] },
  { id: 'resurface.task', keys: ['t'], description: 'In Resurface: make a task from the note, which stays', section: 'notes', scope: 'view', views: ['notes'] },
  { id: 'resurface.shelve', keys: ['e'], description: 'In Resurface: shelve the note', section: 'notes', scope: 'view', views: ['notes'] },
  { id: 'resurface.delete', keys: ['Delete', 'Backspace'], description: 'In Resurface: move the note to the Trash', section: 'notes', scope: 'view', views: ['notes'] },
  { id: 'resurface.open', keys: ['Enter'], description: 'In Resurface: open the note to edit it', section: 'notes', scope: 'view', views: ['notes'] },
  { id: 'resurface.escape', keys: ['Esc'], description: 'In Resurface: back to Notes', section: 'notes', scope: 'view', views: ['notes'] },
  { id: 'triage.today', keys: ['t'], description: 'Do today, then the next task', section: 'triage', scope: 'view', views: ['triage'] },
  { id: 'triage.schedule', keys: ['s'], description: 'Schedule: pick a choice or a day, or type a date (fri, 3/11) and press Enter, then the next task', section: 'triage', scope: 'view', views: ['triage'] },
  { id: 'triage.relative', keys: ['1', '2', '3', '4', '5', '6'], description: 'In the scheduling sheet of a task with a deadline: on the deadline, 1 day, 3 days, 1 week, 2 weeks or 1 month before', section: 'triage', scope: 'view', views: ['triage'], dialog: true, overrides: ['vim.priority'] },
  { id: 'triage.move', keys: ['m'], description: 'Move to a project, then the next task', section: 'triage', scope: 'view', views: ['triage'] },
  { id: 'triage.delegate', keys: ['a'], description: 'Delegate: move into a shared project and assign it to someone there, then the next task', section: 'triage', scope: 'view', views: ['triage'] },
  { id: 'triage.labels', keys: ['l'], description: 'Labels (does not move on, so you can add a label and then decide)', section: 'triage', scope: 'view', views: ['triage'] },
  { id: 'triage.someday', keys: ['y'], description: 'Park in Someday, then the next task', section: 'triage', scope: 'view', views: ['triage'] },
  { id: 'triage.complete', keys: ['c'], description: 'Complete, then the next task', section: 'triage', scope: 'view', views: ['triage'] },
  { id: 'triage.trash', keys: ['Delete', 'Backspace'], description: 'Move to the Trash, then the next task', section: 'triage', scope: 'view', views: ['triage'] },
  { id: 'triage.skip', keys: ['j', 'Space'], description: 'Skip to the next task', section: 'triage', scope: 'view', views: ['triage'] },
  { id: 'triage.back', keys: ['k'], description: 'Back to the previous task', section: 'triage', scope: 'view', views: ['triage'] },
  { id: 'triage.open', keys: ['Enter'], description: 'Open the task’s panel to edit anything else', section: 'triage', scope: 'view', views: ['triage'] },
  { id: 'triage.title', keys: ['Tab'], description: 'Edit the title. Tab, Enter or a click away saves it and the decision keys work again. Esc restores it', section: 'triage', scope: 'view', views: ['triage'], local: true },
  { id: 'triage.escape', keys: ['Esc'], description: 'Close the panel, else back to the Inbox with this task selected', section: 'triage', scope: 'view', views: ['triage'] },
  // Today's focus (fewer-destinations D5): the pin the Daily check had, on Today itself.
  { id: 'today.focus', keys: ['f'], description: 'In Today: put the selected task in today\'s focus, or take it out', section: 'tasks', scope: 'view', views: ['today'] },
  // ---- the reviews (open-loops-method D6): the weekly review's project walk and Close the day
  { id: 'review.prev-step', keys: ['['], description: 'Weekly review and Close the day: the previous step', section: 'review', scope: 'view', views: ['review'], overrides: ['global.sidebar'] },
  { id: 'review.next-step', keys: [']'], description: 'Weekly review and Close the day: the next step', section: 'review', scope: 'view', views: ['review'] },
  { id: 'review.walk-reviewed', keys: ['r'], description: 'Project walk: mark the project reviewed, then the next one', section: 'review', scope: 'view', views: ['review'] },
  { id: 'review.walk-add', keys: ['q'], description: 'Project walk: add a next action to the project', section: 'review', scope: 'view', views: ['review'], overrides: ['list.quick-add'] },
  { id: 'review.walk-open', keys: ['Enter'], description: 'Project walk: open the project', section: 'review', scope: 'view', views: ['review'] },
  { id: 'review.walk-archive', keys: ['a'], description: 'Project walk: archive the project, then the next one', section: 'review', scope: 'view', views: ['review'] },
  { id: 'review.walk-every', keys: ['e'], description: 'Project walk: choose how often you review the project', section: 'review', scope: 'view', views: ['review'] },
  { id: 'review.walk-maintenance', keys: ['m'], description: 'Project walk: put the project in maintenance or end it', section: 'review', scope: 'view', views: ['review'] },
  { id: 'review.walk-skip', keys: ['j', 'Space'], description: 'Project walk: skip to the next project', section: 'review', scope: 'view', views: ['review'] },
  { id: 'review.walk-back', keys: ['k'], description: 'Project walk: back to the previous project', section: 'review', scope: 'view', views: ['review'] },
  // Close the day (close-the-day-redesign D3): Enter continues, Esc leaves without writing; on What moves,
  // j / k move the row cursor and t, p, y, h, d set the current row's decision and move on.
  // The screen's rows pass the list's `y` (time tracking) through, so `y` reaches this entry there.
  { id: 'close.next', keys: ['Enter'], description: 'Close the day: the next step; on the last step, close the day', section: 'review', scope: 'view', views: ['review'], overrides: ['review.walk-open'] },
  { id: 'close.leave', keys: ['Esc'], description: 'Close the day: leave without writing anything', section: 'review', scope: 'view', views: ['review'], typing: true },
  { id: 'close.down', keys: ['j'], description: 'Close the day, What moves: the next row', section: 'review', scope: 'view', views: ['review'], overrides: ['review.walk-skip'] },
  { id: 'close.up', keys: ['k'], description: 'Close the day, What moves: the previous row', section: 'review', scope: 'view', views: ['review'], overrides: ['review.walk-back'] },
  { id: 'close.tomorrow', keys: ['t'], description: 'Close the day, What moves: the current row moves to tomorrow', section: 'review', scope: 'view', views: ['review'] },
  { id: 'close.pick', keys: ['p'], description: 'Close the day, What moves: pick a later day for the current row', section: 'review', scope: 'view', views: ['review'] },
  { id: 'close.someday', keys: ['y'], description: 'Close the day, What moves: the current row moves to Someday', section: 'review', scope: 'view', views: ['review'] },
  { id: 'close.keep', keys: ['h'], description: 'Close the day, What moves: keep the current row in Today', section: 'review', scope: 'view', views: ['review'] },
  { id: 'close.done', keys: ['d'], description: 'Close the day, What moves: the current row was done already (completed with the close)', section: 'review', scope: 'view', views: ['review'], overrides: ['vim.delete'] },
  { id: 'close.all-tomorrow', keys: ['Shift+T'], description: 'Close the day, What moves: every row to tomorrow', section: 'review', scope: 'view', views: ['review'] },
  // Close the day's Undo (close-the-day-wizard D3): its own steps first; with none left, the ordinary undo runs.
  { id: 'close.undo', keys: ['Ctrl+Z', '⌘+Z'], description: 'Close the day: undo the last thing done in it', section: 'review', scope: 'view', views: ['review'], overrides: ['global.undo'] },

  // ---- display mode (display-mode D5): the shell's shortcuts (`g` sequences, `q`, `?`) are not active there
  { id: 'display.down', keys: ['j', '↓', '→'], description: 'Move the focus to the next row, across the day columns', section: 'display', scope: 'view', views: ['display'] },
  { id: 'display.up', keys: ['k', '↑', '←'], description: 'Move the focus to the previous row', section: 'display', scope: 'view', views: ['display'] },
  { id: 'display.first', keys: ['Home'], description: 'Focus the first row', section: 'display', scope: 'view', views: ['display'] },
  { id: 'display.last', keys: ['End'], description: 'Focus the last row', section: 'display', scope: 'view', views: ['display'] },
  { id: 'display.toggle', keys: ['Space', 'Enter'], description: 'Complete or reopen the focused task (only where you may edit it)', section: 'display', scope: 'view', views: ['display'] },
  { id: 'display.exit', keys: ['Esc'], description: 'Leave display mode for the same view in the app', section: 'display', scope: 'view', views: ['display'] },

  // ---- settings
  { id: 'settings.search', keys: ['/'], description: 'Settings: focus the search field, which finds sections and single settings by name', section: 'settings', scope: 'view', views: ['settings'] },
  { id: 'settings.search-nav', keys: ['↑', '↓'], description: 'Settings search: move through matching settings', section: 'settings', scope: 'view', views: ['settings'], local: true, when: 'in settings search' },
  { id: 'settings.search-open', keys: ['Enter'], description: 'Settings search: open the highlighted setting', section: 'settings', scope: 'view', views: ['settings'], local: true, when: 'in settings search' },
  { id: 'settings.search-clear', keys: ['Escape'], description: 'Settings search: clear the query, then return focus to the navigation pane', section: 'settings', scope: 'view', views: ['settings'], local: true, when: 'in settings search' },
  { id: 'settings.invite-copy', keys: ['Enter'], description: 'Settings → People → Users and invitations: copy the invite link created in this session', section: 'settings', scope: 'view', views: ['settings'], local: true, when: 'focused invitation' },
  { id: 'settings.invite-revoke', keys: ['Delete'], description: 'Settings → People → Users and invitations: revoke the focused pending invitation', section: 'settings', scope: 'view', views: ['settings'], local: true, when: 'focused invitation' },
  // The profile picture dialog's cropper (settings-refresh D11): handled by the cropper itself, only inside its dialog.
  { id: 'settings.picture-pan', keys: ['←', '→', '↑', '↓'], description: 'Settings → Account → Profile, picture dialog: move the picture inside the circle', section: 'settings', scope: 'view', views: ['settings'], local: true, dialog: true, when: 'in the picture dialog' },
  { id: 'settings.picture-zoom', keys: ['+', '-'], description: 'Settings → Account → Profile, picture dialog: zoom in or out', section: 'settings', scope: 'view', views: ['settings'], local: true, dialog: true, when: 'in the picture dialog' },
  { id: 'settings.user-actions', keys: ['d', 'r', 'Delete'], description: 'Settings → People → Users and invitations: deactivate or reactivate, create a reset link, delete the focused user (each confirms)', section: 'settings', scope: 'view', views: ['settings'], local: true, when: 'focused user' },
  { id: 'settings.audit-export', keys: ['e'], description: 'Settings → Server → Audit log: export with the current filters while the table has focus', section: 'settings', scope: 'view', views: ['settings'], local: true, when: 'focused table' },
  { id: 'settings.paste-theme', keys: ['Ctrl+V', '⌘+V'], description: 'Settings → Appearance → Theme: add the theme link or theme file you copied (outside text fields)', section: 'settings', scope: 'view', views: ['settings'], local: true },
  { id: 'settings.passkeys', keys: ['Tab'], description: 'Settings → Account → Security → Passkeys: add, rename (Enter saves, Esc cancels) or remove passkeys', section: 'settings', scope: 'view', views: ['settings'], local: true },
  // The theme editor (theme-editor D3): only while the editor is open; text fields keep their own undo.
  { id: 'themes.undo', keys: ['Ctrl+Z', '⌘+Z'], description: 'Theme editor: undo the last change', section: 'settings', scope: 'view', views: ['theme-editor'], overrides: ['global.undo'] },
  { id: 'themes.redo', keys: ['Ctrl+Shift+Z', '⌘+Shift+Z', 'Ctrl+Y'], description: 'Theme editor: redo the change undone last', section: 'settings', scope: 'view', views: ['theme-editor'], overrides: ['global.redo'] },
  { id: 'themes.save', keys: ['Ctrl+S', '⌘+S'], description: 'Theme editor: save the theme', section: 'settings', scope: 'view', views: ['theme-editor'], typing: true },

  // ---- comments and notes
  { id: 'panel.comment', keys: ['Shift+C'], description: 'Comment on the open task: close Version history or Time entries, go to the end of the timeline and focus the composer (markdown; @ completes members, ↑ / ↓ and Enter pick)', section: 'comments', scope: 'panel', dialog: true },
  { id: 'editor.send', keys: ['Ctrl+Enter', '⌘+Enter'], description: 'Post the comment, reply or edit; Esc cancels or leaves the field', section: 'comments', scope: 'editor', local: true, typing: true, when: 'in a comment' },
  { id: 'panel.thread', keys: ['Tab', 'Enter'], description: 'In the task’s timeline: reach Reply, Edit and Delete, expand a group of changes or show older entries', section: 'comments', scope: 'panel', local: true, when: 'in the timeline' },
  { id: 'panel.tabs', keys: ['←', '→'], description: 'Show All or Comments in the task’s timeline', section: 'comments', scope: 'panel', local: true, when: 'on the timeline filter' },
  { id: 'project.activity', keys: ['Shift+H'], description: 'Show or hide the project activity; Tab reaches the person and kind filters', section: 'comments', scope: 'view', views: ['project'] },
  { id: 'editor.inline', keys: ['Ctrl+B', 'Ctrl+I', 'Ctrl+Shift+X', 'Ctrl+E', 'Ctrl+K'], description: 'In the notes and comments: bold, italic, strikethrough, inline code, link (⌘ on a Mac)', section: 'comments', scope: 'editor', local: true, typing: true },
  { id: 'editor.heading', keys: ['Ctrl+Alt+1', 'Ctrl+Alt+2', 'Ctrl+Alt+3', 'Ctrl+Alt+0'], description: 'In the notes and comments: heading 1–3 / normal text', section: 'comments', scope: 'editor', local: true, typing: true },
  { id: 'editor.lists', keys: ['Ctrl+Shift+8', 'Ctrl+Shift+7', 'Ctrl+Shift+9'], description: 'In the notes: bullet, numbered, check list; Ctrl+Enter ticks a check item; Tab / Shift+Tab indent', section: 'comments', scope: 'editor', local: true, typing: true },
  { id: 'editor.subtask', keys: ['Ctrl+Shift+Enter', '⌘+Shift+Enter'], description: 'In a task\'s notes: make the check-list lines a subtask each; in a project or standalone note: a task each, read like quick add (Ctrl+Z takes them back)', section: 'comments', scope: 'editor', local: true, typing: true, when: 'on a check-list line or a selection of them' },
  { id: 'editor.outline', keys: ['Ctrl+Shift+O', '⌘+Shift+O'], description: 'In the notes: go to the outline of the headings; ↑ / ↓ move, Home / End jump, Enter goes to the heading, Esc returns to the note', section: 'comments', scope: 'editor', local: true, typing: true, when: 'in a note with three or more headings' },
  { id: 'editor.source', keys: ['Ctrl+Shift+M', '⌘+Shift+M'], description: 'In the notes: show the note\'s Markdown source as plain text, or back to rich text', section: 'comments', scope: 'editor', local: true, typing: true },
  { id: 'editor.plainPaste', keys: ['Ctrl+Shift+V', '⌘+Shift+V'], description: 'In the notes and comments: paste as plain text, without reading it as Markdown', section: 'comments', scope: 'editor', local: true, typing: true },
  { id: 'editor.slash', keys: ['/'], description: 'In the notes and comments: the command menu (headings, lists, table, quote, code, link, image, date, mention); ↑ / ↓ move, Enter applies, Esc closes', section: 'comments', scope: 'editor', local: true, typing: true, when: 'at the start of a line or after a space' },
  { id: 'editor.table', keys: ['Tab', 'Shift+Tab'], description: 'In a table: next / previous cell; Tab in the last cell adds a row', section: 'comments', scope: 'editor', local: true, typing: true, when: 'in a table' },
  { id: 'note.markdown', keys: ['- · 1. · # · [ ] · > · ``` · **x** (typed in the notes)'], description: 'Markdown typing becomes formatting (``` and Enter starts a code block); Shift+Enter is a line break, Esc leaves the notes', section: 'comments', scope: 'editor', note: true },

  // ---- vim (listed while the layer is on)
  { id: 'vim.count', keys: ['3j', '5k', '2↓'], description: 'Count: move the selection that many tasks (clamped)', section: 'vim', scope: 'vim', note: true },
  { id: 'vim.first', keys: ['g g'], label: 'First task', description: 'Select the first task; 4gg selects the fourth', section: 'vim', scope: 'vim' },
  { id: 'vim.last', keys: ['Shift+G'], description: 'Select the last task; 4G selects the fourth', section: 'vim', scope: 'vim' },
  { id: 'vim.move-down', keys: ['Shift+J'], description: 'Move the selected task down one place (with a count, that many; manually ordered views only)', section: 'vim', scope: 'vim' },
  { id: 'vim.move-up', keys: ['Shift+K'], description: 'Move the selected task up one place', section: 'vim', scope: 'vim', overrides: ['list.skip', 'panel.skip'] },
  { id: 'vim.delete', keys: ['d d'], label: 'Delete task', description: 'Delete the selected task (d alone does nothing after 1 s)', section: 'vim', scope: 'vim', overrides: ['list.deadline', 'task.deadline'] },
  { id: 'vim.complete', keys: ['x'], description: 'Complete / reopen the selected task (same as c); Space ticks', section: 'vim', scope: 'vim', overrides: ['list.tick'] },
  { id: 'vim.open-below', keys: ['o'], description: 'Quick add; in project lists and the Inbox the new task lands after the selection', section: 'vim', scope: 'vim', overrides: ['dashboard.open-view'] },
  { id: 'vim.insert', keys: ['i'], description: 'Open the selected task and edit its title (Insert mode)', section: 'vim', scope: 'vim' },
  { id: 'vim.priority', keys: ['1', '2', '3', '4'], description: 'Priority, applied after 1 s or at the next key (a digit followed by a motion is a count)', section: 'vim', scope: 'vim', overrides: ['list.priority', 'panel.priority'] },
  { id: 'vim.leave-field', keys: ['Esc'], description: 'In a field: leave it and return to Normal mode; the text is kept, the panel stays open. In Normal mode Esc closes the panel and clears the selection as usual', section: 'vim', scope: 'vim', typing: true, overrides: ['list.escape', 'list.dictate-stop', 'calendar.escape', 'month.escape', 'plan.escape', 'quarter.escape', 'panel.escape', 'trash.escape', 'dashboard.escape', 'share.escape', 'triage.escape', 'resurface.escape', 'focus.escape', 'people.clear', 'task.escape', 'routines.escape', 'display.exit', 'close.leave'] },
  { id: 'vim.command', keys: [':'], description: 'Open the command line (Tab completes, Enter runs, Esc cancels)', section: 'vim', scope: 'vim' },
]

/** Quick add syntax shown at the end of the sheet and the guide. */
export const QUICK_ADD_SYNTAX: [string, string][] = [
  ['tomorrow · next Wed · 3 Feb · at 3pm', 'Due date and time (6 languages)'],
  ['#project @label p1 +30m', 'Project, label, priority, estimate'],
  ['# or @, then a few letters', 'Suggests projects or labels; Enter or Tab picks, #Home/Docs picks a sub-project'],
  ['every Monday · remind me 30 min before', 'Repeat and remind (6 languages)'],
  ['"quoted text"', 'Keep text literally'],
  ['Backspace ×2 (end of line)', 'Highlight, then dismiss the last chip'],
]

// ---------------------------------------------------------------- display

/** The keys of an entry as one string: alternatives joined by " / ", then the state in parentheses. Read by the keyboard guide (web/scripts/docs/shortcuts.mjs). @public */
export function displayKeys(s: Pick<Shortcut, 'keys' | 'when'>): string {
  const keys = s.keys.join(' / ')
  return s.when ? `${keys} (${s.when})` : keys
}

/** The label's catalog message and context (`Next|method`); falls back to the description. */
export function labelMessage(s: Pick<Shortcut, 'label' | 'description'>): { message: string; context?: string } {
  if (!s.label) return { message: s.description }
  const bar = s.label.lastIndexOf('|')
  return bar < 0 ? { message: s.label } : { message: s.label.slice(0, bar), context: s.label.slice(bar + 1) }
}

/**
 * The middle steps of three-key sequences (display-keys D2): never dispatched or listed,
 * they name the step in the sequence spotlight (`r` then "g Group by", "o Order by").
 */
export const SEQUENCE_STEPS: Shortcut[] = [
  { id: 'arrange.group', keys: ['r g'], label: 'Group by', description: 'Group by', section: 'arrange', scope: 'list' },
  { id: 'arrange.order', keys: ['r o'], label: 'Order by', description: 'Order by', section: 'arrange', scope: 'list' },
]

/** Groups of the sequence spotlight (shortcut-spotlight D3), by id; the rest are Tools. */
export type SpotlightGroup = 'views' | 'calendar' | 'method' | 'arrange' | 'group' | 'order' | 'tools'
const SPOTLIGHT_GROUPS: Record<string, SpotlightGroup> = {
  'go.inbox': 'views', 'go.today': 'views', 'go.upcoming': 'views', 'go.anytime': 'views', 'go.someday': 'views', 'go.assigned': 'views',
  'go.completed': 'views', 'go.labels': 'views', 'go.projects': 'views', 'go.filter': 'views', 'go.views': 'views', 'go.start': 'views', 'go.trash': 'views', 'go.feed': 'views',
  'go.day': 'calendar', 'go.week': 'calendar', 'go.month': 'calendar', 'go.quarter': 'calendar', 'go.plan': 'calendar',
  'go.triage': 'method', 'go.review': 'method', 'go.waiting': 'method',
  'go.close': 'method', 'go.focus': 'method', 'go.stats': 'method', 'go.notes': 'views', 'go.habits': 'method', 'go.goals': 'method', 'go.people': 'views', 'go.space1': 'views', 'go.space2': 'views', 'go.space3': 'views', 'go.space4': 'views', 'go.space5': 'views', 'go.dailyNote': 'views', 'go.resurface': 'views',
}
export function spotlightGroup(id: string): SpotlightGroup {
  if (id.startsWith('arrange.group-')) return 'group'
  if (id.startsWith('arrange.order-')) return 'order'
  if (id.startsWith('arrange.')) return 'arrange'
  return SPOTLIGHT_GROUPS[id] ?? 'tools'
}

/** The second half of a sequence as shown on a keycap ("t", "Shift+P"). */
export function chordText(c: Chord): string {
  const named: Record<string, string> = { escape: 'Esc', enter: 'Enter', ' ': 'Space', arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→', pageup: 'Page Up', pagedown: 'Page Down' }
  const key = named[c.key] ?? (c.key.length === 1 ? (c.shift && !c.symbol && /[a-z]/.test(c.key) ? c.key.toUpperCase() : c.key) : c.key)
  const mods = [c.ctrl === 'ctrl' ? 'Ctrl' : c.ctrl === 'meta' ? '⌘' : c.ctrl === 'either' ? 'Ctrl' : '', c.alt ? 'Alt' : '', c.shift && !c.symbol ? 'Shift' : ''].filter(Boolean)
  return [...mods, key].join('+')
}

/** The entry with this id. */
export function shortcut(id: string): Shortcut {
  const s = SHORTCUTS.find((x) => x.id === id)
  if (!s) throw new Error(`unknown shortcut ${id}`)
  return s
}

/** The keys of an entry for a tooltip or a menu item ("Shift+S"), alternatives joined by " / ". */
export function keysOf(id: string): string {
  return shortcut(id).keys.join(' / ')
}

/** The rows the sheet and the guide list: not hidden; vim rows only while the layer is on. */
export function listedShortcuts(vim = false): Shortcut[] {
  return SHORTCUTS.filter((s) => !s.hidden && (vim || s.scope !== 'vim'))
}

// ---------------------------------------------------------------- chords

/** Time a key sequence waits for its next chord. */
export const SHORTCUT_SEQUENCE_MS = 800

/** A text entry control has focus: single-key shortcuts stay out of it. */
export function isTypingTarget(target: EventTarget | null): boolean {
  const t = target as HTMLElement | null
  return !!t && typeof t.tagName === 'string' && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || !!t.isContentEditable)
}

export interface Chord {
  /** `e.key`, lower-cased for letters and named keys; symbols as typed. */
  key: string
  ctrl: 'ctrl' | 'meta' | 'either' | false
  alt: boolean
  shift: boolean
  /** A symbol typed with Shift on some layouts (`?`, `:`): the Shift state is not compared. */
  symbol: boolean
}

const NAMED: Record<string, string> = {
  esc: 'escape', escape: 'escape', enter: 'enter', tab: 'tab', space: ' ', delete: 'delete', del: 'delete', backspace: 'backspace',
  '↑': 'arrowup', '↓': 'arrowdown', '←': 'arrowleft', '→': 'arrowright', menu: 'contextmenu', f2: 'f2', f10: 'f10', home: 'home', end: 'end', pageup: 'pageup', pagedown: 'pagedown',
}

/** Parses one chord ("Alt+Shift+↑", "⌘+K", "?") into what the dispatcher compares; `null` for a note. */
export function parseChord(text: string): Chord | null {
  const parts = text.split('+')
  if (parts.length > 1 && parts[parts.length - 1] === '') { parts.pop(); parts[parts.length - 1] += '+' }
  const keyText = parts.pop()!
  let ctrl: Chord['ctrl'] = false
  let alt = false
  let shift = false
  for (const m of parts) {
    const mod = m.trim().toLowerCase()
    if (mod === 'ctrl') ctrl = ctrl === 'meta' ? 'either' : 'ctrl'
    else if (mod === '⌘' || mod === 'cmd' || mod === 'meta') ctrl = ctrl === 'ctrl' ? 'either' : 'meta'
    else if (mod === 'ctrl/⌘') ctrl = 'either'
    else if (mod === 'alt') alt = true
    else if (mod === 'shift') shift = true
    else return null
  }
  const lower = keyText.trim().toLowerCase()
  const named = NAMED[lower]
  if (named) return { key: named, ctrl, alt, shift, symbol: false }
  if (keyText.length !== 1) return null
  const letter = /[a-z]/i.test(keyText)
  const digit = /[0-9]/.test(keyText)
  // A capital on its own (`L`, `G`) means Shift; with Ctrl, ⌘ or Alt it is the usual spelling (`Ctrl+K`).
  if (letter) return { key: keyText.toLowerCase(), ctrl, alt, shift: shift || (!ctrl && !alt && keyText !== keyText.toLowerCase()), symbol: false }
  return { key: keyText, ctrl, alt, shift, symbol: !digit }
}

/** Parses a sequence ("g i", "g Shift+I", "d d") into chords; `null` when any part is not a key. */
export function parseKeys(text: string): Chord[] | null {
  const out: Chord[] = []
  for (const part of text.split(' ')) {
    if (!part) return null
    const c = parseChord(part)
    if (!c) return null
    out.push(c)
  }
  return out.length ? out : null
}

/** Something that looks enough like a KeyboardEvent to match a chord. */
export interface KeyLike {
  key: string
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
  shiftKey?: boolean
}

/** Whether a key press is this chord. */
export function matchesChord(c: Chord, e: KeyLike, keyValue = e.key): boolean {
  const letter = keyValue.length === 1 && /[a-z]/i.test(keyValue)
  const key = keyValue.toLowerCase()
  if (c.key !== key) return false
  const ctrl = !!e.ctrlKey, meta = !!e.metaKey
  if (c.ctrl === false && (ctrl || meta)) return false
  if (c.ctrl === 'ctrl' && !(ctrl && !meta)) return false
  if (c.ctrl === 'meta' && !(meta && !ctrl)) return false
  if (c.ctrl === 'either' && !(ctrl || meta)) return false
  if (c.alt !== !!e.altKey) return false
  if (c.symbol) return true
  // A capital letter is the shifted key whatever the modifier flag says (Caps Lock, a
  // synthetic press); a lower-case one needs Shift off.
  if (letter) {
    const upper = keyValue !== key
    return c.shift ? upper || !!e.shiftKey : !upper && !e.shiftKey
  }
  return c.shift === !!e.shiftKey
}

/** The physical fallback for localized printable keys, after typed bindings have had their turn. */
export function physicalShortcutKey(e: KeyboardEvent): string | undefined {
  if (e.isComposing || e.getModifierState?.('AltGraph')) return undefined
  const { code, key } = e
  if (/^Key[A-Z]$/.test(code) && /^\p{L}$/u.test(key) && !/\p{Script=Latin}/u.test(key)) {
    return code.slice(3).toLowerCase()
  }
  if (/^Digit[1-9]$/.test(code) && /^[\p{L}\p{N}\p{P}\p{S}]$/u.test(key) && !/^\p{Nd}$/u.test(key)) {
    return code.slice(5)
  }
  return undefined
}

/** The chord sequences of an entry, parsed once; notes have none. */
const parsed = new Map<string, Chord[][]>()
export function chordsOf(s: Shortcut): Chord[][] {
  let out = parsed.get(s.id)
  if (!out) {
    out = s.note ? [] : s.keys.map((k) => parseKeys(k)).filter((c): c is Chord[] => !!c)
    parsed.set(s.id, out)
  }
  return out
}

/** A canonical string of a chord sequence, for comparing bindings. */
export function chordKey(seq: Chord[]): string {
  return seq.map((c) => `${c.ctrl || ''}${c.alt ? '+alt' : ''}${!c.symbol && c.shift ? '+shift' : ''}+${c.key}`).join(' ')
}

