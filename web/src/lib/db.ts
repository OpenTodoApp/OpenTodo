import Dexie, { type Table } from 'dexie'
import type { FocusState } from './focus/timer'
import { platform } from './platform'
import { forgetShellData } from './shell'
import { ENTITIES, type Attachment, type Clock, type Entity, type FieldDef, type CalendarEvent, type CalendarSubscription, type EventCommand, type ActivityEntry, type AppNotification, type Comment, type Label, type Membership, type Op, type Place, type Project, type Rule, type Frame, type CustomTheme, type MemoryItem, type Objective, type ProjectPrefs, type Reminder, type Review, type RowEncryption, type Note, type Section, type Slot, type Task, type TimeEntry, type HabitTally, type UserPrefs, type View, type Workspace, type WorkspaceGroup, type WorkspaceMember } from './types'
import { createStore } from './store'

export interface OutboxOp extends Op {
  /** Local insertion order; used to acknowledge sent ops. */
  local?: number
  /**
   * Written by an encrypted import's content phase (encrypted-reimport D4):
   * content that may only leave this device sealed. Local only, never sent.
   */
  seal?: true
}

/**
 * In-app assistant conversations (in-app-assistant D8): on this device only,
 * never synced, never in the outbox, exports or backups; cleared at sign-out.
 */
export interface AssistantThread {
  id: string
  title: string
  messages: AssistantMessage[]
  created_at: number
  updated_at: number
  provider: string
  usage: { input: number; output: number }
}

/** One message as shown: text, status lines and change-set summaries, never raw tool results. */
export interface AssistantMessage {
  role: 'user' | 'assistant'
  text: string
  /** Status lines shown while the answer was written ("Looking at Today…"). */
  status?: string[]
  /** "4 of 5 changes applied", "Proposal discarded", "Undone". */
  note?: string
  /** The answer ended with this stop reason (refusal and max_tokens are shown). */
  stop?: string
  error?: string
  /** input is fresh input; cached and cache_write the input read from and written to the provider's cache. */
  usage?: { input: number; output: number; cached?: number; cache_write?: number; month_total?: number; cap?: number; own_key?: boolean }
  /** The skill this question ran (assistant-skills), by name. */
  skill?: string
  /** Lines of pasted material sent with this question. */
  pastedLines?: number
  /** Photos sent with this question (voice-ramble D3): a count, never the images. */
  photos?: number
  /** Blocks the answer shows (assistant-generative-ui D3): where in the text, and the block's checked parameters. */
  blocks?: { at: number; block: AssistantBlock }[]
  /** The option chosen in this answer's choice block. */
  chosen?: string
  /** Next steps offered as buttons under the answer (assistant-followups): 1 to 3 short texts. */
  followups?: string[]
  /** What the answer's read tools returned (assistant-tool-sources): where in the text, and ids only. */
  sources?: { at: number; source: AssistantSource }[]
  at: number
}

/** What one read tool returned (assistant-tool-sources D1): the kind, at most 50 ids and their total, never content. */
export interface AssistantSource {
  of: 'tasks' | 'projects'
  ids: string[]
  total: number
}

/**
 * A block an answer shows (assistant-generative-ui D3): its kind and checked
 * parameters, never the content of what it names; the device renders that from its rows.
 */
export type AssistantBlock =
  | { kind: 'tasks'; ids: string[]; title?: string }
  | { kind: 'calendar'; date: string; span: 'day' | 'week' }
  | { kind: 'choice'; question: string; options: string[] }
  | { kind: 'map'; task_ids?: string[]; place_ids?: string[] }
  | { kind: 'note'; id: string }
  | { kind: 'project'; id: string }
  // The time blocks (assistant-time-blocks): days and a grouping, never the entries or tasks.
  | { kind: 'time'; from: string; to: string; group_by: 'project' | 'day' }
  | { kind: 'free_time'; date: string; span: 'day' | 'week'; min_minutes: number }
  | { kind: 'deadlines'; from: string; to: string }
  // The project view blocks (assistant-project-blocks): ids and days, rendered read-only from the rows.
  | { kind: 'board'; id: string; section_id?: string }
  | { kind: 'timeline'; id: string }
  | { kind: 'activity'; of: 'project' | 'task'; id: string }
  | { kind: 'stats'; from: string; to: string }
  | { kind: 'task'; id: string }
  | { kind: 'habit'; id: string }

/** The inverse of one applied change set (in-app-assistant D2): kept for the last 20. */
export interface AssistantUndo {
  id: string
  created_at: number
  /** How many changes were applied, for the summary. */
  count: number
  /** Field values to restore, per entity. */
  inverse: { entity: string; entityId: string; patch: Record<string, unknown>; created?: boolean; /** A default reminder the batch added (default-reminders): undone with it, not counted. */ followUp?: boolean;
    /** The clock each field held right before this write, so a reversal refreshes only a batch whose write it sat directly on top of (#1488 D4); absent on batches from before the fix. */
    prev?: Record<string, { ts: number; device: string }>
    /** An open occurrence record the batch edited (undo-series-edits): left as it is if it was done or skipped since. */
    open?: boolean }[]
  /** The clock each applied field got, to skip fields changed again since. */
  clocks: { entity: string; entityId: string; field: string; ts: number; device: string }[]
  /**
   * Redo payload (undo-redo-history, #1488): once this batch is undone, the values to put
   * back on redo (what the fields held before the undo) and the clock each got from the
   * undo, so redo replays only what the undo actually changed and nothing changed since.
   */
  redo?: {
    inverse: { entity: string; entityId: string; patch: Record<string, unknown>; created?: boolean; followUp?: boolean; prev?: Record<string, { ts: number; device: string }>; open?: boolean }[]
    clocks: { entity: string; entityId: string; field: string; ts: number; device: string }[]
  }
  undone_at?: number
  /** Who applied it (bulk-edit D5; `action` is one task's own action, ux-overhaul); rows without it come from the assistant. */
  source?: 'assistant' | 'bulk' | 'action'
  /** What the toast says ("3 tasks completed"). */
  label?: string
}

interface Meta {
  key: string
  value: unknown
}

/** One pick in a picker context on this device (ui-primitives D7). */
export interface PickHistory {
  /** `${context}\u0000${key}`: a plain string key (WebKit's IndexedDB is fragile with compound keys). */
  id: string
  context: string
  key: string
  count: number
  lastAt: number
}

/** A file waiting for upload (attachments D3). `blob` is the stored form (the envelope when encrypted). */
export interface AttachmentBlob {
  id: string
  blob: Blob
  name: string
  size: number
  /** Why the server refused it last time (too large, over the total, rate limited); absent while it is simply waiting. */
  reason?: string
}

class OpenTodoDB extends Dexie {
  projects!: Table<Project, string>
  tasks!: Table<Task, string>
  labels!: Table<Label, string>
  views!: Table<View, string>
  reminders!: Table<Reminder, string>
  /** Sections of projects (board-view). */
  sections!: Table<Section, string>
  /** Custom field definitions (OpenSpec custom-fields), a child of the project like sections. */
  fields!: Table<FieldDef, string>
  /** Cached project memberships (project-sharing): server data adopted on every sync, never written as ops. */
  memberships!: Table<Membership, string>
  /** Cached in-app notifications (task-assignment): server data, refreshed after sync, never ops. */
  notifications!: Table<AppNotification, string>
  /** Comments (comments-and-activity): a synced entity like tasks. */
  comments!: Table<Comment, string>
  /**
   * The ops activity is derived from (comments-and-activity D4/D5), recorded as
   * they are applied with their author and old value; bounded per project and
   * never synced. Events are derived from these rows at read time (lib/activity).
   */
  activity!: Table<ActivityEntry, string>
  /** Personal per-project preferences (activity-feed): the synced `project_prefs` entity, keyed by project id. */
  prefs!: Table<ProjectPrefs, string>
  /** The user's date and time preferences (date-time-preferences): the synced `user_prefs` entity, one row "me". */
  userPrefs!: Table<UserPrefs, string>
  /** When the user last finished a weekly review (stats-and-review D4): the synced `review` entity, one row "me". */
  review!: Table<Review, string>
  outbox!: Table<OutboxOp, number>
  meta!: Table<Meta, string>
  /** In-app assistant conversations and undo batches: device-local, never ops. */
  assistantThreads!: Table<AssistantThread, string>
  assistantUndo!: Table<AssistantUndo, string>
  /** Device-local pick history for picker ranking (ui-primitives D7): never synced or exported. */
  pickHistory!: Table<PickHistory, string>
  /** Attachments (OpenSpec attachments): a synced entity, indexed by task and comment. */
  attachments!: Table<Attachment, string>
  /** Bytes of files this device added and has not uploaded yet: device-local, never ops (attachments D3). */
  attachmentBlobs!: Table<AttachmentBlob, string>
  /** Events of subscribed calendars and the subscriptions (calendar-feeds): server data, never ops. */
  calendarEvents!: Table<CalendarEvent, string>
  calendarSubscriptions!: Table<CalendarSubscription, string>
  /** Queued edits of connected calendars' events (calendar-event-edits D6): device-local, never ops. */
  eventOutbox!: Table<EventCommand, string>
  /** Time entries (OpenSpec time-tracking): a synced entity, indexed by task, author and start. */
  timeEntries!: Table<TimeEntry, string>
  habitTallies!: Table<HabitTally, string>
  /** Saved places (OpenSpec task-locations): a synced entity, ordered by position. */
  places!: Table<Place, string>
  /** Automation rules (OpenSpec automation-rules): a synced entity, ordered by position. */
  rules!: Table<Rule, string>
  /** Calendar frames (OpenSpec calendar-frames): a synced entity, ordered by position. */
  frames!: Table<Frame, string>
  /** Calendar slots (OpenSpec calendar-slots): a synced entity, by date. */
  slots!: Table<Slot, string>
  /** Standalone notes (OpenSpec notes-overview): a synced entity, by project. */
  notes!: Table<Note, string>
  /** Custom themes (OpenSpec theme-editor): a synced entity, ordered by position. */
  themes!: Table<CustomTheme, string>
  /** Quarterly and weekly objectives (OpenSpec plan-objectives): a synced entity, by period. */
  objectives!: Table<Objective, string>
  /** What the assistant remembers (OpenSpec assistant-memory): a synced entity, by position. */
  memories!: Table<MemoryItem, string>
  /** The focus timer's state (focus-mode D2): one row "current", the working copy of the session whose shared part syncs as user_prefs.focus_run (sync-focus-sessions D2); cleared at sign-out. */
  focus!: Table<FocusState, string>
  /** The account's workspaces, their members and groups (workspaces D8): replaced from every sync response, never ops. */
  workspaces!: Table<Workspace, string>
  workspaceMembers!: Table<WorkspaceMember, string>
  groups!: Table<WorkspaceGroup, string>

  constructor(name = 'opentodo') {
    super(name)
    this.version(1).stores({ projects: 'id, position', tasks: 'id, project_id, completed_at, position', outbox: '++local, id', meta: 'key' })
    // v2 (subtask-trees): index tasks by parent so subtree lookups stay cheap.
    this.version(2).stores({
      tasks: 'id, project_id, parent_id, completed_at, position',
    })
    // v3 (labels): add the labels table. Additive; every store is redeclared for clarity.
    this.version(3).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position',
      labels: 'id, position',
      outbox: '++local, id',
      meta: 'key',
    })
    // v4 (custom-views): add the views table. Additive; every store is redeclared.
    this.version(4).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position',
      labels: 'id, position',
      views: 'id, position',
      outbox: '++local, id',
      meta: 'key',
    })
    // v5 (project-sharing): cache of the caller's shared-project memberships. Additive.
    this.version(5).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position',
      labels: 'id, position',
      views: 'id, position',
      outbox: '++local, id',
      meta: 'key',
      memberships: 'projectId',
    })
    // v6 (reminders): add the reminders table, indexed by task and firing time.
    // Additive; every store is redeclared.
    this.version(6).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position',
      labels: 'id, position',
      views: 'id, position',
      reminders: 'id, task_id, fire_at',
      outbox: '++local, id',
      meta: 'key',
      memberships: 'projectId',
    })
    // v7 (task-assignment): index tasks by assignee for "Assigned to me" and cache
    // in-app notifications. Additive.
    this.version(7).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position, assignee_id',
      labels: 'id, position',
      views: 'id, position',
      reminders: 'id, task_id, fire_at',
      outbox: '++local, id',
      meta: 'key',
      memberships: 'projectId',
      notifications: 'id, createdAt',
    })
    // v9 (board-view): sections of projects, and tasks indexed by section. Additive;
    // every store is redeclared. (v8 was reserved by a parallel change; Dexie only
    // needs versions to increase, so a database that skips 8 upgrades fine.)
    this.version(9).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position, assignee_id, section_id',
      labels: 'id, position',
      views: 'id, position',
      reminders: 'id, task_id, fire_at',
      sections: 'id, [project_id+position], project_id',
      outbox: '++local, id',
      meta: 'key',
      memberships: 'projectId',
      notifications: 'id, createdAt',
    })
    // v10 (comments-and-activity): comments (synced entity, indexed by task) and the
    // local activity log derived from ops, bounded per project. Additive; every
    // store is redeclared.
    this.version(10).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position, assignee_id, section_id',
      labels: 'id, position',
      views: 'id, position',
      reminders: 'id, task_id, fire_at',
      sections: 'id, [project_id+position], project_id',
      outbox: '++local, id',
      meta: 'key',
      memberships: 'projectId',
      notifications: 'id, createdAt',
      comments: 'id, task_id',
      activity: 'id, [projectKey+ts], taskId, entityId',
    })
    // v12 (activity-feed): personal per-project preferences (`project_prefs` ops),
    // keyed by project id. Additive; every store is redeclared. (v11 is reserved
    // by a parallel change; a database that skips a version upgrades fine.)
    this.version(12).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position, assignee_id, section_id',
      labels: 'id, position',
      views: 'id, position',
      reminders: 'id, task_id, fire_at',
      sections: 'id, [project_id+position], project_id',
      outbox: '++local, id',
      meta: 'key',
      memberships: 'projectId',
      notifications: 'id, createdAt',
      comments: 'id, task_id',
      activity: 'id, [projectKey+ts], taskId, entityId',
      prefs: 'id',
    })
    // v13 (in-app-assistant): device-local conversations and undo batches.
    // Additive; every store is redeclared. Never synced and never in the outbox.
    this.version(13).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position, assignee_id, section_id',
      labels: 'id, position',
      views: 'id, position',
      reminders: 'id, task_id, fire_at',
      sections: 'id, [project_id+position], project_id',
      outbox: '++local, id',
      meta: 'key',
      memberships: 'projectId',
      notifications: 'id, createdAt',
      comments: 'id, task_id',
      activity: 'id, [projectKey+ts], taskId, entityId',
      prefs: 'id',
      assistantThreads: 'id, updated_at',
      assistantUndo: 'id, created_at',
    })
    // v14 (ui-primitives): device-local pick history for picker ranking.
    // Additive; every store is redeclared. Never synced and never in the outbox.
    this.version(14).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position, assignee_id, section_id',
      labels: 'id, position',
      views: 'id, position',
      reminders: 'id, task_id, fire_at',
      sections: 'id, [project_id+position], project_id',
      outbox: '++local, id',
      meta: 'key',
      memberships: 'projectId',
      notifications: 'id, createdAt',
      comments: 'id, task_id',
      activity: 'id, [projectKey+ts], taskId, entityId',
      prefs: 'id',
      assistantThreads: 'id, updated_at',
      assistantUndo: 'id, created_at',
      pickHistory: 'id, context',
    })
    // v15 (date-time-preferences): the synced personal `user_prefs` row.
    // Additive; every store is redeclared.
    this.version(15).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position, assignee_id, section_id',
      labels: 'id, position',
      views: 'id, position',
      reminders: 'id, task_id, fire_at',
      sections: 'id, [project_id+position], project_id',
      outbox: '++local, id',
      meta: 'key',
      memberships: 'projectId',
      notifications: 'id, createdAt',
      comments: 'id, task_id',
      activity: 'id, [projectKey+ts], taskId, entityId',
      prefs: 'id',
      assistantThreads: 'id, updated_at',
      assistantUndo: 'id, created_at',
      pickHistory: 'id, context',
      userPrefs: 'id',
    })
    // v16 (attachments): the synced `attachment` entity and the device-local bytes
    // waiting for upload. Additive; every store is redeclared.
    this.version(16).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position, assignee_id, section_id',
      labels: 'id, position',
      views: 'id, position',
      reminders: 'id, task_id, fire_at',
      sections: 'id, [project_id+position], project_id',
      outbox: '++local, id',
      meta: 'key',
      memberships: 'projectId',
      notifications: 'id, createdAt',
      comments: 'id, task_id',
      activity: 'id, [projectKey+ts], taskId, entityId',
      prefs: 'id',
      assistantThreads: 'id, updated_at',
      assistantUndo: 'id, created_at',
      pickHistory: 'id, context',
      userPrefs: 'id',
      attachments: 'id, task_id, comment_id',
      attachmentBlobs: 'id',
    })
    // v17 (calendar-feeds): cached events of subscribed calendars and the
    // subscriptions. Server data adopted on refresh; every store is redeclared.
    this.version(17).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position, assignee_id, section_id',
      labels: 'id, position',
      views: 'id, position',
      reminders: 'id, task_id, fire_at',
      sections: 'id, [project_id+position], project_id',
      outbox: '++local, id',
      meta: 'key',
      memberships: 'projectId',
      notifications: 'id, createdAt',
      comments: 'id, task_id',
      activity: 'id, [projectKey+ts], taskId, entityId',
      prefs: 'id',
      assistantThreads: 'id, updated_at',
      assistantUndo: 'id, created_at',
      pickHistory: 'id, context',
      userPrefs: 'id',
      attachments: 'id, task_id, comment_id',
      attachmentBlobs: 'id',
      calendarEvents: 'id, subscriptionId, start.date',
      calendarSubscriptions: 'id',
    })
    // v18 (custom-fields): the synced `field` definitions, a child of the project
    // like sections. Task values live on the task row. Additive; every store is
    // redeclared.
    this.version(18).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position, assignee_id, section_id',
      labels: 'id, position',
      views: 'id, position',
      reminders: 'id, task_id, fire_at',
      sections: 'id, [project_id+position], project_id',
      fields: 'id, [project_id+position], project_id',
      outbox: '++local, id',
      meta: 'key',
      memberships: 'projectId',
      notifications: 'id, createdAt',
      comments: 'id, task_id',
      activity: 'id, [projectKey+ts], taskId, entityId',
      prefs: 'id',
      assistantThreads: 'id, updated_at',
      assistantUndo: 'id, created_at',
      pickHistory: 'id, context',
      userPrefs: 'id',
      attachments: 'id, task_id, comment_id',
      attachmentBlobs: 'id',
      calendarEvents: 'id, subscriptionId, start.date',
      calendarSubscriptions: 'id',
    })
    // v19 (stats-and-review): the synced personal `review` row (the last weekly review); every store is redeclared.
    this.version(19).stores({
      projects: 'id, position',
      tasks: 'id, project_id, parent_id, completed_at, position, assignee_id, section_id',
      labels: 'id, position',
      views: 'id, position',
      reminders: 'id, task_id, fire_at',
      sections: 'id, [project_id+position], project_id',
      fields: 'id, [project_id+position], project_id',
      outbox: '++local, id',
      meta: 'key',
      memberships: 'projectId',
      notifications: 'id, createdAt',
      comments: 'id, task_id',
      activity: 'id, [projectKey+ts], taskId, entityId',
      prefs: 'id',
      assistantThreads: 'id, updated_at',
      assistantUndo: 'id, created_at',
      pickHistory: 'id, context',
      userPrefs: 'id',
      attachments: 'id, task_id, comment_id',
      attachmentBlobs: 'id',
      calendarEvents: 'id, subscriptionId, start.date',
      calendarSubscriptions: 'id',
      review: 'id',
    })
    // v20 (time-tracking): the synced `time_entry` entity. Dexie keeps every
    // store of v19, so only the new one is declared. No index on ended_at:
    // IndexedDB does not index null, the running entry is found by user_id.
    this.version(20).stores({ timeEntries: 'id, task_id, user_id, started_at' })
    this.version(21).stores({ focus: 'id' }) // v21 (focus-mode D2): the focus timer's one device-local row; never an op, never exported.
    this.version(22).stores({ places: 'id, position' }) // v22 (task-locations): the synced `place` entity.
    this.version(23).stores({ rules: 'id, position' }) // v23 (automation-rules): the synced `rule` entity.
    // v24 (workspaces D8): the cached directory, and a workspace_id index on the four entities that carry the field.
    this.version(24).stores({ projects: 'id, position, workspace_id', tasks: 'id, project_id, parent_id, completed_at, position, assignee_id, section_id, workspace_id', labels: 'id, position, workspace_id', views: 'id, position, workspace_id', workspaces: 'id', workspaceMembers: 'id, workspaceId', groups: 'id, workspaceId' })
    this.version(25).stores({ frames: 'id, position' }) // v25 (calendar-frames): the synced `frame` entity.
    this.version(26).stores({ slots: 'id, date' }) // v26 (calendar-slots): the synced `slot` entity.
    this.version(27).stores({ notes: 'id, project_id' }) // v27 (notes-overview): the synced `note` entity.
    this.version(28).stores({ themes: 'id, position' }) // v28 (theme-editor): the synced `theme` entity.
    this.version(29).stores({ objectives: 'id, period' }) // v29 (plan-objectives): the synced `objective` entity.
    this.version(30).stores({ memories: 'id, position' }) // v30 (assistant-memory): the synced `memory` entity.
    // v31: a series' occurrence records and split pieces by index, so completing or skipping reads its own rows (lineageRows.ts).
    this.version(31).stores({ tasks: 'id, project_id, parent_id, completed_at, position, assignee_id, section_id, workspace_id, series_id, split_from.series' })
    this.version(32).stores({ habitTallies: 'id, series_id' }) // v32 (habit-targets): the synced `habit_tally` entity.
    this.version(33).stores({ eventOutbox: 'key, notBefore' }) // v33 (calendar-event-edits): queued event edits, device-local.
  }
}

/** The schema above on IndexedDB, or on the host's own storage (platform.database: the app's SQLite). */
const openDatabase = (name?: string): OpenTodoDB => {
  const declared = new OpenTodoDB(name)
  return watchVersionChange(platform.database?.(declared) ?? declared)
}

export let db = openDatabase()

/** Replace the database instance (tests use this to get an isolated store; the app opens one per account). @internal */
export function useDatabase(name: string): OpenTodoDB {
  db = openDatabase(name)
  return db
}

// ---- a newer release in another tab (client-sync-robustness) ----

const outdated = createStore('databaseOutdated', false)

/**
 * Another tab opened the database with a newer schema: this tab closes its
 * connection (so the upgrade is not blocked) and asks to be reloaded. Its
 * writes would fail from here on, so the banner is the only way forward.
 */
function watchVersionChange(d: OpenTodoDB): OpenTodoDB {
  d.on('versionchange', () => {
    d.close()
    outdated.set(true)
    return false
  })
  return d
}

/** True once a newer version of the app took over the local database in another tab. */
export const databaseOutdated = outdated.get

/** Subscribes to {@link databaseOutdated}; returns an unsubscribe function. */
export const onDatabaseOutdated = outdated.subscribe

/**
 * Asks the browser to keep this site's storage under pressure (Safari evicts
 * unpersisted data after weeks without a visit). Called after sign-in; the
 * answer is the browser's, and a refusal changes nothing.
 */
export function requestPersistentStorage(): Promise<boolean> {
  return platform.persistStorage()
}

// ---- local data epoch (client-sync-robustness) ----

/**
 * Bumped whenever the local data stops belonging to the running session: on
 * sign-out (clearLocalData) and when sync stops. Work that started under an
 * older epoch (a sync exchange, the memoised device id) must not write again.
 */
let epoch = 0

export function localEpoch(): number {
  return epoch
}

/** Starts a new epoch: everything started before it stops at its next step. */
export function bumpLocalEpoch(): number {
  return ++epoch
}

/** A row of any synced entity, for code that treats every kind alike. */
export type EntityRow = Record<string, unknown> & { id: string; _clock?: Clock; _e2ee?: RowEncryption }

function tableMap(d: OpenTodoDB) {
  // `satisfies` keeps this exhaustive: a new entity kind does not compile until
  // it has its table here, and there is no fallback table (client-data-safety).
  return {
    project: d.projects, task: d.tasks, label: d.labels, view: d.views, reminder: d.reminders, section: d.sections,
    field: d.fields, comment: d.comments, project_prefs: d.prefs, user_prefs: d.userPrefs, attachment: d.attachments, review: d.review,
    time_entry: d.timeEntries, place: d.places, rule: d.rules, frame: d.frames, slot: d.slots, note: d.notes, theme: d.themes, objective: d.objectives, memory: d.memories, habit_tally: d.habitTallies,
  } satisfies Record<Entity, Table<unknown, string>>
}

let tables: { of: OpenTodoDB; map: Record<Entity, Table<EntityRow, string>> } | null = null

/** The one registry of the Dexie table of each synced entity kind. */
export function tableOf(entity: Entity): Table<EntityRow, string> {
  if (tables?.of !== db) tables = { of: db, map: tableMap(db) as unknown as Record<Entity, Table<EntityRow, string>> }
  const table = tables.map[entity]
  if (!table) throw new Error(`unknown entity kind: ${String(entity)}`)
  return table
}

/** The tables of every synced entity kind, in ENTITIES order. */
export function syncedTables(): Table<EntityRow, string>[] {
  return ENTITIES.map(tableOf)
}

/**
 * Every table that holds synced entities, plus the activity log that applyOps
 * folds ops into (comments-and-activity); applyOps and mutateMany lock all of them.
 */
export function entityTables(): Table[] {
  return [...syncedTables(), db.activity]
}

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const row = await db.meta.get(key)
  return row ? (row.value as T) : fallback
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value })
}

/**
 * Whether this device holds any synced data or queued ops. With no recorded
 * account (a `userId` marker), such data has no known owner and must not be
 * handed to whoever signs in next (client-data-safety).
 */
export async function hasLocalData(): Promise<boolean> {
  if ((await db.outbox.count()) > 0) return true
  for (const t of entityTables()) if ((await t.count()) > 0) return true
  return false
}

/** Wipe every local table; used on logout so the next account starts clean. */
export async function clearLocalData(): Promise<void> {
  bumpLocalEpoch()
  // Sign-out in a native shell: its schedule and the key behind the biometrics go too (native-shells).
  forgetShellData()
  await db.transaction('rw', [...entityTables(), db.outbox, db.meta, db.memberships, db.notifications, db.assistantThreads, db.assistantUndo, db.pickHistory, db.attachmentBlobs, db.calendarEvents, db.calendarSubscriptions, db.eventOutbox, db.focus, db.workspaces, db.workspaceMembers, db.groups], async () => {
    await Promise.all([
      ...entityTables().map((t) => t.clear()), db.outbox.clear(), db.meta.clear(), db.memberships.clear(), db.attachmentBlobs.clear(),
      db.calendarEvents.clear(), db.calendarSubscriptions.clear(), db.eventOutbox.clear(),
      db.notifications.clear(), db.assistantThreads.clear(), db.assistantUndo.clear(), db.pickHistory.clear(), db.focus.clear(),
      db.workspaces.clear(), db.workspaceMembers.clear(), db.groups.clear(),
    ])
  })
}
