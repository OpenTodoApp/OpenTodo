// Shared data types. Field names mirror the server op schema exactly
// (internal/sync/ops.go); never rename a field without a migration plan.

import type { AttachmentFields, CommentFields, FieldDefFields, FormFields, FrameFields, CustomThemeFields, GoalFields, GoalLinkFields, GoalMetricEntryFields, PersonFields, PersonLinkFields, PersonTieFields, PersonTouchFields, CircleFields, HabitTallyFields, ObjectiveFields, MemoryItemFields, LabelFields, NoteFields, PlaceFields, ProjectFields, ProjectPrefsFields, ReminderFields, ResurfaceFields, ReviewFields, RuleFields, SectionFields, SlotFields, TaskFields, TimeEntryFields, UserPrefsFields, ViewFields } from '../generated/opSchema'
import type { LanguageCode } from '../locales'
import type { ThemeDocument } from './theme/format'

export type Entity = 'project' | 'task' | 'label' | 'view' | 'reminder' | 'section' | 'comment' | 'project_prefs' | 'user_prefs' | 'attachment' | 'field' | 'review' | 'time_entry' | 'place' | 'rule' | 'frame' | 'slot' | 'note' | 'theme' | 'objective' | 'memory' | 'habit_tally' | 'form' | 'goal' | 'goal_link' | 'goal_metric_entry' | 'resurface' | 'person' | 'person_link' | 'circle' | 'person_tie' | 'person_touch'
export const ENTITIES: readonly Entity[] = ['project', 'task', 'label', 'view', 'reminder', 'section', 'comment', 'project_prefs', 'user_prefs', 'attachment', 'field', 'review', 'time_entry', 'place', 'rule', 'frame', 'slot', 'note', 'theme', 'objective', 'memory', 'habit_tally', 'form', 'goal', 'goal_link', 'goal_metric_entry', 'resurface', 'person', 'person_link', 'circle', 'person_tie', 'person_touch']

export interface Op {
  id: string
  entity: Entity
  entityId: string
  field: string
  value: unknown
  ts: number
  device: string
  seq?: number
  /**
   * Account id of the author, stamped by the server on served ops
   * (comments-and-activity). Never sent: the server ignores it on input.
   */
  actor?: string
}

/** Per-field last-writer-wins clock stored next to each row. */
export type Clock = Record<string, { ts: number; device: string }>

export interface Due {
  /** Calendar date, YYYY-MM-DD: floating (the viewer's day) unless `tz` is set. */
  date: string
  /** Optional wall-clock time, HH:MM: floating unless `tz` is set. */
  time?: string
  /**
   * IANA time zone (absolute-datetimes): when present (only together with `time`)
   * the due is zoned and denotes the instant `date time` in that zone. Use
   * `localDueOf` from dates.ts to read it in the viewer's zone.
   */
  tz?: string
}

export interface Project extends ProjectFields {
  id: string
  name: string
  color: string
  position: number
  archived: boolean
  parent_id: string | null
  /** An icon name from the app's set (ux-overhaul "Project icon"); null shows the colour dot. */
  icon?: string | null
  created_at: number
  deleted_at: number | null
  /** The project's note (OpenSpec project-notes): Markdown projection of notes_doc. Read with `?? ''`. */
  description?: string
  /** The mergeable note document (an envelope), or '' / absent. */
  notes_doc?: string
  /** Workspace id (OpenSpec change `workspaces`), null or absent for the default workspace. Read with `Partition` from lib/workspaces.ts. */
  workspace_id?: string | null
  /** The stored flow (project-flow-modes), kept as received; read it with `projectFlowOf` from lib/flow.ts. */
  flow_mode?: string
  /** The stored status (project-review-cadence), kept as received; read it with `projectStatusOf` from lib/reviewCadence.ts. */
  status?: string
  _clock: Clock
}

export type Priority = 1 | 2 | 3 | 4

export interface Task extends TaskFields {
  id: string
  title: string
  description: string
  project_id: string | null
  parent_id: string | null
  priority: Priority
  due: Due | null
  /** Ids of labels (see Label). Unknown or deleted ids are kept but never displayed. */
  labels: string[]
  position: number
  created_at: number
  completed_at: number | null
  deleted_at: number | null
  /** Duration estimate in minutes (positive integer, at most 10080) or null. */
  estimate_minutes: number | null
  /**
   * The task's time blocks besides the one at its due (task-time-blocks D1). Optional:
   * rows stored before the field read as undefined; read it with `timeBlocks()`.
   */
  time_blocks?: TimeBlock[]
  /**
   * The day the task must be finished by, a bare "YYYY-MM-DD" with no time or zone,
   * separate from the planned `due` date (OpenSpec change `deadlines`). Optional:
   * rows stored before the field read as undefined; read it with `?? null`.
   */
  deadline?: string | null
  /**
   * When the task becomes relevant (OpenSpec change `someday-and-evening`): null
   * (anytime), a date "YYYY-MM-DD" before which it is deferred, or "someday"
   * (parked). Optional on rows stored before the field; read with `?? null`.
   */
  start?: string | null
  /** This Evening: grouped below the day's tasks in Today. Read with `?? false`. */
  evening?: boolean
  /**
   * The wall time "HH:MM" a dated start begins at (OpenSpec change `start-time`), or
   * null for the whole start day. Read only while `start` is a date.
   */
  start_time?: string | null
  /**
   * Draw the task as a span from `start` to `due.date` (OpenSpec change
   * `multi-day-tasks`). Only drawing changes; read with `spanOf` in `lib/span.ts`,
   * which ignores the flag without a valid range. Read with `?? false`.
   */
  span?: boolean
  /**
   * The tasks this one waits for, in its own sharing scope (OpenSpec change
   * `task-dependencies`). Blocked while any of them is live and open. Optional on
   * rows stored before the field; read with `?? []`.
   */
  blocked_by?: string[]
  /**
   * The members an @mention in the notes names (OpenSpec change editor-everywhere,
   * D7): written with `notes_doc`, filtered by the server to current members of
   * the task's shared project, plaintext. Optional on older rows; read with `?? []`.
   */
  note_mentions?: string[]
  /**
   * Recurrence rule in canonical form (docs/recurrence.md) or null. A task with a
   * rule is a series: completing it records an occurrence and moves `due` forward.
   */
  recurrence: string | null
  /** On a completed occurrence record or a detached copy: the id of its series; otherwise null. */
  series_id: string | null
  /**
   * On a piece of a split series (OpenSpec change `series-split`): the series it
   * continues and the date it starts, set once at creation. Read the lineage with
   * `lineageOf` from `lib/lineage.ts`; rows stored before the field read as undefined.
   */
  split_from?: SplitFrom | null
  /**
   * Account id of the assignee or null (OpenSpec `task-assignment`). The server
   * accepts only a current member of the task's shared project, or the author for
   * a personal task, and refuses anything else with reason `not_a_member`.
   */
  assignee_id: string | null
  /**
   * The other people assigned besides `assignee_id` (OpenSpec change
   * multiple-assignees, design D1): member account ids, written as one whole list.
   * Ask `taskPeople`/`isAssignedTo` in `lib/people.ts`, never `assignee_id` alone.
   * Rows stored before the field read as undefined.
   */
  co_assignees?: string[]
  /**
   * Someone outside the app the task waits on (OpenSpec change people-outside-the-app,
   * design D1): a name the user typed, "" or undefined for none. Content, encrypted
   * with the title. Ask `waitingOn` in `lib/people.ts`; writing a member clears it.
   */
  waiting_on?: string
  /** The day `waiting_on` was set ("YYYY-MM-DD"), for "3d"; null or undefined without one. */
  waiting_since?: string | null
  /**
   * Section of the task's project or null (OpenSpec `board-view`). A reference to a
   * deleted section, a section of another project or one not received yet is shown
   * as "No section" and never repaired by a write (design D3).
   */
  section_id: string | null
  /**
   * Calendar properties the app does not model (OpenSpec `caldav`): the unmapped
   * iCalendar lines of the task's VTODO (alarms, X- properties, unsupported
   * RRULEs), kept so CalDAV clients do not lose them. Opaque; never shown or edited.
   */
  ical_extra: string | null
  /**
   * The note as a mergeable rich-text document (OpenSpec `collaborative-rich-text`):
   * "" or an envelope "ydoc:v1:<base64 Yjs update>" (docs/sync.md "Mergeable
   * documents"). `description` is its Markdown projection, written in the same
   * batch. Rows synced before the field existed hold undefined; read it with `?? ''`.
   */
  notes_doc?: string
  /**
   * The series is tracked as a habit (OpenSpec `habits`): streaks and a month
   * history are derived on the device from its occurrence records. Only offered for
   * calendar rules. Rows synced before the field existed hold undefined; read it
   * with `?? false`.
   */
  habit?: boolean
  /**
   * On an occurrence record of a habit: the occurrence was skipped, not done
   * (OpenSpec `habits`, design D2). A skipped record is not a completion: it is
   * hidden from Completed and `completed` and never counts towards `for N times`.
   * Read it with `?? false`.
   */
  skipped?: boolean
  /**
   * Account id of whoever completed the task, or null when unknown (OpenSpec change
   * `completed-date-filters`, design D5). Written in the same batch as `completed_at`
   * and cleared on reopen; meaningful only while `completed_at` is set. Optional on
   * rows stored before the field; read it with `?? null`.
   */
  completed_by?: string | null
  /**
   * Account id of whoever created the task, or null when unknown (OpenSpec change
   * `task-created-by`): written in the creating batch, never changed after; an
   * occurrence record or a split piece carries its series' value. Optional on rows
   * stored before the field; read it with `?? null`.
   */
  created_by?: string | null
  /**
   * Custom field values keyed by definition id (OpenSpec `custom-fields`, design D2).
   * Each entry is its own op `fields.<id>` on the wire, so entries converge one by one;
   * `applyOps` folds them in here and `mutateMany` unfolds a partial `fields` patch.
   * Rows stored before the change hold `undefined`: read it with `?? {}`. A value may
   * belong to a definition of another project or a deleted one; only the live
   * definitions of the task's project are shown.
   */
  fields?: Record<string, FieldValue>
  /**
   * Pending appends keyed by append id (notes-overview D13): each entry is its own
   * op `appends.<id>`; a non-empty value is Markdown a plain-text writer added, waiting
   * to be inserted at the end of the note (docs/sync.md "Mergeable documents" rule 5).
   */
  appends?: Record<string, string>
  /**
   * Where the task came from (OpenSpec change `task-origin`): a page, a mail, an
   * issue or an import, or null. One last-writer-wins value like `due`. Rows
   * stored before the field read as undefined, and a value this device could not
   * decrypt is the placeholder string: read it with `originOf(task)` from
   * `lib/taskOrigin.ts`.
   */
  origin?: Origin | string | null
  /**
   * Where the task happens (OpenSpec change `task-locations`), or null. One
   * last-writer-wins value like `origin`; with `place_id` it shows the place's
   * current members while the place exists. Rows stored before the field read
   * as undefined, and a value this device could not decrypt is the placeholder
   * string: read it with `locationOf(task)` from `lib/locations.ts`.
   */
  location?: TaskLocation | string | null
  /**
   * A start guide sample task (OpenSpec change `moments-and-onboarding`, design D3):
   * excluded from Statistics, the Loop pulse and the digest; completing it keeps the
   * marker. Rows stored before the field read as undefined: read it with `?? false`
   * or `isSample(task)` from `lib/sampleTasks.ts`.
   */
  sample?: boolean
  /** Workspace of a task without a project (OpenSpec change `workspaces`); a task with a project follows its project. */
  workspace_id?: string | null
  _clock: Clock
  /** Local-only end-to-end encryption bookkeeping (OpenSpec `e2ee`). */
  _e2ee?: RowEncryption
}

/**
 * A task's location (task-locations D1): at least a name, an address or a
 * coordinate pair; `lat` and `lon` both present or both absent.
 */
/** One of a task's time blocks besides the one at its due (task.time_blocks, task-time-blocks D1): a floating day, wall time and length. */
export interface TimeBlock {
  /** YYYY-MM-DD */
  date: string
  /** HH:MM */
  time: string
  /** 1 to 1440 */
  minutes: number
}

/** A piece's link to the series it continues (task.split_from, series-split D2). */
export interface SplitFrom {
  series: string
  /** YYYY-MM-DD: the first date the piece produces occurrences on. */
  date: string
}

export interface TaskLocation {
  name?: string
  address?: string
  lat?: number
  lon?: number
  place_id?: string
}

/** A coordinate pair (a place's `geo`). */
export interface Geo {
  lat: number
  lon: number
}

/**
 * A saved place (OpenSpec change `task-locations`): personal like a label.
 * `geo` is one value, so an encrypted account encrypts it whole; a value this
 * device could not decrypt is the placeholder string.
 */
export interface Place extends PlaceFields {
  id: string
  name: string
  address: string
  geo: Geo | string | null
  position: number
  created_at: number
  deleted_at: number | null
  _clock: Clock
  _e2ee?: RowEncryption
}

/**
 * A frame (OpenSpec change `calendar-frames`, design D1): a recurring
 * background window on the Day and Week grid. Personal; `weekdays` is a comma
 * list of ISO weekdays ("1,2,3,4,5"), `start` and `end` floating wall times
 * "HH:MM", `source` a planning source key (`project:<id>`, `label:<id>`,
 * `view:<id>` or ""). Occurrences are derived in `lib/frames.ts`.
 */
export interface Frame extends FrameFields {
  id: string
  title: string
  weekdays: string
  start: string
  end: string
  color: string
  source: string
  from_date: string | null
  until_date: string | null
  position: number
  created_at: number
  deleted_at: number | null
  _clock: Clock
  _e2ee?: RowEncryption
}

/**
 * A slot (OpenSpec change `calendar-slots`, design D1): one block on the Day
 * and Week grid that holds a checklist of small tasks. Personal; `date` is the
 * floating day, `start` a wall time "HH:MM", `minutes` the length, `task_ids`
 * the ordered list (one whole value, at most 20). Which tasks it shows is
 * derived in `lib/slots.ts`; no field is added to tasks.
 */
export interface Slot extends SlotFields {
  id: string
  title: string
  date: string | null
  start: string
  minutes: number
  task_ids: string[]
  color: string
  created_at: number
  deleted_at: number | null
  _clock: Clock
  _e2ee?: RowEncryption
}

/**
 * A standalone note (OpenSpec change `notes-overview`, design D1): a title, a
 * mergeable note document with its Markdown projection, an optional project
 * (which decides its sharing scope, like a task) and labels. Never a task: it
 * shows only on the Notes page, the palette and the Trash.
 */
export interface Note extends NoteFields {
  id: string
  title: string
  description: string
  notes_doc?: string
  project_id: string | null
  labels: string[]
  position: number
  created_at: number
  deleted_at: number | null
  workspace_id?: string | null
  /** Pending appends (rule 5), as on tasks. */
  appends?: Record<string, string>
  _clock: Clock
  _e2ee?: RowEncryption
}

export type { ThemeDocument }

/**
 * A custom theme (OpenSpec change `theme-editor`, design D1): one whole theme
 * document (`lib/theme/format.ts`), personal, chosen for a side as
 * `user:<id>`. Never a content field: an encrypted account stores it in plain text.
 */
export interface CustomTheme extends CustomThemeFields {
  id: string
  doc: ThemeDocument | null
  position: number
  created_at: number
  deleted_at: number | null
  _clock: Clock
  _e2ee?: RowEncryption
}

/**
 * A quarterly or weekly objective (OpenSpec change `plan-objectives`):
 * personal, at most five open per period. `period` is a quarter "YYYY-Qn" or
 * an ISO week "YYYY-Www"; `done_at` is 0 while open. A title this device
 * could not decrypt is the placeholder string.
 */
export interface Objective extends ObjectiveFields {
  id: string
  title: string
  period: string
  position: number
  done_at: number
  created_at: number
  deleted_at: number | null
  _clock: Clock
  _e2ee?: RowEncryption
}

export interface Goal extends GoalFields {
  id: string
  title: string
  start_date: string | null
  target_date: string | null
  parent_id: string | null
  counts_towards_parent: boolean
  weight: number
  pinned_to_today: boolean
  color: string
  icon: string | null
  metric_kind: string
  metric_start: number | null
  metric_target: number | null
  metric_unit: string
  metric_direction: string
  metric_window_weeks: number
  done_at: number
  position: number
  created_at: number
  deleted_at: number | null
  _clock: Clock
  _e2ee?: RowEncryption
}

export interface GoalLink extends GoalLinkFields {
  id: string
  goal_id: string
  target_kind: string
  target_id: string
  weight: number
  position: number
  created_at: number
  deleted_at: number | null
  _clock: Clock
  _e2ee?: RowEncryption
}

export interface GoalMetricEntry extends GoalMetricEntryFields {
  id: string
  goal_id: string
  date: string | null
  value: number
  note: string
  position: number
  created_at: number
  deleted_at: number | null
  _clock: Clock
  _e2ee?: RowEncryption
}

/** One way to reach a person (OpenSpec change people, design D1). */
export interface PersonWay {
  kind: 'phone' | 'email' | 'address' | 'link'
  label: string
  value: string
}

/** Someone the user keeps, who has no account here and is never contacted (people D1). */
export interface Person extends PersonFields {
  id: string
  name: string
  _clock: Clock
  _e2ee?: RowEncryption
}

/** Joins a person and a task; any other role is kept and ignored (people D1). */
export interface PersonLink extends PersonLinkFields {
  id: string
  _clock: Clock
  _e2ee?: RowEncryption
}

/** A day of a person's that comes round every year: YYYY-MM-DD, or --MM-DD without a year. */
export interface PersonDate {
  kind: 'birthday' | 'other'
  label: string
  date: string
}

/** A line of the user's own about a person, such as their shoe size. */
export interface PersonDetail {
  label: string
  value: string
}

/** What `other_id` is to `person_id` (OpenSpec change people-orbit, D1). */
export interface PersonTie extends PersonTieFields {
  id: string
  _clock: Clock
  _e2ee?: RowEncryption
}

/** A day the user was in touch with a person (OpenSpec change people-history, D1). */
export interface PersonTouch extends PersonTouchFields {
  id: string
  _clock: Clock
  _e2ee?: RowEncryption
}

/** A group of people with a rhythm in days, 0 for none (OpenSpec change people-in-touch, D1). */
export interface Circle extends CircleFields {
  id: string
  name: string
  _clock: Clock
  _e2ee?: RowEncryption
}

/**
 * One fact the user asked the assistant to remember (OpenSpec change
 * `assistant-memory`): personal, at most 20 live, sent with every assistant
 * turn and never to MCP clients or routines. A text this device could not
 * decrypt is the placeholder string.
 */
export interface MemoryItem extends MemoryItemFields {
  id: string
  text: string
  position: number
  created_at: number
  deleted_at: number | null
  _clock: Clock
  _e2ee?: RowEncryption
}

/** A task's origin kind; the list is closed (the server refuses any other). */
export type OriginKind = 'url' | 'email' | 'issue' | 'import' | 'obsidian' | 'form' | 'note'

/**
 * A task's origin (task-origin D1): `url` needs `url`, the other kinds need
 * `id`; `provider` is 1–32 of a-z, 0-9 and "-"; `title` at most 500 characters.
 */
export interface Origin {
  kind: OriginKind
  provider?: string
  id?: string
  url?: string
  title?: string
}

/** A custom field value: text, link, date (YYYY-MM-DD) and choice are strings, a multiple choice its options one per line; null clears. */
export type FieldValue = string | number | boolean | null

/** A custom field definition's type; carried as a string so a later type is additive. */
export type FieldType = 'text' | 'number' | 'date' | 'choice' | 'choices' | 'link' | 'checkbox'

/**
 * A custom field definition of one project (OpenSpec `custom-fields`, design D1),
 * or of a workspace when `project_id` is empty (`workspace-fields`, D1).
 * `project_id`, `workspace_id` and `type` never change after creation; `options` holds a choice
 * or multiple choice field's options, one per line, in display order (`""` otherwise).
 */
export interface FieldDef extends FieldDefFields {
  id: string
  name: string
  project_id: string
  /** A FieldType, or a type a newer server added. */
  type: string
  options: string
  position: number
  created_at: number
  deleted_at: number | null
  _clock: Clock
  /** Local-only end-to-end encryption bookkeeping (OpenSpec `e2ee`). */
  _e2ee?: RowEncryption
}

/** Who opened a desk request (OpenSpec `desk-forms`). */
export interface Requester {
  name: string
  email: string
}

/** One field of a request form: the task field it fills (desk-forms D3). */
export interface FormField {
  key: string
  /** title, description, priority, due, deadline or field:<definition id>. */
  target: string
  label: string
  help?: string
  required?: boolean
  kind?: string
}

/** What every request from a form starts with (desk-forms D3). */
export interface FormPresets {
  labels?: string[]
  section_id?: string
  assignee_id?: string
  priority?: number
  billable?: boolean
}

/** A form's colour, derived as a custom accent (desk-form-look D1). */
export interface FormAccent {
  input: string
  light: string
  dark: string
  on: string
  button?: string
}

/**
 * A desk's request form (OpenSpec `desk-forms`): it lives in its project's
 * sharing scope like a section; its public link is server data.
 */
export interface Form extends FormFields {
  id: string
  project_id: string
  name: string
  fields: FormField[] | string
  presets: FormPresets | null
  position: number
  created_at: number
  deleted_at: number | null
  _clock: Clock
  _e2ee?: RowEncryption
}

/**
 * A named, ordered container inside one project (OpenSpec `board-view`): a heading
 * in the list view, a column on the board. `project_id` never changes after creation.
 */
export interface Section extends SectionFields {
  id: string
  name: string
  project_id: string
  position: number
  created_at: number
  deleted_at: number | null
  /** A palette colour, or null (icons-and-section-style). */
  color?: string | null
  /** A name from the icon catalogue, or null (icons-and-section-style). */
  icon?: string | null
  /** The stored flow (project-flow-modes), kept as received; read it with `sectionFlowOf` from lib/flow.ts. */
  flow_mode?: string
  _clock: Clock
}

export interface Label extends LabelFields {
  id: string
  name: string
  color: string
  /** A name from the icon catalogue, or null/absent for the colour dot (OpenSpec change label-icons). */
  icon?: string | null
  position: number
  created_at: number
  deleted_at: number | null
  /** Workspace id (OpenSpec change `workspaces`), null or absent for the default workspace. Read with `Partition` from lib/workspaces.ts. */
  workspace_id?: string | null
  /** The label page's display options (list-display-options D1); "" or absent reads as the default. Read with `listDisplayOf` from lib/listDisplay.ts. */
  group_by?: string
  sort_by?: string
  sort_dir?: string
  /** The label page's row layout (row-layouts D1); '' or absent follows the account's. */
  row_layout?: string
  _clock: Clock
}

export type ViewKind = 'list' | 'dashboard'
export type GroupBy = 'project' | 'due' | 'deadline' | 'priority' | 'label' | 'assignee' | 'workspace' | 'none'
export type FieldSortBy = `field:${string}`
export type SortBy = 'due' | 'priority' | 'position' | 'created' | 'title' | 'deadline' | 'urgency' | FieldSortBy
export type SortDir = 'asc' | 'desc'

export const VIEW_KINDS: readonly ViewKind[] = ['list', 'dashboard']
export const GROUP_BY_OPTIONS: readonly GroupBy[] = ['project', 'due', 'deadline', 'priority', 'label', 'assignee', 'workspace', 'none']
export const SORT_BY_OPTIONS: readonly SortBy[] = ['due', 'priority', 'position', 'created', 'deadline', 'title', 'urgency']

const FIELD_SORT_PREFIX = 'field:'
const FIELD_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** Client parsing is deliberately tolerant: sync preserves strings the REST API rejects. */
export function fieldSortId(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith(FIELD_SORT_PREFIX)) return null
  const id = value.slice(FIELD_SORT_PREFIX.length)
  return FIELD_ID_PATTERN.test(id) ? id : null
}

export function fieldSortBy(id: string): FieldSortBy {
  return `${FIELD_SORT_PREFIX}${id}`
}

/** Whether a stored or selected sort value names a custom field by its definition id. */
export function isFieldSortBy(value: unknown): value is FieldSortBy {
  return fieldSortId(value) !== null
}

/** A stored sort_by as one page reads it: a field sort, an allowed option, or the fallback. */
export function readSortBy(value: unknown, options: readonly SortBy[], fallback: SortBy): SortBy {
  if (isFieldSortBy(value)) return value
  return typeof value === 'string' && options.includes(value as SortBy) ? value as SortBy : fallback
}

export const SORT_DIR_OPTIONS: readonly SortDir[] = ['asc', 'desc']
export type ViewLayout = 'list' | 'board'
export const VIEW_LAYOUTS: readonly ViewLayout[] = ['list', 'board']
/** What a row can show beside its title (views-and-display D3), in the display panel's order. */
export type RowProperty = 'date' | 'project' | 'labels' | 'estimate' | 'assignee' | 'deadline' | 'start' | 'origin' | 'energy' | 'notes' | 'priority_details' | 'workspace'
/** The properties every page's Show on rows offers, shown until hidden. */
export const ROW_PROPERTIES: readonly RowProperty[] = ['date', 'project', 'labels', 'estimate', 'assignee', 'deadline', 'start', 'origin', 'energy', 'notes', 'priority_details']
/**
 * A view's opt-in properties (row-workspace-chip D1): hidden until shown, stored in
 * hidden_props as `+name` while shown. Only views offer them.
 */
export const OPT_IN_ROW_PROPERTIES: readonly RowProperty[] = ['workspace']
/** A view's Show on rows, in the panel's order. */
export const VIEW_ROW_PROPERTIES: readonly RowProperty[] = [...ROW_PROPERTIES, ...OPT_IN_ROW_PROPERTIES]

/** A view's hidden properties from its stored hidden_props: the named ones, and each opt-in one not stored as `+name`. */
export function readHiddenProps(stored: unknown): RowProperty[] {
  const list: unknown[] = Array.isArray(stored) ? stored : []
  return VIEW_ROW_PROPERTIES.filter((p) => OPT_IN_ROW_PROPERTIES.includes(p) ? !list.includes(`+${p}`) : list.includes(p))
}

/** The stored hidden_props of a view's hidden properties: the inverse of readHiddenProps. */
export function storedHiddenProps(hidden: readonly RowProperty[]): string[] {
  return VIEW_ROW_PROPERTIES.flatMap((p) => OPT_IN_ROW_PROPERTIES.includes(p) ? (hidden.includes(p) ? [] : [`+${p}`]) : hidden.includes(p) ? [p] : [])
}

/**
 * A saved view (OpenSpec `custom-views`): a filter query plus presentation options.
 * The enumerations are stored as received; a value this build does not know (sent by
 * a newer client) is kept in the row and mapped to the default when read, see
 * `viewOptions` in lib/views.ts. `panels` holds view ids and is only used by dashboards.
 */
export interface View extends ViewFields {
  id: string
  name: string
  query: string
  kind: string
  group_by: string
  sort_by: string
  sort_dir: string
  pinned: boolean
  position: number
  color: string
  panels: string[]
  /** List views only: what a drop into a board column showing this view changes (OpenSpec change `rule-boards`). */
  on_drop: OnDropRule | null
  /** List views only (views-and-display D2): `list` or `board`, columns by the grouping; unknown values read as `list`. */
  layout?: string
  /** List views only: completed matches are listed too, when the query does not name a state itself. */
  show_completed?: boolean
  /** List views only: the row properties the view hides (ROW_PROPERTIES), and `+workspace` while it shows the opt-in Workspace (readHiddenProps). */
  hidden_props?: string[]
  /** The view's row layout (row-layouts D1): 'line' or 'detailed'; '' or absent follows the account's. */
  row_layout?: string
  /** List layout only: 'nested' shows a match under its matching parent (GitHub issue 1108); else the flat list. */
  subtasks?: string
  /** 'first' puts tasks without a date first under a date order or grouping (GitHub issue #3264); else last. */
  undated?: string
  created_at: number
  deleted_at: number | null
  /** Workspace id (OpenSpec change `workspaces`), null or absent for the default workspace. Read with `Partition` from lib/workspaces.ts. */
  workspace_id?: string | null
  /** A catalogue icon name (sidebar-polish D4); null, absent or unknown shows the default icon of the view's kind. */
  icon?: string | null
  _clock: Clock
}

export const RULE_DUE = ['today', 'tomorrow', 'next-week', 'clear'] as const
export const RULE_START = ['someday', 'clear'] as const
/** A rule's Status: Won't do closes the task without it being done (GitHub issue #4202). */
export const RULE_STATE = ['complete', 'reopen', 'wont-do'] as const

/**
 * A saved list view's on-drop rule (rule-boards D2): at most one choice per kind.
 * Synced as one whole value; a key this build does not know is kept in the row
 * and ignored when planning.
 */
export interface OnDropRule {
  add_labels?: string[]
  remove_labels?: string[]
  priority?: Priority
  /** A word, or a number of days from today (a "Rest of the week" column: date-board). */
  due?: (typeof RULE_DUE)[number] | { in_days: number }
  start?: (typeof RULE_START)[number]
  section?: { project_id: string; section_id: string | null }
  state?: (typeof RULE_STATE)[number]
}

/** Trigger kinds of an automation rule (automation-rules "Rule validation"). */
export const RULE_TRIGGERS = ['task.created', 'task.completed', 'task.reopened', 'label.added', 'label.removed', 'assigned.to_me', 'task.moved', 'task.changed', 'due.reached', 'overdue', 'schedule', 'manual', 'webhook',
  'note.created', 'note.edited', 'note.label.added'] as const
/** The fields a `task.changed` trigger can watch (task-changed-trigger D2), in display order. */
export const TASK_CHANGE_FIELDS = ['due', 'deadline', 'start', 'project', 'section', 'priority', 'assignee'] as const
export type TaskChangeField = (typeof TASK_CHANGE_FIELDS)[number]
export type RuleTriggerKind = (typeof RULE_TRIGGERS)[number]

/** An automation rule's trigger: one kind with the members it takes. */
export interface RuleTrigger {
  kind: RuleTriggerKind
  label_id?: string
  project_id?: string
  section_id?: string | null
  /** `schedule`: HH:MM in the user's zone, on these weekdays (1 Monday … 7 Sunday). */
  at?: string
  weekdays?: number[]
  /** `schedule` instead of weekdays: days of the month, 1 to 31 or "last" (routines-dynamic-data D5). */
  month_days?: (number | 'last')[]
  /** `manual`: what it runs on, a task (also when absent) or a note (notes-in-routines D2). */
  on?: 'task' | 'note'
  /** `task.changed`: fires when one of these fields of an existing task changes. */
  fields?: TaskChangeField[]
}

/** A date predicate (`due`, `deadline`). */
export type RuleDatePredicate = 'none' | 'set' | 'today' | 'overdue' | { within_days: number }
/** A minutes predicate (`estimate`, `tracked`). */
export type RuleMinutesPredicate = 'none' | { min_minutes: number } | { max_minutes: number }

/** An automation rule's condition: every predicate that is set must hold (automation-rules "Conditions"). */
export interface RuleCondition {
  /** No project, one of the projects, or none of them (`not_in`, routine-conditions D2). */
  project?: 'none' | { in: string[]; descendants?: boolean } | { not_in: string[]; descendants?: boolean }
  section?: 'none' | { in: string[] } | { not_in: string[] }
  labels?: { any?: string[]; all?: string[]; none?: string[] }
  priority?: { in: number[] } | { not_in: number[] }
  due?: RuleDatePredicate
  deadline?: 'none' | 'set' | { within_days: number }
  start?: 'someday' | 'deferred' | 'none'
  evening?: boolean
  blocked?: boolean
  assignee?: 'me' | 'none' | 'anyone'
  origin?: 'none' | { kind: OriginKind }
  habit?: boolean
  estimate?: RuleMinutesPredicate
  tracked?: 'none' | { min_minutes: number }
  /** No field of the task changed in this many days (routines-dynamic-data D5). */
  unchanged?: { days: number }
}

/** An automation rule's actions: the on-drop keys plus the automation keys (automation-rules "Actions"). */
export interface RuleActions extends Omit<OnDropRule, 'due'> {
  due?: (typeof RULE_DUE)[number] | { in_days: number }
  deadline?: 'clear' | { in_days: number }
  assignee?: 'me' | 'clear'
  comment?: { text: string }
  notify?: true
  webhook?: { webhook_id: string }
  /** A routine's Change tasks step only (ruleval.ParseStepActions): move the tasks to the Trash. */
  trash?: true
}

/** One run of an automation rule (GET /api/v1/rules/{id}/runs); titles are never stored. */
export interface RuleRun {
  id: number
  rule_id: string
  occurrence: string
  task_id?: string
  at: number
  outcome: 'pending' | 'applied' | 'already_matched' | 'skipped' | 'stopped' | 'failed' | 'partial'
  reason?: string
  changes: { task_id: string; fields: Record<string, unknown> }[]
  depth: number
}

/** One step of a routine run (routines-engine D10): ids, counts and codes, never text. */
export interface RoutineStepRecord {
  index: number
  step_id: string
  kind: string
  status: 'ok' | 'skipped' | 'ended' | 'failed' | 'unavailable' | 'truncated'
  duration_ms: number
  items: number
  output: string
  ids: string[]
  error?: string
  /** A test's preview of the step's output (titles included, never stored). */
  preview?: unknown
  /** An AI step's tokens, and a test's estimate before the model is called (routines-ai-step D11). */
  tokens?: number
  estimate?: number
  warning?: { step: string; kind: string; reason: string; setting?: string; message: string }
}

/** A routine run (GET /api/v1/rules/{id}/runs/{run}, GET /api/v1/me/rules/runs). */
export interface RoutineRun {
  id: number
  run_id: string
  rule_id: string
  task_id?: string
  /** The standalone note a note routine ran on (notes-in-routines). */
  note_id?: string
  at: number
  outcome: RuleRun['outcome'] | 'ended' | 'proposal' | 'waiting_device' | 'missed'
  reason?: string
  source: 'event' | 'schedule' | 'due' | 'manual' | 'webhook' | 'mcp' | 'test'
  run_as: string
  test: boolean
  steps_count: number
  writes: number
  duration_ms: number
  undone_at: number | null
  failed_step: number
  steps?: RoutineStepRecord[]
  /** AI tokens of the run; an AI result applied without asking; its proposal (routines-ai-step). */
  tokens?: number
  ai_auto?: boolean
  proposal?: RoutineProposal
  /** What the run's Ask AI steps showed, kinds and parameters only (assistant-routine-blocks D1). */
  blocks?: RoutineRunBlock[]
}

/** A block a routine run showed: tasks, a day or week of the calendar, or deadlines (assistant-routine-blocks D1). */
export type RoutineRunBlock =
  | { kind: 'tasks'; ids: string[] }
  | { kind: 'calendar'; date: string; span: 'day' | 'week' }
  | { kind: 'deadlines'; from: string; to: string }

/** A run the Inbox card lists (routines-editor D10; proposals: routines-ai-step D2). */
export interface RoutineInboxRun extends RoutineRun {
  /** waiting: a run of an encrypted account waiting for one of the user's devices (routines-ai-step D9). */
  kind: 'failure' | 'success' | 'proposal' | 'waiting'
}

/** One reviewable item of a routine's proposal (routines-ai-step D3). */
export interface RoutineProposalItem {
  key: string
  kind: 'create' | 'change' | 'notify' | 'webhook' | 'email'
  entity?: string
  id?: string
  fields?: Record<string, unknown>
  before?: Record<string, unknown>
  /** Text the AI wrote ("Written by AI"). */
  ai: boolean
  side?: { kind: string; notice?: { text: string; taskId?: string }; fired?: { taskId?: string }; hook?: string; delivery?: { Text?: string | null }; mail?: { Subject: string; Text: string }; members?: string[] }
}

/** What applying a proposal did. */
export interface RoutineProposalApplied {
  state: RoutineProposal['state']
  applied: number
  skipped: number
  changed: number
  refused: number
  run_id: string
  rule_id: string
}

/** A routine's AI mode (routines-ai-step D4, D5): auto when it applies AI results itself. */
export interface RoutineAIMode {
  auto: boolean
  /** ai_apply is "auto". */
  asked: boolean
  /** Why auto mode is off although asked: limit, failures, disallowed_write or agent. */
  reason?: string
  at?: number
  /** The first step Apply without asking cannot run with, and what it does. */
  blocked?: { step: string; what: string }
}

/** GET /api/v1/rules/{id}/ai-usage. */
export interface RoutineAIUsage {
  days: { day: string; tokens: number }[]
  budget: number
  mode: RoutineAIMode | null
}

/** A routine's proposal: its planned changes waiting for review (routines-ai-step D2). */
export interface RoutineProposal {
  id: string
  rule_id: string
  run_id: string
  created_at: number
  expires_at: number
  state: 'waiting' | 'applied' | 'partly_applied' | 'dismissed' | 'expired'
  items: number
  applied: number
  skipped: number
  encrypted: boolean
  list?: RoutineProposalItem[]
  envelope?: string
}

/** A test of a routine or a draft (POST …/run with test, POST /api/v1/rules/test). */
export interface RoutineTestResult {
  run: RoutineRun
  steps: RoutineStepRecord[]
  writes: number
  test: boolean
}

/** One step kind of GET /api/v1/me/rules/catalogue: whether it is available now. */
export interface RoutineCatalogueEntry {
  kind: string
  group: string
  available: boolean
  reason?: string
  setting?: string
}

/** The Rules page's server state (GET /api/v1/me/rules). */
export interface RulesStatus {
  enabled: boolean
  paused: boolean
  rules: Record<string, {
    last_run?: number; runs_7d?: number; paused_reason?: string
    /** A shared routine's run-as person, null before anyone turned it on (routines-shared D4). */
    run_as?: { id: string; name: string } | null
    /** Whose edit paused it (paused_reason edited_by_other, D5). */
    paused_by?: { id: string; name: string }
  }>
}

/** The owner's automations switch (GET /api/v1/settings/automations). */
export interface AutomationsSetting {
  enabled: boolean
  locked: boolean
  locked_by: string
}

/**
 * An automation rule (OpenSpec change `automation-rules`): personal like a label,
 * run by the server for its author. `trigger`, `condition` and `actions` are each
 * one whole value; a key this build does not know is kept in the row.
 */
export interface Rule extends RuleFields {
  id: string
  name: string
  enabled: boolean
  trigger: RuleTrigger | null
  condition: RuleCondition | null
  actions: RuleActions | null
  /** A routine's steps (routines-engine D2): null reads the rule as one Change tasks step with `actions`. */
  steps?: RoutineStep[] | null
  position: number
  created_at: number
  deleted_at: number | null
  _clock: Clock
  _e2ee?: RowEncryption
}

/** The type of a routine step's output (routines-engine D3); lines is a list of text. */
export type RoutineStepType = 'text' | 'task' | 'tasks' | 'note' | 'notes' | 'project' | 'date' | 'number' | 'lines' | 'none'

/** A step input: a reference to the trigger, an earlier step or a Repeat's item, or a literal. */
export type RoutineArg = { ref: string } | { literal: unknown }

/** One step of a routine (routines-engine D3); `then`/`otherwise` for if, `do` for repeat. */
export interface RoutineStep {
  id: string
  kind: string
  in?: Record<string, RoutineArg>
  then?: RoutineStep[]
  otherwise?: RoutineStep[]
  do?: RoutineStep[]
}

/**
 * 'deadline' (OpenSpec change `deadlines`): offset from 09:00 local on the task's deadline.
 * 'arrive' and 'leave' (OpenSpec change `location-reminders`): fire on a phone that
 * enters or leaves the circle of `radius_m` around the task's location; never a `fire_at`.
 */
export type ReminderKind = 'relative' | 'absolute' | 'deadline' | 'arrive' | 'leave'

/**
 * A reminder on a task (OpenSpec change `reminders`). `fire_at` is always the
 * resolved instant (Unix ms): for a relative reminder it is the task's due time
 * (09:00 local for a date-only due) plus `offset_minutes`, recomputed by the device
 * that changes the due date; null while the task has no due date. `delivered_at`
 * is written by the server when a push went out; a delivery older than `fire_at`
 * belongs to an earlier firing (a snooze or a moved due date).
 */
export interface Reminder extends ReminderFields {
  id: string
  task_id: string
  kind: ReminderKind
  offset_minutes: number | null
  fire_at: number | null
  delivered_at: number | null
  dismissed_at: number | null
  created_at: number
  deleted_at: number | null
  /** Metres, 100–5,000, only on the location kinds (absent on rows from older clients). */
  radius_m?: number | null
  /** Rings as an alarm in the iPhone app (ios-urgent-alarms); absent on rows from older clients. */
  urgent?: boolean
  /** Fires again every that many minutes, 15–1,440, until the task is completed (repeating-reminders); absent on rows from older clients. */
  repeat_minutes?: number | null
  /** A relative reminder typed as a time of day, HH:MM: it stays at that time when the due changes (reminder-keeps-time); absent on rows from older clients. */
  at_time?: string | null
  _clock: Clock
}

/**
 * A threaded markdown comment on a task (OpenSpec `comments-and-activity`). It
 * syncs in its task's scope. The server sets the rules: `author_id` is the
 * submitting account, only the author edits (`body`, `mentions`, `edited_at`),
 * the author, project admins and the owner may set `deleted_at`, and `mentions`
 * keeps current members only (always empty on a personal task).
 */
export interface Comment extends CommentFields {
  id: string
  task_id: string
  parent_id: string | null
  body: string
  author_id: string
  mentions: string[]
  created_at: number
  edited_at: number | null
  deleted_at: number | null
  /** The name a guest typed on a task page (task-pages D6); null for members' comments. */
  guest_name?: string | null
  /** The task page a guest reply came through (task-pages D6); null otherwise. */
  page_id?: string | null
  /**
   * Reactions per account (editor-everywhere D8): `reactions[accountId]` is that
   * account's list of names from REACTION_NAMES, each synced as its own
   * `reactions.<account>` op so concurrent reactions never overwrite each other.
   */
  reactions?: Record<string, string[]>
  /** The standalone note a passage comment is on, instead of a task (note-passage-comments D1); task_id is then "". */
  note_id?: string | null
  /** The commented passage, JSON {quote, before, after}, on a thread's first comment (D2). */
  anchor?: string | null
  /** When the thread was resolved; null while it is open (D3). */
  resolved_at?: number | null
  _clock: Clock
}

/**
 * One stretch of work on a task (OpenSpec `time-tracking`, D1). It syncs in its
 * task's scope; the server sets the rules: `user_id` is the submitting account and
 * never changes, only the author edits (`started_at`, `ended_at`, `note`), the
 * author, project admins and the owner may set `deleted_at`, and viewers cannot
 * create entries. `ended_at` is null while the entry runs; a user has at most one
 * running entry, a rule every device applies (lib/time.ts `repairs`). `note` is
 * user-written text and encrypted for an encrypted account.
 */
export interface TimeEntry extends TimeEntryFields {
  id: string
  task_id: string
  user_id: string
  /** Unix ms. */
  started_at: number
  /** Unix ms, or null while the entry runs. */
  ended_at: number | null
  /** The device that started or logged it ("server" for the REST API). */
  device_id: string
  note: string
  created_at: number
  deleted_at: number | null
  _clock: Clock
}

/**
 * One device's count toward one day of an amount habit (OpenSpec
 * `habit-targets`, D2). Its id is `nameId(series_id:date:device)`, so each
 * device writes only its own row; the day's amount is the sum of the day's
 * live tallies (lib/habits.ts `amountsOf`). It syncs in its series' scope.
 */
export interface HabitTally extends HabitTallyFields {
  id: string
  series_id: string
  /** The day the count is toward, YYYY-MM-DD (null only before its op arrives). */
  date: string | null
  device: string
  count: number
  created_at: number
  deleted_at: number | null
  _clock: Clock
}

/**
 * A file or link on a task or one of its comments (OpenSpec `attachments`, D1).
 * The metadata syncs as ops; a file's bytes travel separately (D3): the device
 * keeps them in `attachmentBlobs` until the server stores them and says so with
 * `uploaded_at`. A non-null `url` makes it a link.
 */
export interface Attachment extends AttachmentFields {
  id: string
  task_id: string
  comment_id: string | null
  name: string
  mime: string
  /** Stored byte count (the envelope for an encrypted file); 0 for a link. */
  size: number
  /** Hex SHA-256 of the stored bytes; "" for a link. */
  sha256: string
  url: string | null
  encrypted: boolean
  author_id: string
  created_at: number
  /** Written by the server only, once the file is stored. */
  uploaded_at: number | null
  deleted_at: number | null
  _clock: Clock
}

/**
 * One user's personal preferences for a project (OpenSpec `activity-feed`, D1),
 * keyed by the project id. Always stored in the author's personal scope by the
 * server, also for shared projects, so it follows the user to their own devices
 * and never reaches other members. Stored locally in the `prefs` table.
 */
export interface ProjectPrefs extends ProjectPrefsFields {
  id: string
  /** Activity of the project up to this event time (Unix ms) has been seen; 0 = never marked. */
  feed_seen_at: number
  /** When this user last marked the project reviewed in the review's project walk (open-loops-method D4), Unix ms; 0 = never. */
  reviewed_at: number
  /** The project list's display options (list-display-options D1), personal; "" or absent reads as the default. */
  group_by?: string
  sort_by?: string
  sort_dir?: string
  /** The project list's row layout (row-layouts D1); '' or absent follows the account's. */
  row_layout?: string
  /** The review interval (project-review-cadence D2), kept as received; read it with `reviewEveryOf` from lib/reviewCadence.ts. */
  review_every?: string
  _clock: Clock
}

/** Date and time preference values (OpenSpec `date-time-preferences`); unknown values read as 'system'. */
export type DateFormatPref = 'system' | 'day-month' | 'day-month-dots' | 'month-day' | 'iso'
/** Interface language preference (app-localization D1): 'system' or a shipped language code. */
export type LanguagePref = 'system' | LanguageCode
export type TimeFormatPref = 'system' | '12h' | '24h'
export type WeekStartPref = 'system' | 'mon' | 'sun' | 'sat'

/** The user's date and time preferences: the synced `user_prefs` entity, one row with id "me" in the personal scope. */
export interface UserPrefs extends UserPrefsFields {
  id: string
  date_format: DateFormatPref
  time_format: TimeFormatPref
  week_start: WeekStartPref
  /** Day start (day-boundary): `HH:MM` from 00:00 to 06:00; empty, malformed or out-of-range values read as midnight. */
  day_start: string
  /** Appearance (theming): unknown values read as the defaults. */
  theme_mode: ThemeModePref
  theme_accent: string
  /** Promoted sidebar destinations (ux-overhaul): comma-separated view ids; unknown ones are ignored. */
  sidebar_destinations: string
  /** Row density (ux-overhaul): comfortable (default) or compact; unknown values read as comfortable. */
  density: string
  /** Row detail (calm-rows): calm (default) or detailed; unknown values read as calm. */
  row_detail: string
  /** Favourites (sidebar-favourites D1): ordered, comma-separated `kind:id` entries; unknown kinds and missing items are ignored. */
  favourites: string
  /** The first-run card (ux-overhaul, first-run): "done" once finished or skipped on any device. */
  first_run: string
  /** Interface language (app-localization D1): 'system' or a shipped code; unknown values read as 'system'. */
  language: string
  /** The owner's welcome note (welcome-note): "seen" once closed on any device. */
  welcome: string
  /** How you work (open-loops-method D2): lists | companion | first; unknown or empty values read as lists. */
  method_mode: string
  /** The first-day checklist (moments-and-onboarding D5): "hidden" once hidden on any device; anything else reads as shown. */
  start_checklist: string
  /** One-time suggestions (start-guide-discovery D4): comma-separated tip ids already offered; unknown ids are kept. */
  tips: string
  /**
   * Focus timer preferences (focus-mode D5): mode pomodoro | flowtime | countdown,
   * auto-start none | breaks | work | both, sound off | on; lengths in minutes
   * (1-180), the long-break cycle (1-12) and the break reminder (0 = off, else
   * 15-240). Empty, zero, unknown or out-of-range values read as the defaults.
   */
  focus_mode: string
  focus_auto_start: string
  focus_sound: string
  focus_work_minutes: number
  focus_short_break_minutes: number
  focus_long_break_minutes: number
  focus_long_break_every: number
  focus_break_after_minutes: number
  /** Maps on this user's devices (task-locations D6): 'off' turns them off; '' and anything else read as on. */
  maps?: string
  /** Haptic feedback on this user's devices (motion-v2 D6): 'off' turns the tick off; '' and anything else read as on. */
  haptics?: string
  /** The day pages' briefing (briefing-links D4): 'hidden' hides it; '' and anything else read as shown. */
  briefing?: string
  /** How a task opens from a list (task-side-panel D1): 'panel' docks it beside the list from 1024 px; '' and anything else read as 'page'. */
  task_open?: string
  /** Click a task to (click-default D1): 'select' or 'open'; '' and anything else follow the server's default. */
  row_click?: string
  /** #3311: "never" keeps a double-clicked or Enter-ed task in the side panel instead of opening its page. */
  panel_page?: string
  /** #3273: a saved view whose open tasks Today also lists under the focus; '' or an unknown view is none. */
  today_view?: string
  /** #3195: 'on' keeps a task due today out of Today until its start time; '' and anything else list it all day. */
  start_time_hold?: string
  /** The account's task row layout (row-layouts D1): 'line' or 'detailed'; '' and anything else read as 'line'. */
  row_layout?: string
  /** Today's agenda of calendar events (today-agenda D1): 'shown' shows it; '' and anything else read as hidden. */
  today_events?: string
  /** The personal lists show tasks assigned to others (others-tasks-toggle D1): 'all' shows them; '', 'mine' and anything else read as hidden. */
  today_assignees?: string
  /** Upcoming's calendar events (today-agenda): 'shown' lists them on each day; '' and anything else read as hidden. */
  upcoming_events?: string
  /** Where new tasks are added from a list's quick add (add-position D1): 'top' or 'bottom'; '' and anything else read as 'bottom'. */
  add_position?: string
  /** Default reminder for tasks with a time (default-reminders D1): minutes from the due time as a decimal string; '' or anything malformed reads as none. */
  reminder_default_timed?: string
  /** Default reminder for tasks with a date only (default-reminders D1): minutes from 09:00 on the due date; '' or anything malformed reads as none. */
  reminder_default_dated?: string
  /** Sidebar counts (sidebar-polish D1): 'all' shows every list's count at rest; '' and anything else read as Inbox and Today only. */
  sidebar_counts?: string
  /** Primary destination order (sidebar-polish D3): comma-separated destination ids; unknown ids are ignored and kept. */
  sidebar_order?: string
  /** The phone tab bar's four places (tab-bar-places D2); empty is the default bar. */
  tab_bar?: string
  /** The fields of a task and how they show (task-fields D1); empty is the default layout. */
  task_fields?: string
  /** Countdown presets (focus-everywhere D5): comma-separated minutes (5-180, at most four); '' or unreadable reads as 10,20,40. */
  focus_presets?: string
  /** Background noise (focus-everywhere D6): off | white | pink | brown; '' and anything else read as off. */
  focus_noise?: string
  /** End-of-session sound length (focus-end-alert D1): short | long, read while focus_sound is 'on'; '' and anything else read as short. */
  focus_alert?: string
  _clock: Clock
}

export type ThemeModePref = 'system' | 'light' | 'dark'

/**
 * When the user last finished a weekly review (OpenSpec change `stats-and-review`,
 * design D4): the synced personal `review` entity, one row with id "me". Not
 * content: never encrypted, and it derives no activity event.
 */
/**
 * When a note comes back in Resurface (OpenSpec change notes-resurface, D1): one
 * personal row per note the user has decided on, keyed by the note's id.
 */
export interface Resurface extends ResurfaceFields {
  id: string
  /** The logical day it is due again (YYYY-MM-DD). */
  next_day: string
  /** Its place in the intervals 3, 7, 30, 90 days (0 to 3). */
  step: number
  /** The logical day of the latest decision; counts it in that day's few. */
  seen_day: string
  _clock: Clock
}

export interface Review extends ReviewFields {
  id: string
  /** Unix ms of the latest finish; 0 = never. */
  completed_at: number
  /** The last Daily check and Monthly look (open-loops-method D5), Unix ms; 0 = never. */
  daily_at: number
  monthly_at: number
  /** Today's focus (open-loops-method D5): the local date it was chosen on and up to three comma-separated task ids. */
  focus_date: string
  focus: string
  /** The latest Close the day (close-the-day D5), Unix ms; 0 = never. */
  closed_at: number
  /** The logical date that close closed (close-the-day-v2 D1), YYYY-MM-DD; "" = the logical day of `closed_at`. Not content. */
  closed_day: string
  /** The one-line note for tomorrow written at that close; content (encrypted for encrypted accounts). */
  tomorrow_note: string
  /** The latest carry-over as JSON (ux-feedback-2 D1), "" = none: what Reopen the day puts back. Not content. */
  carry_over: string
  _clock: Clock
}

export type ActivityKind =
  | 'created' | 'completed' | 'reopened' | 'deleted' | 'restored' | 'rescheduled' | 'assigned' | 'unassigned'
  | 'moved' | 'dependencies' | 'archived' | 'unarchived' | 'edited' | 'commented' | 'comment_edited' | 'comment_deleted'
  | 'time_tracked' | 'time_changed'

/** One field transition inside an activity event. */
export interface ActivityChange {
  field: string
  from: unknown
  to: unknown
}

/**
 * An activity event derived from ops (comments-and-activity, design D4); the
 * same rule runs on the server (internal/activity). `id` is the id of the
 * group's first op, so a page fetched from the server and a locally derived
 * event for the same group share it.
 */
export interface ActivityEvent {
  id: string
  kind: ActivityKind
  actor: string
  entity: 'task' | 'project' | 'comment' | 'time_entry'
  entityId: string
  taskId?: string
  /** A time entry's event: the tracked length in whole minutes (workspace-activity D3). */
  minutes?: number
  ts: number
  opIds: string[]
  changes: ActivityChange[]
  /** Only for a public link's ticks: the device public:<link-id> (public-links). */
  device?: string
  /** Server pages only: display names resolved by the server. */
  actorName?: string
  /** The task's current title. */
  taskTitle?: string
  /** The task's title at the event's time (activity-title-then): from the server, or worked out on the device; absent when unknown. */
  taskTitleThen?: string
  /** Feed (activity-feed): the shared project the event belongs to; set by the feed route and the local feed. */
  projectId?: string
  projectName?: string
}

/**
 * One op as recorded in the local `activity` table: who wrote it and the field's
 * value before this device applied it. `projectKey` is the project the op
 * belongs to ('inbox' for the Inbox), used for per-project views and retention;
 * `taskId` is the task (or the commented task) for per-task views.
 */
export interface ActivityEntry {
  id: string
  actor: string
  entity: 'task' | 'project' | 'comment' | 'time_entry'
  entityId: string
  field: string
  value: unknown
  ts: number
  device: string
  from?: unknown
  projectKey: string
  taskId?: string
}

export interface ActivityPage {
  events: ActivityEvent[]
  more: boolean
  cursor?: string
}

/** A device's push subscription as the server reports it (never the endpoint or keys). */
export interface PushSubscriptionStatus {
  id: string
  deviceId: string
  includeContent: boolean
  /** The push categories this device opted in to (push-categories D1); absent from an older server, and an older one lists only `assigned` and `status`. */
  notify?: Partial<PushNotify>
  createdAt: number
  lastOkAt: number | null
  lastError: string
  failures: number
  /** The push service failed repeatedly: the device should re-enable notifications. */
  needsRenewal: boolean
}

/**
 * A device's choice of push categories (push-categories D1): the delivery
 * channels' events (`ChannelEvent`), and a push's `type` is its category.
 * Reminders are on by default, the others off.
 */
export type PushNotify = Record<'reminder' | 'assigned' | 'mentioned' | 'unblocked' | 'status' | 'page' | 'routine', boolean>

/** GET and PUT /api/v1/settings/push/apple-relay (OpenSpec change ios-push-relay). */
export interface AppleRelaySetting {
  enabled: boolean
  /** The relay's address in use. */
  url: string
  /** The environment variable that sets the address, if one does. */
  urlFixedBy: string | null
}

/** Answer of POST /api/v1/push/test (OpenSpec `push-test-delivery`). */
export interface PushTestResponse {
  outcome: 'sent' | 'no_subscription' | 'gone' | 'failed'
  testId?: string
  subscription?: PushSubscriptionStatus | null
  /** The push service's HTTP status, for `failed` (absent when it could not be reached). */
  status?: number
  error?: string
}

/** Account role on the server (OpenSpec `user-management`). */
export type AccountRole = 'owner' | 'admin' | 'member'

export interface User {
  id: string
  email: string
  name: string
  role: AccountRole
  createdAt: number
}

/**
 * The Profile card's data (OpenSpec change settings-refresh, design D10): server
 * account data, never an op. `avatarVersion` is 0 without a picture.
 */
/** Whether the owner connected a speech service, and its host (settings-refresh D7). */
/** `own`: the provider of the user's own key that writes down saved recordings (voice-notes-transcribe). */
export interface SpeechService { connected: boolean; host?: string; own?: 'openai' | 'gemini' }

/** The owner's view of the speech service: never the key. */
export interface SpeechSettings {
  url: string
  model: string
  keySet: boolean
  /** Fields fixed by OPENTODO_STT_URL, _MODEL or _KEY_FILE. */
  locked: ('url' | 'model' | 'key')[]
  connected: boolean
  host?: string
}

/** A change from the owner's card: an absent field is kept, an empty key removes it. */
export interface SpeechSettingsInput { url?: string; model?: string; key?: string }

export interface Profile {
  user: User
  avatarVersion: number
  /** An email change waiting for the link sent to it. */
  pendingEmail?: string
  /** The sign-in provider of an account that signs in only through single sign-on. */
  emailManagedBy?: string
  /** Whether an email change waits for a link (otherwise it applies at once). */
  emailByLink: boolean
  /** Whether the address was confirmed by a link; absent from older servers (confirm-current-email). */
  emailVerified?: boolean
}

/**
 * An entry of the server's user list (owner and admins only). Fetched live and
 * kept in component state: never written to IndexedDB or any cache.
 */
export interface AdminUser extends User {
  lastLoginAt: number | null
  status: 'active' | 'deactivated'
}

/** What a reset link reveals to its holder. */
export interface ResetPreview {
  email: string
  expiresAt: number
}

export interface AuthStatus {
  setupRequired: boolean
  /** The first account needs OPENTODO_SETUP_TOKEN (owner-bootstrap); absent on older servers. */
  setupTokenRequired?: boolean
  /** Without a token, setup from outside the server's local network needs the
   * one-time code printed in the server log (trusted-client-identity); absent on older servers. */
  setupCodeRequired?: boolean
  /** The code is asked for because the page was opened under a domain name while the server has no OPENTODO_BASE_URL (host-check-without-base-url). */
  setupCodeForHost?: boolean
  signupAllowed: boolean
  authenticated: boolean
  user: User | null
  version: string
  /** Server has an https (or localhost) base URL, so passkey ceremonies work. */
  passkeysAvailable?: boolean
  /** Host passkeys are bound to (the base URL's host); absent on older servers. */
  passkeyDomain?: string
  /** Second-factor state of the signed-in account (absent when anonymous). */
  mfa?: MfaStatus
  /** Single sign-on (OpenSpec `oidc-login`); absent on servers without it. */
  oidc?: OidcStatus
  /** End-to-end encryption of the signed-in account (OpenSpec `e2ee`); absent on older servers. */
  encryption?: EncryptionStatus
  /** Oldest web client that understands ciphertext values (OpenSpec `e2ee`, design D9). */
  minClientVersion?: number
  /** Public demo instance (OpenSpec `demo-mode`, `demo-sandboxes`); absent on a normal server. */
  demo?: DemoInfo
  /** The instance's name and logo (OpenSpec `instance-branding`); absent on older servers. */
  branding?: { name: string; logoVersion: number }
  /** The version of the instance's themes (theme-instance-default D3), signed in only; absent on older servers. */
  themes?: { version: number }
  /** What a click on a task does for accounts that have not chosen (click-default D2), signed in only; absent on older servers. */
  rowClick?: { default: string }
  /** This session's wipe key (revoked-device-wipe D3), signed-in browser sessions only. */
  wipeKey?: string
  /** This cookie's session was revoked: the proof made with its wipe key (revoked-device-wipe D3). */
  revoked?: { proof: string }
  /** Outgoing email (OpenSpec `outgoing-email`): email actions are shown only when enabled; absent on older servers. */
  outgoingEmail?: { enabled: boolean }
  /** A tenant of a hosted service (OpenSpec `multi-tenant-host`): the operator owns server settings; absent when self-hosted. */
  hosted?: boolean
}

/** Outgoing email settings (owner only); the password is never returned. */
export interface SmtpSettings {
  configured: boolean
  host: string
  port: number
  security: SmtpSecurity
  username: string
  passwordSet: boolean
  from: string
  /** host, port, security, username, password, from → "env" (locked) or "settings". */
  managedBy: Record<string, 'env' | 'settings'>
  lastTest: { at: number; outcome: 'sent' | 'failed'; stage?: SmtpStage; reply?: string } | null
}

export type SmtpSecurity = 'tls' | 'starttls' | 'none' | ''
export type SmtpStage = 'connect' | 'tls' | 'auth' | 'send'

/** A change to the outgoing email settings: omitted fields are kept, `password: ''` removes it. */
export interface SmtpSettingsInput {
  host?: string
  port?: number
  security?: SmtpSecurity
  username?: string
  password?: string
  from?: string
}

export type SmtpTestResult = { outcome: 'sent'; to: string } | { outcome: 'failed'; to: string; stage: SmtpStage; reply: string }

/** A pending sign-up waiting for its emailed confirmation. */
export interface PendingSignup {
  email: string
  expiresAt: number
}

/**
 * A demo instance (OpenSpec `demo-sandboxes`): a short-lived, single-use token
 * that creates a private sandbox, the sandbox lifetimes in hours and the next
 * nightly reset (Unix ms). No credentials.
 */
export interface DemoInfo {
  token: string
  sandboxHours: { idle: number; max: number }
  resetsAt: number
}

/** The server's attachment limits and this account's usage, from `/me` (OpenSpec attachments D5). */
export interface AttachmentLimits {
  enabled: boolean
  max_file_bytes: number
  /** 0 = no total. */
  quota_bytes: number
  used_bytes: number
}

/** One end of a subscribed calendar event, shaped like a task's due (no `tz`: floating). */
export interface CalendarWhen {
  date: string
  time?: string
  tz?: string
}

/** An occurrence from a subscribed calendar (OpenSpec calendar-feeds): server data, cached, never an op. */
export interface CalendarEvent {
  id: string
  subscriptionId: string
  uid: string
  summary: string
  location: string
  start: CalendarWhen
  end: CalendarWhen
  allDay: boolean
  free: boolean
  /** Names the event to a task that follows it; stays the same when the event moves (event-linked-tasks D1). Absent from older servers. */
  link?: string
  /** The version to send with a change: events of connected calendars only (calendar-event-edits). */
  rev?: string
  /** Whether OpenTodo may change or delete the event, and why not; absent for subscribed calendars. */
  access?: CalendarEventAccess
  /** Who is in it, for the person whose calendar it is while People is on (people-in-meetings D2). */
  guests?: { name: string; email: string }[]
  /** An assistant's change the user can still undo. */
  changedBy?: { kind: 'assistant'; name: string }
}

/** What OpenTodo may do with an event of a connected calendar (calendar-event-edits D3). */
export interface CalendarEventAccess {
  update: boolean
  delete: boolean
  reason?: 'edits_off' | 'calendar_read_only' | 'recurring' | 'has_guests' | 'not_organizer' | 'no_etag' | 'refresh_pending'
}

/** A calendar's capabilities (calendar-event-edits D3). */
export interface CalendarCaps {
  create: boolean
  update: boolean
  delete: boolean
}

/** A change of an event: a new title, or a start and end together. */
export interface CalendarEventPatch {
  summary?: string
  start?: CalendarWhen
  end?: CalendarWhen
  allDay?: boolean
}

/**
 * One queued edit of an event of a connected calendar (calendar-event-edits D6): one row per
 * event, device-local, never an op. `base` is the event before the first queued edit.
 */
export interface EventCommand {
  /** `${connectionId}:${eventId}` */
  key: string
  connectionId: string
  eventId: string
  rev: string
  base: CalendarEvent
  patch: CalendarEventPatch | { delete: true }
  /** An edit made while this one is in flight, sent after it against the new id. */
  next?: CalendarEventPatch
  /** A delete waits 8 s so Undo can cancel it. */
  notBefore: number
  sending?: boolean
  /** When `sending` was set: a claim older than a few minutes (a closed tab, a crash) is taken again. */
  sentAt?: number
  /** Failed while online (5xx, 429, calendar unreachable, no answer): shown with Retry and Discard, never retried alone. */
  failed?: string
}

/** A subscribed calendar and its status. */
export interface CalendarSubscription {
  id: string
  url?: string
  name: string
  color: string
  enabled: boolean
  lastSuccessAt: number | null
  lastError?: string
  stoppedReason?: string
  warnings?: string[]
  eventCount?: number
  /** A calendar of a calendar sync connection (calendar-two-way), not one of the user's subscriptions. */
  managed?: boolean
  /** The workspace it is shared with (workspace-calendars); null or absent: nobody. */
  workspaceId?: string | null
  /** False for a calendar someone else shares: no address, and read-only. Absent from an older server: yours. */
  mine?: boolean
  connectionId?: string
  calendarUrl?: string
  caps?: CalendarCaps
  editEvents?: boolean
  /** Its connection needs attention (calsync-health-in-views): absent while it syncs. */
  syncState?: 'failed' | 'reconnect' | 'stopped'
  connectionName?: string
  /** The connection's last successful sync (Unix ms). */
  syncedAt?: number | null
}

/** One calendar of a calendar sync account, as discovery found it. */
export interface SyncCalendar {
  url: string
  name: string
  color: string
  time_zone?: string
  read_only: boolean
  caps?: CalendarCaps
}

/** What one calendar sync cycle did. */
export interface CalendarSyncRun {
  moved: number
  renamed: number
  unscheduled: number
  written: number
  removed: number
  conflicts: number
  refused: number
  partial: boolean
}

/** A calendar sync connection (calendar-two-way) as the server reports it: never the password or token. */
export interface CalendarConnection {
  id: string
  provider: 'caldav' | 'google' | 'microsoft'
  name: string
  server_url: string
  username: string
  calendars: SyncCalendar[]
  target: string
  read: string[]
  include_date_only: boolean
  /** The part of the account written to the calendar (sync-scope); absent from older servers: all. */
  scope?: SyncScope
  /** Projects matched to calendars of the connection (calsync-project-calendars); empty or absent: one calendar. */
  project_calendars?: Record<string, string>
  /** Colours the person chose, by calendar URL (GitHub issue #2180). */
  calendar_colors?: Record<string, string>
  enabled: boolean
  state: 'off' | 'choose_calendar' | 'pending' | 'ok' | 'failed' | 'reconnect' | 'stopped'
  next_sync_at: number
  last_sync_at: number | null
  last_success_at: number | null
  last_error: string
  last_error_at: number | null
  stopped_reason: string
  last_run: CalendarSyncRun | null
  password_set: boolean
  event_count: number
  created_at: number
  updated_at: number
  /** "Edit events in OpenTodo" and "Let assistants edit events"; absent from older servers: off. */
  edit_events?: boolean
  assistant_edits?: boolean
  /** "Write tasks into: None": only shows calendars, never writes to the account (calsync-read-only); absent from older servers: false. */
  read_only?: boolean
}

/** The owner's Google client for calendar sync; never the secret. */
export interface GoogleClientSetting {
  client_id: string
  secret_set: boolean
  from_env: boolean
  redirect_uri: string
}

/** The owner's Microsoft app registration for calendar sync (outlook-calendar-sync D2). */
export interface MicrosoftClientSetting {
  client_id: string
  /** common, organizations, consumers, a tenant id or a domain. */
  tenant: string
  secret_set: boolean
  from_env: boolean
  redirect_uri: string
  /** When Microsoft last refused the secret (Unix ms), null otherwise. */
  refused_at: number | null
}

/** The body of changing a calendar connection. */
export interface CalendarConnectionPatch {
  name?: string
  target?: string
  read?: string[]
  include_date_only?: boolean
  enabled?: boolean
  password?: string
  scope?: SyncScope
  /** Replaces the project-to-calendar matches; {} is one calendar again. */
  project_calendars?: Record<string, string>
  /** Sets calendars' colours by URL, "#rrggbb" or "" for the provider's again (GitHub issue #2180). */
  calendar_colors?: Record<string, string>
  /** "Edit events in OpenTodo" and "Let assistants edit events" (calendar-event-edits D12). */
  edit_events?: boolean
  assistant_edits?: boolean
  /** true writes tasks into no calendar; a target ends it (calsync-read-only). */
  read_only?: boolean
}

/**
 * The part of an account a calendar sync connection or a CalDAV app password
 * covers (OpenSpec change sync-scope): everything, only the chosen places, or
 * everything except them. `workspaces` covers a workspace's projects and its
 * Inbox, `projects` a project and its sub-projects, `inboxes` the tasks
 * without a project of a workspace (by workspace id).
 */
export interface SyncScope {
  mode: 'all' | 'only' | 'except'
  workspaces: string[]
  projects: string[]
  inboxes: string[]
}

/** The filter of an issue connection (OpenSpec issue-connections "Filter"). */
export interface IssueFilter {
  /** `all`: every issue of the listed repositories, whoever it is assigned to (GitHub, GitLab, Gitea; #3613). */
  scope: 'assigned' | 'repositories' | 'all'
  repositories: string[]
  labels: string[]
}

/** The counts of one issue poll. */
export interface IssueRun {
  created: number
  completed: number
  reopened: number
  renamed: number
  unlinked: number
  partial: boolean
}

/** The issue trackers a connection can read (issue-providers). */
export type IssueProvider = 'github' | 'gitlab' | 'gitea' | 'jira' | 'linear' | 'trello' | 'redmine' | 'openproject' | 'deck' | 'azure' | 'clickup'

/** One issue connection as the server reports it: never the token, only token_set. */
export interface IssueConnection {
  id: string
  provider: IssueProvider
  host: string
  name: string
  project_id: string | null
  filter: IssueFilter
  map_labels: boolean
  enabled: boolean
  interval_minutes: number
  state: 'off' | 'pending' | 'ok' | 'failed' | 'stopped'
  next_poll_at: number
  last_poll_at: number | null
  last_success_at: number | null
  last_error: string
  last_error_at: number | null
  stopped_reason: string
  account_login: string
  can_read_issues: boolean | null
  last_run: IssueRun | null
  task_count: number
  token_set: boolean
  created_at: number
  updated_at: number
}

/** The body of creating or changing an issue connection; `token` only when typed. */
export interface IssueConnectionInput {
  provider?: IssueProvider
  host?: string
  token?: string
  name?: string
  project_id?: string | null
  filter?: IssueFilter
  map_labels?: boolean
  interval_minutes?: number
  enabled?: boolean
}

/** The answer of a hand-triggered sync or token check. */
export interface IssueActionResult {
  ok: boolean
  reason?: string
  run?: IssueRun
  login?: string
  can_read_issues?: boolean
  connection?: IssueConnection
}

/** The user's task feed URL, without the secret. */
/** A routine's address (routine-webhook-trigger): never its secret. */
export interface RoutineHook {
  created_at: number
  last_used_at: number | null
}

export interface CalendarFeed {
  createdAt: number
  lastUsedAt: number | null
  /** False keeps habits out of the feed (feed-without-habits); absent from an older server means true. */
  includeHabits?: boolean
}

/** The owner's attachment settings (Settings → People → Attachments). */
/** One notes compaction run, or a complete pass (GET /api/v1/settings/storage, op-log-compaction). */
export interface CompactionReport {
  at: number
  ops_removed: number
  value_bytes_removed: number
  file_bytes_reclaimed: number
  more: boolean
  converted: boolean
}

/** The owner's view of the database file (op-log-compaction D7). */
export interface StorageStatus {
  database_bytes: number
  /** Free pages inside the file. */
  free_bytes: number
  wal_bytes: number
  last_compaction: CompactionReport | null
  conversion: 'pending' | 'waiting_for_quiet' | 'no_space' | 'done'
  /** The free disk space the one-time conversion needs (no_space). */
  conversion_needed_bytes?: number
}

export interface AttachmentSettings {
  enabled: boolean
  max_file_mb: number
  /** 0 = no total. */
  quota_mb: number
}

/** The profile's view of end-to-end encryption (OpenSpec `e2ee`). */
export interface EncryptionStatus {
  enabled: boolean
  keyVersion: number
}

/**
 * Local-only encryption bookkeeping on a synced row (OpenSpec `e2ee`); never
 * sent. `wire[field]` is the form the server holds for the field's current
 * value as far as this device knows: 'p' plaintext, 'c' ciphertext, 'x'
 * ciphertext this device cannot decrypt (the envelope is kept in `raw[field]`
 * and the field shows a placeholder).
 */
export interface RowEncryption {
  wire?: Record<string, 'p' | 'c' | 'x'>
  raw?: Record<string, string>
  /** Fields whose current value the server holds as a v2 envelope (e2ee-rollback D4); local only. */
  v2?: Record<string, true>
}

/** Whether a provider is configured, as the sign-in screen needs it. */
export interface OidcStatus {
  enabled: boolean
  displayName: string
  /** Members must use the provider; the owner keeps local sign-in (`?owner=1`). */
  ssoOnly: boolean
}

/** Owner view of the provider configuration. The secret is never returned, only masked. */
export interface OidcSettings {
  enabled: boolean
  issuer: string
  clientId: string
  /** `••••` plus the last four characters, or empty when unset. */
  clientSecret: string
  clientSecretSet: boolean
  displayName: string
  scopes: string
  allowProvision: boolean
  ssoOnly: boolean
  providerLogout: boolean
  /** The provider's `picture` claim becomes the profile picture at sign-in (oidc-profile-pictures); absent on older servers. */
  syncPictures?: boolean
  /** A token without an email_verified claim may create a new account, never link one (sso-missing-email-verified); absent on older servers. */
  trustMissingEmailVerified?: boolean
  /** Paste this into the provider's client configuration. */
  redirectUri: string
  /** False when the redirect URI was derived from the request (set OPENTODO_BASE_URL). */
  baseUrlConfigured: boolean
  /** Field name to "env" (locked by an OPENTODO_OIDC_* variable) or "settings". */
  managedBy: Record<string, 'env' | 'settings'>
}

/** A settings change; omitted fields are kept. `clientSecret: ''` removes the secret. */
export type OidcSettingsInput = Partial<Pick<OidcSettings,
  'issuer' | 'clientId' | 'clientSecret' | 'displayName' | 'scopes' | 'allowProvision' | 'ssoOnly' | 'providerLogout' | 'syncPictures' | 'trustMissingEmailVerified'>>

/** Result of POST /api/v1/settings/oidc/test. */
export interface OidcTestResult {
  ok: boolean
  issuer: string
  authorizationHost: string
  tokenHost: string
  endSessionSupported: boolean
}

/** A provider identity linked to the account. Server account data, never synced. */
export interface LinkedIdentity {
  id: string
  issuer: string
  email: string
  createdAt: number
  lastLoginAt: number | null
}

/** Owner policy for the second factor (OpenSpec `mfa-totp`). */
export type MfaPolicy = 'none' | 'owner' | 'all'

/**
 * A server configuration problem the server started despite (OpenSpec
 * `trusted-proxies-lenient`), such as an invalid OPENTODO_TRUSTED_PROXIES entry.
 * Only the owner's session receives these, in /api/v1/me `config_warnings`.
 */
export interface ConfigWarning {
  /** The environment variable, e.g. OPENTODO_TRUSTED_PROXIES. */
  variable: string
  /** What was ignored, what is accepted and how to fix it. */
  message: string
  /** The ignored values, when the warning is about specific entries. */
  ignored?: string[]
}

/** Second-factor state as reported by /me, /mfa and auth/status. Server account data, never synced. */
export interface MfaStatus {
  enrolled: boolean
  recoveryCodesRemaining: number
  policy: MfaPolicy
  /** The owner's policy covers this account. */
  required: boolean
  /** The session may only enrol until a second factor is confirmed. */
  restricted: boolean
}

/** A browser remembered for 30 days after the second step. */
export interface TrustedDevice {
  id: string
  userAgent: string
  createdAt: number
  expiresAt: number
  lastUsedAt: number | null
}

/** Answer of the password (or passkey) step: a session, or a second-step challenge. */
export type LoginResult = { user: User; mfaRequired?: undefined } | { mfaRequired: true; challenge: string; expiresAt: number; user?: undefined }

/** A registered passkey as listed by GET /api/v1/passkeys. Server-only account data, never synced. */
export interface Passkey {
  id: string
  name: string
  createdAt: number
  lastUsedAt: number | null
  suspiciousAt: number | null
  backedUp: boolean
}

export type InvitationStatus = 'pending' | 'accepted' | 'expired' | 'revoked'

/** Owner's view of an invitation (server-side account data, never synced). Never carries the secret. */
export interface Invitation {
  id: string
  status: InvitationStatus
  email: string | null
  role: 'member'
  createdBy: string
  createdByName: string
  createdAt: number
  expiresAt: number
  acceptedAt: number | null
  acceptedBy: { id: string; email: string; name: string } | null
  revokedAt: number | null
}

/** What an anonymous invitee may learn about an invitation before accepting. */
export interface InvitationPreview {
  inviterName: string
  email: string | null
  expiresAt: number
}

/** A pending project invite link as the project's owner and admins see it (OpenSpec `project-invite-links`). Never carries the secret. */
export interface ProjectInvite {
  id: string
  projectId: string
  role: Exclude<ProjectRole, 'owner'>
  email: string | null
  createdBy: string
  createdByName: string
  createdAt: number
  expiresAt: number
}

/** What anyone holding a project invite link may learn before joining. */
export interface ProjectInvitePreview extends InvitationPreview {
  projectName: string
  role: Exclude<ProjectRole, 'owner'>
  /** Whether the link may create a new account (server owner/admin link, open sign-up, or the owner switch). */
  canCreateAccount: boolean
  /** Present when the request carried a session: whether that account is on the project already. */
  alreadyMember?: boolean
}

/** Events an outbound webhook can subscribe to (OpenSpec `webhooks`). */
export type WebhookEvent =
  | 'task.created' | 'task.updated' | 'task.completed' | 'task.reopened' | 'task.deleted'
  | 'comment.created' | 'comment.updated' | 'comment.deleted'
  | 'note.created' | 'note.updated' | 'note.deleted'
  | 'project.created' | 'project.updated' | 'project.archived' | 'project.deleted'
  | 'import.completed' | 'import.undone' | 'rule.fired'

/** A user's webhook (server-side configuration, never synced). `secret` is present only in the create response. */
export interface Webhook {
  id: string
  url: string
  events: WebhookEvent[]
  projectId: string | null
  enabled: boolean
  disabledReason: string | null
  consecutiveFailures: number
  createdAt: number
  updatedAt: number
  secret?: string
}

export type WebhookDeliveryStatus = 'pending' | 'retry' | 'delivered' | 'failed'

/** One entry of a webhook's delivery log. */
/** The CalDAV endpoint's state (OpenSpec `caldav`); only the owner may change `enabled`. */
/**
 * The weekly email digest (OpenSpec `stats-and-review`, design D5): server data,
 * never synced. `weekday` 0 = Sunday; `nextSendAt` is Unix ms or null.
 */
export interface EmailDigest {
  /** False without outgoing email (also on a demo). */
  available: boolean
  /** The account uses end-to-end encryption: the digest would contain task titles. */
  encryption: boolean
  enabled: boolean
  weekday: number
  hour: number
  timeZone: string
  language: string
  nextSendAt: number | null
  /** sent, skipped, encrypted_account, rate_limited or a failed stage (connect, tls, auth, send). */
  lastOutcome?: string
  /** The local date (YYYY-MM-DD) the last digest was sent or given up for. */
  lastSentFor?: string
  lastAttemptAt: number | null
}

export type EmailDigestInput = Partial<Pick<EmailDigest, 'enabled' | 'weekday' | 'hour' | 'timeZone' | 'language'>>

/** Settings → Email to task (OpenSpec `email-to-task`): the account's secret inbox address. */
export interface EmailInbox {
  /** False when the operator has not configured OPENTODO_EMAIL_*; then address is null. */
  enabledByOperator: boolean
  address: string | null
  enabled: boolean
  /** Sender addresses allowed to create tasks; empty means anyone who knows the address. */
  allowlist: string[]
  /** Most tasks created from email per rolling hour. */
  hourlyLimit: number
}

export interface CaldavSetting {
  enabled: boolean
  /** The signed-in account encrypts its content (OpenSpec `e2ee`): CalDAV refuses it. */
  encryption?: boolean
  /** The address calendar apps are configured with (…/dav/). */
  url: string
  /** False when the address is plain http: app passwords would travel unencrypted. */
  secure: boolean
}

/** A CalDAV-only credential (never the secret, which is shown once on creation). */
export interface AppPassword {
  id: string
  name: string
  createdAt: number
  lastUsedAt: number | null
  revokedAt: number | null
  /** Absent from servers before sync-scope: the whole account. */
  scope?: SyncScope
  /** Shows the calendars as events instead of to-dos (caldav-events); absent means to-dos. */
  events?: boolean
  /** Reaches the user's people as an address book, and no calendar (people-on-phone). */
  contacts?: boolean
}

export interface WebhookDelivery {
  id: string
  webhookId: string
  event: WebhookEvent | 'ping'
  status: WebhookDeliveryStatus
  attempts: number
  nextAttemptAt: number | null
  statusCode: number | null
  error: string | null
  responseExcerpt: string | null
  durationMs: number | null
  createdAt: number
  deliveredAt: number | null
}

export interface WebhookInput {
  url?: string
  events?: WebhookEvent[]
  projectId?: string | null
  enabled?: boolean
}

/** 'reseeding': the server was restored from a backup and this device is re-sending its local state. */
// 'limited': a demo sandbox used up its write budget (429 demo_limit), or a hosted
// server refused changes for one of its limits (multi-tenant-host); they are kept.
export type SyncState = 'idle' | 'syncing' | 'reseeding' | 'offline' | 'error' | 'unauthenticated' | 'restricted' | 'locked' | 'limited'

// ---- backups (owner-only server settings; never synced) ----

export type BackupDestination = 'local' | 's3' | 'webdav'
export type BackupFrequency = 'off' | 'hourly' | 'daily' | 'weekly'

export interface BackupSettings {
  destination: BackupDestination
  local: { dir: string }
  s3: { endpoint: string; region: string; bucket: string; prefix: string; accessKey: string; pathStyle: boolean }
  webdav: { url: string; username: string; allowHttp: boolean }
  schedule: { frequency: BackupFrequency; time: string; weekday: number }
  /** keepHourly/keepDaily/keepWeekly: also keep the newest archive of each of the last N hours, days or ISO weeks; 0 = off. */
  retention: { keepLast: number; maxAgeDays: number; keepHourly: number; keepDaily: number; keepWeekly: number }
  compress: boolean
  scheduleSince?: number
}

/** Which secrets the server holds. Values are never sent to the client. */
export interface BackupSecretFlags {
  hasS3SecretKey: boolean
  hasWebdavPassword: boolean
  hasPassphrase: boolean
}

/** Secret changes: absent keeps, '' clears, a value replaces. */
export interface BackupSecretUpdate {
  s3SecretKey?: string
  webdavPassword?: string
  passphrase?: string
}

export interface BackupRun {
  id: string
  kind: 'manual' | 'scheduled'
  startedAt: number
  finishedAt: number | null
  status: 'running' | 'succeeded' | 'failed'
  bytes: number
  destination: string
  archiveName: string
  error: string
  durationMs: number | null
}

export interface BackupStatus {
  enabled: boolean
  destination: BackupDestination
  schedule: BackupSettings['schedule']
  encrypted: boolean
  running: BackupRun | null
  nextRunAt: number | null
  lastRun: BackupRun | null
  history: BackupRun[]
}
// ---- web restore (backup-restore-web; owner only, never synced) ----

export interface RestoreArchive {
  name: string
  size: number
  createdAt: number
  encrypted: boolean
}

export interface BackupManifest {
  appVersion: string
  schemaVersion: number
  createdAt: string
  encrypted: boolean
}

export interface RestoreCounts {
  accounts: number
  projects: number
  tasks: number
  ops: number
}

export type RestoreSourceKind = 'archive' | 'upload' | 'safety-copy'

/** A prepared (verified) or uploaded archive. */
export interface StagedRestore {
  id: string
  source: RestoreSourceKind
  archive: string
  size: number
  encrypted: boolean
  manifest?: BackupManifest
  counts?: RestoreCounts
  verified: boolean
  createdAt: number
  expiresAt: number
}

export interface LastRestore {
  source: RestoreSourceKind
  archive: string
  actorId: string
  requestedAt: number
  finishedAt: number
  ok: boolean
  error?: string
  safetyCopy?: string
}

export interface SafetyCopy {
  name: string
  size: number
  createdAt: number
}

export interface RestoreState {
  staged: StagedRestore | null
  last: LastRestore | null
  safetyCopies: SafetyCopy[]
  undoAvailable: boolean
  /** -1 when the server cannot tell. */
  freeBytes: number
  uploadLimit: number
}

export type RestoreSource = { archive: string } | { upload: string } | { safetyCopy: string }

/** Event names of the server audit log (closed catalogue, see docs/api.md#audit-log). */
export const AUDIT_EVENT_NAMES = [
  'login.succeeded', 'login.failed', 'logout',
  'mfa.enrolled', 'mfa.disabled', 'mfa.reset', 'mfa.challenge_failed',
  'passkey.registered', 'passkey.deleted',
  'token.created', 'token.revoked', 'app_password.created', 'app_password.revoked',
  'calendar_feed.created', 'calendar_feed.rotated', 'calendar_feed.revoked',
  'routine_hook.created', 'routine_hook.rotated', 'routine_hook.removed',
  'email_inbox.created', 'email_inbox.rotated', 'email_inbox.updated',
  'issue_connection.created', 'issue_connection.updated', 'issue_connection.deleted',
  'agent_connection.created', 'agent_connection.updated', 'agent_connection.deleted', 'agent_delegation.closed',
  'notification_channel.created', 'notification_channel.updated', 'notification_channel.deleted',
  'invitation.created', 'invitation.accepted', 'invitation.revoked',
  'project_invite.created', 'project_invite.revoked', 'project_invite.accepted',
  'public_link.created', 'public_link.revoked',
  'role.changed', 'settings.changed',
  'identity.linked', 'identity.unlinked',
  'export.requested', 'audit.exported',
  'backup.created', 'backup.restored', 'backup.restore_requested', 'backup.restore_failed', 'backup.safety_copy_deleted',
  'user.deactivated', 'user.reactivated', 'user.deleted',
  'password.reset_issued', 'password.reset_completed', 'password.changed',
  'sessions.revoked',
  'owner.transferred',
  'agent.write',
  'email.sent',
  'email.failed',
  'relay.enabled',
  'relay.disabled',
  'account.name_changed',
  'account.email_change_requested',
  'account.email_changed',
  'account.avatar_changed',
  'workspace.created', 'workspace.renamed', 'workspace.features_changed', 'workspace.deleted', 'workspace.transferred',
  'workspace.member_added', 'workspace.member_role_changed', 'workspace.member_removed',
  'workspace.group_created', 'workspace.group_deleted', 'workspace.group_member_added', 'workspace.group_member_removed',
  'project.member_added', 'project.grant_added', 'project.grant_changed', 'project.grant_removed',
  'workspace_invite.created', 'workspace_invite.accepted', 'workspace_invite.revoked',
  'member_invitation.created', 'member_invitation.accepted', 'member_invitation.declined', 'member_invitation.cancelled',
  'agent.created', 'agent.renamed', 'agent.disabled', 'agent.reactivated', 'agent.deleted',
  'agent.workspace_access', 'agent.left_out',
  'calendar_connection.created', 'calendar_connection.updated', 'calendar_connection.deleted', 'calendar_event.changed', 'contacts.read',
  'project.agent_access',
  'task_page.published', 'task_page.revoked',
  'form_link.created', 'form_link.revoked',
  'mcp_oauth.client_created', 'mcp_oauth.client_deleted', 'mcp_oauth.granted', 'mcp_oauth.revoked', 'mcp_oauth.refresh_reused', 'mcp_oauth.disconnected',
] as const
export type AuditEventName = (typeof AUDIT_EVENT_NAMES)[number]

/** One server audit event. Server-side only: fetched live, never stored in IndexedDB. */
export interface AuditEvent {
  id: number
  ts: number
  name: AuditEventName
  outcome: 'success' | 'failure'
  actorId: string | null
  actorEmail: string | null
  targetId: string | null
  targetEmail: string | null
  ip: string | null
  userAgent: string
  details: Record<string, string>
}

/** Filters of GET /api/v1/audit and /api/v1/audit/export. Times are Unix ms. */
export interface AuditFilters {
  name?: AuditEventName
  actor?: string
  target?: string
  outcome?: 'success' | 'failure'
  from?: number
  to?: number
}

export interface AuditSettings {
  retentionDays: number
  logIp: boolean
}

// ---- Import (server-side jobs, never synced; see docs/import.md) ----

export type ImportFormat =
  | 'opentodo' | 'things-db' | 'json-items' | 'json-lists' | 'json-generic'
  | 'todoist-csv' | 'todoist-backup' | 'ticktick-csv' | 'ticktick-habits' | 'loop-habits' | 'linear-csv' | 'csv'
  | 'google-tasks-json' | 'trello-json' | 'asana-csv' | 'microsoft-todo-json' | 'apple-reminders-json' | 'anydo-json'
  | 'notion-csv'
  | 'omnifocus-csv' | 'omnifocus-backup'
  | 'super-productivity-json'
  | 'tududi-db'
  | 'vikunja-export'
  | 'ics'
  | 'markdown-notes' | 'enex'
export const IMPORT_FORMATS: readonly ImportFormat[] = [
  'opentodo', 'todoist-backup', 'todoist-csv', 'things-db', 'ticktick-csv', 'ticktick-habits', 'loop-habits', 'linear-csv',
  'google-tasks-json', 'trello-json', 'asana-csv', 'microsoft-todo-json', 'apple-reminders-json', 'anydo-json',
  'vikunja-export',
  'tududi-db',
  'super-productivity-json',
  'omnifocus-backup',
  'omnifocus-csv',
  'notion-csv',
  'ics',
  'markdown-notes', 'enex',
  'json-items', 'json-lists', 'json-generic', 'csv',
]

export interface ImportOptions {
  format?: ImportFormat
  /** Project id for rows without a project; omitted = Inbox. */
  targetProject?: string
  /** IANA time zone used to turn zoned date-times into floating ones. */
  timeZone?: string
  /** `section` (default) creates sections in the task's project; `label` turns them into labels. */
  sections?: 'section' | 'label' | 'ignore'
  duplicates?: 'skip' | 'import'
  errors?: 'skip_rows' | 'abort'
  existing?: 'skip' | 'overwrite'
  /** Workspace id that receives what the import creates (import-workspace); omitted = default, or an own export's own mapping. */
  workspace?: string
  /**
   * A Notion export's column per role (migration-everywhere D3): a column name,
   * or null for "not imported"; a role left out keeps the preview's guess.
   */
  columns?: Partial<Record<NotionRole, string | null>>
  /**
   * 'device': the file comes without its content, which this device writes
   * itself once the job is done (encrypted-reimport D2). Omitted: the server imports it.
   */
  content?: 'device'
  /** A random id the device sends with such an import and finds its job by (encrypted-reimport D5). */
  clientToken?: string
}

/** One entity an import job wrote (GET /api/v1/import/jobs/{id}/items). */
export interface ImportItem {
  sourceId: string
  entity: Entity
  entityId: string
  action: 'created' | 'updated'
}

/** The roles a Notion database's columns can take, in the order the preview shows them. */
export const NOTION_ROLES = ['status', 'due', 'labels', 'priority', 'project', 'notes'] as const
export type NotionRole = typeof NOTION_ROLES[number]

export interface ImportTotals {
  rows: number
  create: number
  update: number
  skip: number
  error: number
  possibleDuplicates: number
  warnings: number
  newProjects: number
  newLabels: number
  /** Created sections, recurring tasks and live reminders (import-completeness); absent on older jobs. */
  newSections?: number
  recurring?: number
  reminders?: number
  /** Tasks with a deadline (deadlines); absent on older jobs. */
  deadlines?: number
  /** Created time entries (time-tracking); absent on older jobs. */
  timeEntries?: number
  /** Created custom field definitions (more-importers); absent on older jobs. */
  fields?: number
  /** Created live comments (import-own-comments); absent on older jobs. */
  comments?: number
  /** Created notes (an own export, notes-import); absent on older jobs. */
  notes?: number
  entities: number
  written: number
  ops: number
}

export type ImportOutcome = 'create' | 'update' | 'skip' | 'error'

export interface ImportRow {
  row?: number
  /** Archive entry the row came from (ZIP uploads such as a Todoist backup). */
  file?: string
  sourceId?: string
  kind: 'project' | 'task' | 'label' | 'section' | 'reminder' | 'view'
  title: string
  project?: string
  outcome: ImportOutcome
  reason?: string
  warnings?: string[]
}

export interface ImportPreview {
  format: ImportFormat
  version?: number
  /** CSV columns used and ignored; for a Notion export also the column of each role and every column it can use. */
  columns?: { recognised: string[]; ignored: string[]; roles?: Partial<Record<NotionRole, string | null>>; available?: string[] }
  /** The format the file looks like when another one was chosen (migration-everywhere). */
  detected?: ImportFormat
  options: ImportOptions
  totals: ImportTotals
  rows: ImportRow[]
  truncated: boolean
  /** File-level remarks, e.g. records that are not imported (absent on older servers). */
  notes?: string[]
  /** Set when the file is a template (project-templates D7). */
  template?: { day?: string }
}

export type ImportStatus = 'running' | 'done' | 'failed' | 'undone'

export interface ImportJob {
  id: string
  format: ImportFormat
  status: ImportStatus
  options: ImportOptions
  totals: ImportTotals
  errors: { row?: number; sourceId?: string; reason: string }[]
  /** Projects this import creates that were boards in the source app (named-importers D8); only on the start response. */
  viewHints?: { projectId: string; view: 'board' }[]
  message?: string
  createdAt: number
  finishedAt: number | null
  undoneAt: number | null
}

// ---- project sharing (OpenSpec `project-sharing`) ----

/** A role on a shared project; an unshared project is implicitly the user's own ('owner'). */
export type ProjectRole = 'owner' | 'admin' | 'editor' | 'viewer'

export interface ProjectMember {
  userId: string
  name: string
  email: string
  role: ProjectRole
  /** Profile picture version, absent or 0 without one (settings-refresh D10). */
  avatarVersion?: number
  /** Present and equal to 'agent' for dedicated agent accounts (agent-accounts). */
  kind?: 'agent'
  /** The groups the role comes from (workspaces); empty or absent for a direct grant alone. */
  via?: { id: string; name?: string }[]
}

/** A human-owned, non-interactive agent account (OpenSpec change agent-accounts). */
export interface AgentAccount {
  id: string
  name: string
  kind: 'agent'
  ownerId: string
  createdAt: number
  disabledAt?: number
}

/** An agent account's access to all your projects of one workspace (agent-project-access). */
export interface AgentWorkspaceAccess {
  workspaceId: string
  allProjects: boolean
  leftOut: string[]
}

/** An agent account's A2A connection as the API shows it: whether a credential is set, never the credential. */
export interface A2AConnection {
  connected: boolean
  card_url?: string
  endpoint_url?: string
  enabled: boolean
  credential_set: boolean
  last_ok_at?: number
  last_error?: string
  open_delegations: number
}

/**
 * The caller's view of one shared project, sent in every sync response and cached
 * in the local `memberships` table so roles render the same offline. Authorization
 * data owned by the server, never written through ops.
 */
export interface Membership {
  projectId: string
  role: ProjectRole
  ownerId: string
  members: ProjectMember[]
  /** The project's group grants (workspaces); only in the member route's answer. */
  grants?: { groupId: string; name: string; role: ProjectRole }[]
  /** Open invitations (member-add-consent); only in the member route's answer, for owners and admins. */
  pending?: PendingMember[]
  /** What a change that included the sub-projects did (share-sub-projects); only in that change's answer. */
  subprojects?: SubprojectsResult
}

/** The sub-projects a sharing change reached and those it left, with why (share-sub-projects). */
export interface SubprojectsResult {
  changed: { projectId: string }[]
  skipped: { projectId: string; reason: 'forbidden' | 'already_member' | 'not_in_workspace' | 'project_id_conflict' | 'encrypted' | 'owner_must_transfer' }[]
}

/**
 * An open membership invitation as a project's or workspace's owner and admins
 * see it (OpenSpec change member-add-consent). It never says whether the address
 * has an account: an address without one is listed the same way.
 */
export interface PendingMember {
  id: string
  email: string
  role: ProjectRole | WorkspaceRole
  invitedBy: string
  createdAt: number
  expiresAt: number
}

/** One of the signed-in account's open invitations (GET /api/v1/me/member-invitations). */
export interface MemberInvitation {
  id: string
  kind: 'project' | 'workspace'
  targetId: string
  targetName: string
  role: ProjectRole | WorkspaceRole
  inviterId: string
  inviterName: string
  createdAt: number
  expiresAt: number
}

/** The answer of an add by email that became an invitation (202). */
export interface PendingAnswer {
  pending: true
}

// ---- workspaces (OpenSpec `workspaces`) ----

export type WorkspaceRole = 'owner' | 'admin' | 'member'

/**
 * One of the caller's workspaces as the sync response carries it (design D8),
 * cached in the local `workspaces` table. Server-side directory data, never ops.
 */
export interface Workspace {
  id: string
  name: string
  icon: string
  color: string
  /** The account's default workspace ("Personal" until renamed). */
  default: boolean
  role: WorkspaceRole
  ownerId: string
  /**
   * The features the owner and admins switched off, as `{id: false}`
   * (workspace-feature-switches D2); a missing key, or no map from an older
   * server, is on. Read with featureOn() in lib/features.ts.
   */
  features?: Record<string, boolean>
}

/** A member of a workspace, by name only (the directory is shown to every member). */
export interface WorkspaceMember {
  /** `${workspaceId}\u0000${userId}`: a plain string key. */
  id: string
  workspaceId: string
  userId: string
  name: string
  role: WorkspaceRole
}

/** A group of a workspace with its members' account ids. */
export interface WorkspaceGroup {
  id: string
  workspaceId: string
  name: string
  members: string[]
}

/** A workspace in the sync response, with its members and groups. */
export interface WorkspaceEntry extends Workspace {
  members: { userId: string; name: string; role: WorkspaceRole }[]
  groups: { id: string; name: string; members: string[] }[]
}

/** A pushed op the server refused (forbidden, scope_change or not_a_member); it was not stored. */
export interface Rejection {
  id: string
  reason: string
  /** The server's clock when it refused an op as stamped too far ahead (`clock_skew`, sync-convergence). */
  serverTime?: number
}

/** POST /api/v1/sync response. Every field after `serverTime` is optional (older servers). */
export interface SyncResponse {
  applied: number
  ops: Op[]
  cursor: number
  hasMore: boolean
  serverTime: number
  generation?: string
  rejected?: Rejection[]
  memberships?: Membership[]
  /** The caller's workspaces with members and groups (workspaces D8); absent from older servers. */
  workspaces?: WorkspaceEntry[]
  /** Entities purged on the server since the cursor (trash-and-history); delete them locally. */
  purged?: { entity: Entity; entityId: string }[]
  /** Days an item stays in the Trash before the server purges it; 0 = never (additive). */
  trashRetentionDays?: number
  /** A served page of a joined project's history; echoed as `backfillAck` once applied (sync-convergence). */
  backfillSeq?: number
}

/** One field write in a history change set (trash-and-history). */
export interface HistoryChange {
  opId: string
  field: string
  from: unknown
  to: unknown
  /** The write arrived after a newer one and never became the stored value. */
  lost?: boolean
}

/** Writes made at one timestamp by one device ("server" or "server:<boot id>" = REST API). */
export interface ChangeSet {
  ts: number
  device: string
  userId: string
  changes: HistoryChange[]
  /** Server-computed name of the writer, set for AI assistant writes (mcp-write-tools). */
  device_label?: string
}

export interface HistoryPage {
  entity: 'task' | 'project'
  id: string
  changeSets: ChangeSet[]
  more: boolean
  before?: number
}

export interface PurgeCounts {
  tasks: number
  projects: number
  reminders: number
  /** Sections of purged projects (board-view); absent from older servers. */
  sections?: number
  /** Comments of purged tasks (comments-and-activity; absent on older servers). */
  comments?: number
  /** Time entries of purged tasks (time-tracking; absent on older servers). */
  timeEntries?: number
}

/** Payload of a `mentioned` notification (comments-and-activity); names resolved by the server. */
export interface MentionedPayload {
  recipientId: string
  actorId: string
  actorName: string
  commentId: string
  taskId: string
  taskTitle: string
  projectId?: string
  projectName?: string
  excerpt: string
  at: number
  /** "note" for a mention in a task's notes (editor-everywhere D7); absent for a comment. */
  source?: 'note'
  /** The workspace group through which the recipient was mentioned (group-mentions D3); absent for a direct mention. */
  groupId?: string
  groupName?: string
}

/** Payload of an `assigned` notification (task-assignment); names resolved by the server. */
export interface AssignedPayload {
  assigneeId: string
  actorId: string
  actorName: string
  taskId: string
  taskTitle: string
  projectId?: string
  projectName?: string
  at: number
  /** The turn of a rotating recurring task passed to the recipient (chore-rotation D5). */
  turn?: boolean
}

/** Payload of an `unblocked` notification (task-dependencies): the assignee's task is ready to start. */
export interface UnblockedPayload {
  assigneeId: string
  actorId: string
  actorName: string
  taskId: string
  taskTitle: string
  projectId?: string
  projectName?: string
  blockerId: string
  blockerTitle: string
  at: number
}

/** Payload of a `member_invitation` notification (member-add-consent): someone asks to add the recipient. */
export interface MemberInvitationPayload {
  invitationId: string
  target: 'project' | 'workspace'
  targetId: string
  targetName?: string
  inviterId: string
  inviterName: string
  role: ProjectRole | WorkspaceRole
  at: number
  taskId?: undefined
  projectId?: undefined
  projectName?: undefined
  actorName?: undefined
}

/**
 * An in-app notification (GET /api/v1/notifications), cached in the local
 * `notifications` table so it shows offline. Server-side account data, not an op.
 * `readPending` marks a local "read" not yet confirmed by the server.
 */
/** A routine's Notify me step (OpenSpec change routines-engine): the routine, the run and the step's text. */
export interface RoutinePayload {
  ruleId: string
  ruleName: string
  runId: string
  stepId: string
  text: string
  taskId?: string
  at: number
  projectName?: undefined
  projectId?: undefined
  actorName?: undefined
}

/** A routine's failed run (routines-editor D11): one per routine and day, counting later failures. */
export interface RoutineAlertPayload {
  ruleId: string
  ruleName: string
  runId: string
  step: number
  stepKind?: string
  day: string
  count: number
  at: number
  taskId?: undefined
  projectName?: undefined
  projectId?: undefined
  actorName?: undefined
}

/** A shared project's routine paused because its run-as person no longer edits the project (routines-shared D9). */
export interface RoutinePausedSharedPayload {
  ruleId: string
  ruleName: string
  projectId: string
  projectName: string
  runAsName: string
  /** 'run_as_left', 'run_as_viewer' or a reason a newer server added. */
  reason: string
  at: number
  taskId?: undefined
  actorName?: undefined
}

/**
 * Someone else changed the tasks of a shared list the user follows (OpenSpec change
 * shared-list-alerts, D4): one entry per list while unread. Names newest first; the
 * task ids are distinct and `count` is their number (it stops at 50).
 */
export interface ListAlertPayload {
  projectId: string
  projectName: string
  actorIds: string[]
  actorNames: string[]
  taskIds: string[]
  count: number
  at: number
  taskId?: undefined
  actorName?: undefined
}

/** A habit partner's invitation, cheer or thank you (habit-partners); a sealed note's text never travels here. */
export interface HabitPartnerPayload {
  partnershipId: string
  actorId: string
  actorName: string
  habitId?: string
  habitTitle: string
  mode?: 'watch' | 'together'
  cheer?: 'cheer' | 'wave' | 'sealed'
  text?: string
  at: number
  taskId?: undefined
  projectId?: undefined
  projectName?: undefined
}

export interface AppNotification {
  id: string
  kind: string
  /** AssignedPayload for kind `assigned`, MentionedPayload for `mentioned`, UnblockedPayload for `unblocked`, PagePayload for `page_replied` and `page_completed`, MemberInvitationPayload for `member_invitation`, RoutinePayload for `routine`, HabitPartnerPayload for `habit_invitation`, `habit_cheer` and `habit_thanks`. */
  payload: AssignedPayload | MentionedPayload | UnblockedPayload | PagePayload | MemberInvitationPayload | RoutinePayload | RoutineAlertPayload | RoutinePausedSharedPayload | ListAlertPayload | HabitPartnerPayload
  createdAt: number
  readAt: number | null
  readPending?: boolean
}

/**
 * A guest's reply or completion on one of the user's task pages (OpenSpec task-pages D9).
 * For an encrypted task the title and the guest's name are absent: the device shows
 * the title from its own copy.
 */
export interface PagePayload {
  pageId: string
  taskId: string
  taskTitle?: string
  guestName?: string
  completed?: boolean
  encrypted?: boolean
  at: number
  projectId?: undefined
  projectName?: undefined
  actorName?: undefined
}

/** A public link as its managers see it (OpenSpec `public-links`); never the secret. */
export interface PublicLink {
  id: string
  projectId: string
  rights: 'view' | 'tick'
  name: string | null
  /** A list, or a board with a column per section (public-link-board); absent from older servers: list. */
  layout?: 'list' | 'board'
  createdBy: string
  createdByName?: string
  createdAt: number
  expiresAt: number | null
  lastUsedAt: number | null
}

/** What guests may do on a task page (OpenSpec `task-pages`): read, reply, or reply and tick. */
export type TaskPageRights = 'view' | 'reply' | 'tick'

/** A publish request; snapshot and wrappedKey only for a task with end-to-end encryption. */
export interface PublishTaskPageInput {
  rights: TaskPageRights
  label?: string
  expiresInDays?: number
  includeMap?: boolean
  snapshot?: string
  wrappedKey?: string
}

/** The answer to publishing: the link is returned once. */
export interface TaskPageCreated {
  id: string
  taskId: string
  rights: TaskPageRights
  label: string | null
  includeMap: boolean
  encrypted: boolean
  publishedAt: number
  expiresAt: number | null
  link: string
}

/** A task's active page as its publisher, owner and admins see it: never the secret or a key. */
export interface TaskPageStatus {
  id: string
  taskId: string
  rights: TaskPageRights
  label: string | null
  includeMap: boolean
  createdBy: string
  publishedAt: number
  expiresAt: number | null
  lastOpenedAt: number | null
  replies: number
  ticks: number
  encrypted: boolean
  snapshotAt: number | null
  pendingReplies: number
}

/** One of the user's own pages, with the wrapped share key of an encrypted one (task-pages D3). */
export interface OwnTaskPage extends Omit<TaskPageStatus, 'encrypted'> {
  encrypted: boolean
  snapshotVersion: number
  wrappedKey?: string
  /** A task or a note page (note-public-links D1); absent from older servers: task. */
  kind?: 'task' | 'note'
  /** The published note of a note page (its taskId is empty). */
  noteId?: string
}

/** The answer to publishing a note page (OpenSpec `note-public-links`): the link is returned once. */
export interface NotePageCreated {
  id: string
  noteId: string
  label: string | null
  encrypted: boolean
  publishedAt: number
  expiresAt: number | null
  link: string
}

/** A note's active page as its publisher, owner and admins see it: never the secret or a key. */
export interface NotePageStatus {
  id: string
  noteId: string
  label: string | null
  createdBy: string
  publishedAt: number
  expiresAt: number | null
  lastOpenedAt: number | null
  encrypted: boolean
  snapshotAt: number | null
  /** The page shows the note's open passage comments (note-pages-comments D1). */
  includeComments?: boolean
}

/** What a note page shows (live from the server, or decrypted from a snapshot). */
export interface NotePageContent {
  title: string
  /** The note's Markdown with links to notes, tasks and projects reduced to their text. */
  text: string
  /** When the text last changed (Unix ms). */
  changedAt: number
  links: { id: string; name: string; url: string }[]
  /** Files of a live page; `image` ones are shown in place, `audio` ones play in place (note-pages-media D1). */
  files: { id: string; name: string; size: number | null; image: boolean; audio?: boolean }[]
  /** An encrypted page: the note had images or files the page leaves out. */
  omitted?: boolean
  /**
   * Open passage threads, when the publisher chose to show them (note-pages-comments D1):
   * each thread's first comment carries its passage in `quote`, replies follow it.
   */
  comments?: { id: string; thread: string; quote?: string; name: string; body: string; createdAt: number }[]
}

/** A note page as the guest's browser receives it. */
export type NotePageResponse = { kind: 'note'; rights: 'view'; serverTime: number; label: string | null } & (
  | ({ mode: 'live' } & NotePageContent)
  | { mode: 'encrypted'; snapshot: string; snapshotAt: number | null }
)

/** What a task page shows (live from the server, or decrypted from a snapshot). */
export interface TaskPageContent {
  /** The published task's id: what "Mark as done" ticks. */
  id: string
  title: string
  description: string
  due: { date: string; time?: string } | null
  deadline: string | null
  completed_at: number | null
  subtasks: { id: string; title: string; completed_at: number | null; depth: number }[]
  links: { id: string; name: string; url: string }[]
  files: { id: string; name: string; size: number | null }[]
  location: TaskLocation | null
  comments: { id: string; name: string; guest: boolean; body: string; createdAt: number }[]
}

/** A task page as the guest's browser receives it. */
export type TaskPageResponse = { kind?: 'task'; rights: TaskPageRights; serverTime: number; label: string | null } & (
  | ({ mode: 'live' } & TaskPageContent)
  | { mode: 'encrypted'; snapshot: string; snapshotAt: number | null }
)

/** What a guest sees through a public link: the project's open tasks (and those completed in the last day). */
export interface PublicList {
  projectName: string
  projectColor: string
  rights: 'view' | 'tick'
  /** Absent from older servers: list (public-link-board). */
  layout?: 'list' | 'board'
  sections: { id: string; name: string; position: number }[]
  tasks: { id: string; title: string; due: Due | null; priority: Priority; section_id: string | null; parent_id: string | null; position: number; completed_at: number | null }[]
  serverTime: number
}

