// Every local mutation becomes field-level ops that are applied to IndexedDB
// immediately (optimistic, offline-safe) and queued for the server.
import { blocksLeftAtCompletion } from './timeBlocks'
import { OP_DEFAULTS } from '../generated/opSchema'
import { db, entityTables, getMeta, localEpoch, setMeta, tableOf, type EntityRow, type OutboxOp } from './db'
import { dueToInstant, hhmmOf, logicalToday, todayISO } from './dates'
import { resolveReminder, type ReminderPhrase } from './nlp/reminders'
import { CLOCK_OFFSET_META, HLC_META, hlcLast, hlcNow, hlcReceive, hlcSeed, hlcSeedOffset, wins } from './hlc'
import { compatibleRule, firstOccurrence, parseRule } from './recurrence'
import { relativeFireAt } from './reminderTime'
import { followerFirings, hasOwnDate, type Root, type TaskReader } from './reminderSource'
import { defaultReminderChanges } from './defaultReminder'
import { withCommentCopies } from './commentCopies'
import { linkChange, withPersonLinks } from './personLinks'
import { withSectorClears } from './sectorWrites'
import { planCompletion, seriesRule, skipsInstead } from './recurring'
import { assignableIn, currentUserId, membershipMap, roleOf, scopeOf } from './sharing'
import { memberSet } from './rotation'
import { descendants, isDescendant } from './tree'
import { completesParentWithLast, keepsOpenSubtasks } from './subtasks'
import { GAP } from './ordering'
import { ENTITIES, type Clock, type Attachment, type Comment, type Entity, type FieldDef, type Form, type Goal, type GoalLink, type GoalMetricEntry, type Person, type PersonLink, type PersonTie, type PersonTouch, type Circle, type Label, type Op, type Origin, type Place, type Project, type Rule, type Frame, type CustomTheme, type MemoryItem, type Objective, type Note, type Slot, type TaskLocation, type ProjectPrefs, type Reminder, type Resurface, type Review, type Section, type Task, type TimeEntry, type HabitTally, type UserPrefs, type View } from './types'
import { recordActivity, type RecordInput } from './activity'
import { isRequest } from './requests'
import { DOC_FIELDS, DocTooLargeError, isDocField, loadRichText, MAX_DOC_CHARS, MAX_DOC_CHARS_ENCRYPTED, MAX_TEXT_VALUE, NOTE_ENTITIES, fitsTextValue, textValueBytes, type RichText } from './docfields'
import { byteLength, MAX_PLAINTEXT_BYTES } from './crypto'
import { encryptionSnapshot, isContentField } from './e2ee'
import type { Membership, RowEncryption } from './types'
import { t } from './i18n'
import { uuid } from './ids'
import { lineageRows } from './lineageRows'
import { keepProjectWorkspace, keepWorkspaceFor, workspaceFields, type KeepWorkspace } from './workspaces'
import { resettable } from './moduleState'
import type { AppendRow } from './noteAppends'
import { LOCAL_ERRORS } from './localErrors'
import { linkChanges } from './linkAttachment'

let devicePromise: Promise<string> | null = null
/** The local data epoch the memoised id was read in; a sign-out starts a new one. */
let deviceEpoch = -1

/**
 * Stable per-browser device id; memoized as a promise so concurrent first calls
 * agree. The memo is per local data epoch: after clearLocalData the id is read
 * (or created) again from the fresh database instead of reusing the old one.
 */
export function getDeviceId(): Promise<string> {
  if (!devicePromise || deviceEpoch !== localEpoch()) {
    deviceEpoch = localEpoch()
    devicePromise = (async () => {
      let id = await getMeta<string | null>('device', null)
      if (!id) {
        id = uuid()
        await setMeta('device', id)
      }
      hlcSeed(await getMeta<number>(HLC_META, 0))
      hlcSeedOffset(await getMeta<number>(CLOCK_OFFSET_META, 0))
      return id
    })()
    devicePromise.catch(() => (devicePromise = null))
  }
  return devicePromise
}

/** Test hook: forget the memoized device id (the database was swapped). */
export function resetDeviceId(): void {
  devicePromise = null
}
resettable('deviceId', resetDeviceId)

const PROJECT_DEFAULTS: Omit<Project, 'id' | '_clock'> = OP_DEFAULTS.project
const TASK_DEFAULTS: Omit<Task, 'id' | '_clock'> = OP_DEFAULTS.task
const LABEL_DEFAULTS: Omit<Label, 'id' | '_clock'> = OP_DEFAULTS.label
/** Defaults for a view row created from partial ops; also the read-time fallback for unknown option values. */
export const VIEW_DEFAULTS: Omit<View, 'id' | '_clock'> = OP_DEFAULTS.view
const REMINDER_DEFAULTS: Omit<Reminder, 'id' | '_clock'> = OP_DEFAULTS.reminder
const SECTION_DEFAULTS: Omit<Section, 'id' | '_clock'> = OP_DEFAULTS.section
/** field (custom-fields D1): project_id and type are fixed at creation. */
const FIELD_DEFAULTS: Omit<FieldDef, 'id' | '_clock'> = OP_DEFAULTS.field
const COMMENT_DEFAULTS: Omit<Comment, 'id' | '_clock'> = OP_DEFAULTS.comment
/** attachment (attachments D1): every field but name, uploaded_at and deleted_at is fixed at creation. */
export const ATTACHMENT_DEFAULTS: Omit<Attachment, 'id' | '_clock'> = OP_DEFAULTS.attachment
/** project_prefs (activity-feed): 0 means "never marked"; the feed then uses the device's baseline. */
const PROJECT_PREFS_DEFAULTS: Omit<ProjectPrefs, 'id' | '_clock'> = OP_DEFAULTS.project_prefs
/** user_prefs (date-time-preferences): every preference follows the browser until the user picks one. */
export const USER_PREFS_DEFAULTS: Omit<UserPrefs, 'id' | '_clock'> = OP_DEFAULTS.user_prefs
/** review (stats-and-review D4, open-loops-method D5): 0 means "never finished", an empty focus date no focus. */
export const REVIEW_DEFAULTS: Omit<Review, 'id' | '_clock'> = OP_DEFAULTS.review
/** A time entry row before its ops arrive (time-tracking D1); `ended_at` null reads as running. */
export const TIME_ENTRY_DEFAULTS: Omit<TimeEntry, 'id' | '_clock'> = OP_DEFAULTS.time_entry
/** A place (task-locations D1): `geo` null until it has a position. */
export const PLACE_DEFAULTS: Omit<Place, 'id' | '_clock'> = OP_DEFAULTS.place
/** An automation rule (automation-rules D1): off and without a trigger until its ops arrive. */
export const RULE_DEFAULTS: Omit<Rule, 'id' | '_clock'> = OP_DEFAULTS.rule
/** A frame (calendar-frames D1): no weekdays, so never drawn, until its ops arrive. */
export const FRAME_DEFAULTS: Omit<Frame, 'id' | '_clock'> = OP_DEFAULTS.frame
/** A slot (calendar-slots D1): no date, so never drawn, until its ops arrive. */
export const SLOT_DEFAULTS: Omit<Slot, 'id' | '_clock'> = OP_DEFAULTS.slot
/** A standalone note (notes-overview D1): untitled and empty until its ops arrive. */
export const NOTE_DEFAULTS: Omit<Note, 'id' | '_clock'> = OP_DEFAULTS.note
/** A custom theme (theme-editor D1): no document, so never applied or listed, until its ops arrive. */
export const THEME_DEFAULTS: Omit<CustomTheme, 'id' | '_clock'> = OP_DEFAULTS.theme
/** An objective (plan-objectives D1): no period, so never shown, until its ops arrive. */
export const OBJECTIVE_DEFAULTS: Omit<Objective, 'id' | '_clock'> = OP_DEFAULTS.objective
/** A memory item (assistant-memory D1): no text, so never sent or listed, until its ops arrive. */
export const MEMORY_DEFAULTS: Omit<MemoryItem, 'id' | '_clock'> = OP_DEFAULTS.memory
/** A habit tally (habit-targets D2): a count of 0 until its ops arrive. */
export const HABIT_TALLY_DEFAULTS: Omit<HabitTally, 'id' | '_clock'> = OP_DEFAULTS.habit_tally
/** A personal goal (OpenSpec change goals): no title, so never listed, until its ops arrive. */
export const GOAL_DEFAULTS: Omit<Goal, 'id' | '_clock'> = OP_DEFAULTS.goal
/** A goal link (goals D1): links nothing until its ops arrive. */
export const GOAL_LINK_DEFAULTS: Omit<GoalLink, 'id' | '_clock'> = OP_DEFAULTS.goal_link
/** A goal metric entry (goals D1): no value until its ops arrive. */
export const GOAL_METRIC_ENTRY_DEFAULTS: Omit<GoalMetricEntry, 'id' | '_clock'> = OP_DEFAULTS.goal_metric_entry
/** A person (people D1): no name, so never listed, until their ops arrive. */
export const PERSON_DEFAULTS: Omit<Person, 'id' | '_clock'> = OP_DEFAULTS.person
/** A person's link to a task (people D1): links nothing until its ops arrive. */
export const PERSON_LINK_DEFAULTS: Omit<PersonLink, 'id' | '_clock'> = OP_DEFAULTS.person_link
/** A tie between two people (people-orbit D1): no kind, so never shown, until its ops arrive. */
export const PERSON_TIE_DEFAULTS: Omit<PersonTie, 'id' | '_clock'> = OP_DEFAULTS.person_tie
export const PERSON_TOUCH_DEFAULTS: Omit<PersonTouch, 'id' | '_clock'> = OP_DEFAULTS.person_touch
/** A circle of people (people-in-touch D1): no name, so never listed, until its ops arrive. */
export const CIRCLE_DEFAULTS: Omit<Circle, 'id' | '_clock'> = OP_DEFAULTS.circle
/** A resurface row (notes-resurface D1): never decided on. */
export const RESURFACE_DEFAULTS: Omit<Resurface, 'id' | '_clock'> = OP_DEFAULTS.resurface
/** A request form (desk-forms D3): no fields until its ops arrive. */
export const FORM_DEFAULTS: Omit<Form, 'id' | '_clock'> = OP_DEFAULTS.form
/** The row a field op creates when its entity is new; one key per op field (the schema contract in internal/sync/testdata/schema_fixture.json), `fields` holding the `fields.<id>` values. */
export const DEFAULTS: Record<Entity, Record<string, unknown>> = {
  project: PROJECT_DEFAULTS, task: TASK_DEFAULTS, label: LABEL_DEFAULTS, view: VIEW_DEFAULTS, reminder: REMINDER_DEFAULTS, section: SECTION_DEFAULTS,
  comment: COMMENT_DEFAULTS, project_prefs: PROJECT_PREFS_DEFAULTS, user_prefs: USER_PREFS_DEFAULTS, attachment: ATTACHMENT_DEFAULTS, field: FIELD_DEFAULTS,
  review: REVIEW_DEFAULTS, time_entry: TIME_ENTRY_DEFAULTS, place: PLACE_DEFAULTS, rule: RULE_DEFAULTS, frame: FRAME_DEFAULTS, slot: SLOT_DEFAULTS, note: NOTE_DEFAULTS, theme: THEME_DEFAULTS, objective: OBJECTIVE_DEFAULTS, memory: MEMORY_DEFAULTS, habit_tally: HABIT_TALLY_DEFAULTS, form: FORM_DEFAULTS,
  goal: GOAL_DEFAULTS, goal_link: GOAL_LINK_DEFAULTS, goal_metric_entry: GOAL_METRIC_ENTRY_DEFAULTS, resurface: RESURFACE_DEFAULTS, person: PERSON_DEFAULTS, person_link: PERSON_LINK_DEFAULTS, circle: CIRCLE_DEFAULTS, person_tie: PERSON_TIE_DEFAULTS, person_touch: PERSON_TOUCH_DEFAULTS,
}

/**
 * Fields the server may store with a different value than the device sent, keeping
 * the op's clock (comments-and-activity D2: mentions are filtered to members). When
 * the server's copy arrives with the clock the row already has, its value is adopted.
 */
const SERVER_REWRITTEN = new Set(['comment.mentions', 'task.note_mentions'])

/**
 * Apply ops to the local store using per-field last-writer-wins. Safe to call with
 * ops in any order and any number of times: the result depends only on the set of ops.
 * Ops for entities this build does not know (a newer server) are skipped, not fatal.
 *
 * Task, project and comment ops are also recorded for the activity log with their
 * author (`op.actor`, else `opts.actor` for local edits) and old value.
 */
export async function applyOps(
  ops: Op[], opts: {
    actor?: string; local?: boolean; wire?: Map<string, { kind: 'p' | 'c' | 'x'; raw?: string; v2?: boolean }>
    /** Notes to reconcile later (a page of a long pull, #3762): see HeldNotes. */
    holdNotes?: HeldNotes
  } = {},
): Promise<void> {
  if (ops.length === 0) return
  // The clock's receive rule (hlcReceive): a later local edit, including an
  // encrypt-on-sight rewrite of these very values, is stamped after them.
  if (!opts.local) hlcReceive(ops.reduce((m, o) => Math.max(m, o.ts), 0))
  // Remote document ops are merged, not just replaced (collaborative-rich-text):
  // load the document code before the transaction, which must not await imports.
  const rt = !opts.local && ops.some((o) => isDocField(o.entity, o.field) || (NOTE_ENTITIES.has(o.entity) && appendId(o.field))) ? await loadRichText() : null
  const republish: Change[] = []
  const grouped = new Map<string, Op[]>()
  for (const op of ops) {
    if (!ENTITIES.includes(op.entity)) continue
    const key = `${op.entity}:${op.entityId}`
    const list = grouped.get(key)
    if (list) list.push(op)
    else grouped.set(key, [op])
  }
  if (grouped.size === 0) return
  await db.transaction('rw', entityTables(), async () => {
    const recorded: RecordInput[] = []
    const rows = new Map<string, Record<string, unknown>>()
    // One read and one write per table, not one per row (performance-10k): a
    // pulled page of 1,000 ops touches about a hundred rows.
    const stored = new Map<string, unknown>()
    const byTable = new Map<Entity, string[]>()
    for (const [, list] of grouped) {
      const ids = byTable.get(list[0].entity)
      if (ids) ids.push(list[0].entityId)
      else byTable.set(list[0].entity, [list[0].entityId])
    }
    for (const [entity, ids] of byTable) {
      const found = await tableOf(entity).bulkGet(ids)
      ids.forEach((id, i) => { if (found[i]) stored.set(`${entity}:${id}`, found[i]) })
    }
    const writes = new Map<Entity, EntityRow[]>()
    for (const [, list] of grouped) {
      const { entity, entityId } = list[0]
      const existing = stored.get(`${entity}:${entityId}`) as (Project | Task | Label | View | Reminder | Section | Comment | ProjectPrefs) | undefined
      const row: Record<string, unknown> = existing ? { ...existing } : { ...DEFAULTS[entity], id: entityId, _clock: {} }
      const clock: Clock = { ...(row._clock as Clock) }
      let changed = !existing
      // The union of every document value seen for this row in this batch.
      let merged: string | undefined
      let docTs = 0
      for (const op of list) {
        const c = clock[op.field]
        const won = wins(op.ts, op.device, c)
        // A field family value lives in a map on the row, its clock under the op
        // field name: `fields.<id>` in row.fields[id] (custom-fields D2),
        // `reactions.<account>` in row.reactions[account] (editor-everywhere D8).
        const fam = familyOf(entity, op.field)
        const current = fam ? (row[fam.key] as Record<string, unknown> | undefined)?.[fam.id] : row[op.field]
        // A losing op still happened: its old value is unknown here, the activity
        // rule takes it from the op before it in timestamp order.
        recorded.push({ op, actor: op.actor ?? opts.actor ?? '', from: won ? current ?? null : undefined, projectKey: '' })
        if (rt && isDocField(entity, op.field)) {
          // Winning or not, the received document is merged with the local one.
          merged = rt.mergeDocs(merged ?? String(row[op.field] ?? ''), String(op.value ?? ''))
          docTs = Math.max(docTs, op.ts, c?.ts ?? 0)
        }
        const rewritten = !won && c && c.ts === op.ts && c.device === op.device && SERVER_REWRITTEN.has(`${entity}.${op.field}`)
        if (!won && !rewritten) continue
        if (fam) row[fam.key] = { ...(row[fam.key] as Record<string, unknown> | undefined), [fam.id]: op.value }
        else row[op.field] = op.value
        clock[op.field] = { ts: op.ts, device: op.device }
        changed = true
        // End-to-end encryption bookkeeping (OpenSpec e2ee), local only: the form
        // the server holds for a remote value, and the envelope of a value this
        // device cannot decrypt. A local edit replaces an undecryptable value.
        const info = opts.wire?.get(op.id)
        const enc = row._e2ee as RowEncryption | undefined
        if (info || enc?.raw?.[op.field]) {
          const wire = { ...enc?.wire }
          const raw = { ...enc?.raw }
          if (info) wire[op.field] = info.kind
          if (info?.raw) raw[op.field] = info.raw
          else delete raw[op.field]
          // The server holds this value as v2 (e2ee-rollback D4): a v1 value
          // that would replace it later is an older version served again.
          const v2 = { ...enc?.v2 }
          if (info?.v2) v2[op.field] = true
          else delete v2[op.field]
          row._e2ee = { wire, raw, ...(Object.keys(v2).length ? { v2 } : {}) }
        }
      }
      rows.set(`${entity}:${entityId}`, row)
      if (changed) {
        row._clock = clock
        const w = writes.get(entity)
        if (w) w.push(row as EntityRow)
        else writes.set(entity, [row as EntityRow])
      }
      if (rt && NOTE_ENTITIES.has(entity) && (merged !== undefined || list.some((o) => appendId(o.field)))) {
        if (opts.holdNotes) {
          // A page of a long pull (#3762): a newer plain-text `description` can be on a
          // later page, so the note is reconciled once the pull has every page.
          const key = `${entity}:${entityId}`
          const held = opts.holdNotes.get(key)
          const union = held?.merged !== undefined && merged !== undefined ? rt.mergeDocs(held.merged, merged) : merged ?? held?.merged
          opts.holdNotes.set(key, { entity, entityId, merged: union, docTs: Math.max(held?.docTs ?? 0, docTs) })
        } else {
          const patch = notePatch(rt, entity, row, merged)
          if (patch) {
            // The republished pair must beat the values it extends or folds in.
            hlcSeed(Math.max(docTs, clock.description?.ts ?? 0))
            republish.push({ entity, entityId, patch })
          }
        }
      }
    }
    for (const [entity, list] of writes) await tableOf(entity).bulkPut(list)
    // Place each recorded op in its task and project once every row is written.
    for (const r of recorded) {
      if (r.op.entity === 'task') r.taskId = r.op.entityId
      else if (r.op.entity === 'comment') r.taskId = (rows.get(`comment:${r.op.entityId}`) as Comment | undefined)?.task_id || undefined
      else if (r.op.entity === 'time_entry') r.taskId = (rows.get(`time_entry:${r.op.entityId}`) as TimeEntry | undefined)?.task_id || undefined
    }
    const missing = [...new Set(recorded.map((r) => r.taskId).filter((id): id is string => !!id && !rows.has(`task:${id}`)))]
    const loaded = missing.length ? await db.tasks.bulkGet(missing) : []
    for (const task of loaded) if (task) rows.set(`task:${task.id}`, task as unknown as Record<string, unknown>)
    for (const r of recorded) {
      if (r.op.entity === 'project') r.projectKey = r.op.entityId
      else r.projectKey = ((r.taskId && (rows.get(`task:${r.taskId}`) as Task | undefined)?.project_id) || 'inbox')
    }
    await recordActivity(recorded)
  })
  // Stored, so a reload (and the service worker) keeps stamping after them.
  if (!opts.local && hlcLast() > (await getMeta<number>(HLC_META, 0))) await setMeta(HLC_META, hlcLast())
  // Merge-and-republish (design D1): only when the merge grew the winning value.
  if (republish.length) await republishNotes(republish)
}

/**
 * The notes a long pull received, by `entity:id`, reconciled after its last page
 * (#3762). A pull applies one page at a time; a note reconciled on its page could
 * publish an older text as new before the page with a newer plain-text
 * `description` (a REST or assistant write) arrives, and so replace it everywhere.
 * `merged` is the union of the documents the pages brought.
 */
export type HeldNotes = Map<string, { entity: Entity; entityId: string; merged?: string; docTs: number }>

/** The pair to republish for a note row after a received batch (design D1, notes-overview D13), or null. */
function notePatch(rt: RichText, entity: Entity, row: Record<string, unknown>, merged: string | undefined): Record<string, unknown> | null {
  const fits = projectionFits(entity)
  let patch: Record<string, unknown> | null = merged !== undefined ? reconcileNote(rt, row as unknown as Task, merged, fits) : null
  // Rule 5 (notes-overview D13): fold pending appends at the end of the
  // document and keep one copy of each, in the same republished pair.
  const folded = rt.foldAppends(rt, row as AppendRow, (patch?.notes_doc as string | undefined) ?? merged, docCap(), fits)
  if (folded) patch = { ...patch, ...folded }
  return patch
}

/**
 * Reconciles the notes a long pull held (HeldNotes) against their stored rows,
 * now that every page is applied, and publishes what the rules call for.
 */
export async function reconcileHeldNotes(held: HeldNotes): Promise<void> {
  if (held.size === 0) return
  const entries = [...held.values()]
  held.clear()
  const rt = await loadRichText()
  const republish: Change[] = []
  for (const h of entries) {
    const row = (await tableOf(h.entity).get(h.entityId)) as Record<string, unknown> | undefined
    if (!row) continue
    const patch = notePatch(rt, h.entity, row, h.merged)
    if (!patch) continue
    hlcSeed(Math.max(h.docTs, (row._clock as Clock | undefined)?.description?.ts ?? 0))
    republish.push({ entity: h.entity, entityId: h.entityId, patch })
  }
  if (republish.length) await republishNotes(republish)
}

/**
 * Publish the merged notes of a received batch. It never throws for size
 * (note-followups D1): applyOps has stored the rows and the exchange goes on. A
 * note whose merge cannot travel keeps the newer document, the other device's
 * edit not merged into it; the others still go.
 */
async function republishNotes(changes: Change[]): Promise<void> {
  const tooLarge = (err: unknown) => err instanceof DocTooLargeError || err instanceof PlaintextTooLongError
  try {
    await mutateMany(changes, { docAlone: true })
  } catch (err) {
    if (!tooLarge(err)) throw err
    for (const c of changes) {
      await mutateMany([c], { docAlone: true }).catch((e: unknown) => {
        if (!tooLarge(e)) throw e
      })
    }
  }
}

/**
 * Whether a note's projection can travel on this account (note-followups D1):
 * it fits the value cap and, with end-to-end encryption, the plaintext cap its
 * envelope must fit (checkEncryptedSize).
 */
function projectionFits(entity: string): (projection: string) => boolean {
  const encrypted = encryptionSnapshot().enabled && isContentField(entity as Entity, 'description')
  return (s) => fitsTextValue(s) && (!encrypted || byteLength(s) <= MAX_PLAINTEXT_BYTES)
}

/** The document cap on this account: lower with end-to-end encryption (checkEncryptedSize). */
function docCap(): number {
  return encryptionSnapshot().enabled ? MAX_DOC_CHARS_ENCRYPTED : MAX_DOC_CHARS
}

const sameClock = (a?: { ts: number; device: string }, b?: { ts: number; device: string }) => !!a && !!b && a.ts === b.ts && a.device === b.device

/**
 * The note rules of collaborative-rich-text (design D1/D2) for a task row whose
 * stored fields are already decided by last-writer-wins. `merged` is the union of
 * the local and received documents. Returns the pair to publish, or null:
 * - the merge holds something the stored winner lacks: publish the union;
 * - a newer plain-text `description` (no `notes_doc` with its clock: REST, an older
 *   client) is folded into the document first;
 * - an unpaired, older `description` that differs from the document is re-projected.
 * A note without a document, or with one this build cannot read, is left alone
 * (legacy notes are upgraded when opened, see foldNote).
 */
export function reconcileNote(rt: RichText, row: Pick<Task, 'notes_doc' | 'description' | '_clock'> & { day?: string }, merged?: string, fits: (projection: string) => boolean = fitsTextValue): { notes_doc: string; description?: string } | null {
  const winner = row.notes_doc ?? ''
  let doc = merged ?? winner
  // A stored value this device cannot read (another format, undecryptable) is
  // never overwritten automatically.
  if (!doc || !rt.isReadable(doc) || !rt.isReadable(winner)) return null
  const cd = row._clock?.description
  const cn = row._clock?.notes_doc
  const adds = merged !== undefined && rt.adds(winner, merged)
  let publish = adds
  if (cd && !sameClock(cd, cn) && wins(cd.ts, cd.device, cn)) {
    doc = rt.foldBack(doc, row)
    publish = true
  } else if (!publish && !sameClock(cd, cn) && rt.projectDoc(doc) !== (row.description ?? '')) publish = true
  if (!publish) return null
  const description = rt.projectDoc(doc)
  if (fits(description)) return { notes_doc: doc, description }
  // The document always travels, the projection only when it fits the value
  // cap (note-text-byte-cap D3; on an encrypted account the plaintext cap,
  // note-followups D1): a merge that grew the note is published as its document
  // alone; a re-projection alone has nothing to publish.
  return adds ? { notes_doc: doc } : null
}

/**
 * When the batch should reach the server (notes-save-cadence D2): 'now' asks for
 * an exchange shortly after the write (every edit but a note typed into), 'deferred'
 * waits for the note push cadence (3 s quiet, at most 60 s).
 */
export type PushTiming = 'now' | 'deferred'
type Listener = (info: { push: PushTiming }) => void
const mutationListeners = new Set<Listener>()

/** Sync engine subscribes here to learn that the outbox has new work. */
export function onLocalMutation(fn: Listener): () => void {
  mutationListeners.add(fn)
  return () => mutationListeners.delete(fn)
}

/** One entity's field changes inside a batch. */
export interface Change {
  entity: Entity
  entityId: string
  patch: Record<string, unknown>
  /** The task this one is a copy of (copyTasks): the people linked to it come along (personLinks.ts). Never sent. */
  copyOf?: string
}

/** Where a batch comes from: the user's own edit, or an in-app assistant proposal they confirmed. */
export interface MutateOptions {
  /** 'assistant' stamps device assistant:<device-id> (in-app-assistant D1): history labels it "Assistant". */
  origin?: 'assistant'
  /**
   * The batch puts back earlier values (Undo, restoring a version or from the
   * Trash): it adds no default reminder (default-reminders D6).
   */
  restore?: boolean
  /** When to push the batch: 'deferred' only for the note editor's timed save (default 'now'). */
  push?: PushTiming
  /** The batch is an encrypted import's content: its ops leave the device only sealed (encrypted-reimport D4). */
  seal?: boolean
  /**
   * The batch republishes received notes: a note whose projection does not fit
   * the value cap goes as its document alone instead of being refused (note-text-byte-cap D3).
   */
  docAlone?: boolean
}

/** The op device of a batch with this origin. */
export async function deviceFor(opts: MutateOptions = {}): Promise<string> {
  const id = await getDeviceId()
  return opts.origin === 'assistant' ? `assistant:${id}` : id
}

/**
 * Who completed a task (OpenSpec change completed-date-filters, design D5): a task
 * patch that writes `completed_at` without `completed_by` gets it in the same batch,
 * the signed-in account when completing and null when reopening. A creation that
 * leaves the task open needs nothing (null is the default). Every completion path
 * (cascades, bulk, recurring occurrence records, history restores) goes through here.
 */
export function withCompletedBy(changes: Change[], actor: string): Change[] {
  if (!changes.some((c) => c.entity === 'task' && 'completed_at' in c.patch && !('completed_by' in c.patch))) return changes
  return changes.map((c) => {
    if (c.entity !== 'task' || !('completed_at' in c.patch) || 'completed_by' in c.patch) return c
    const done = c.patch.completed_at !== null && c.patch.completed_at !== undefined
    if (!done && 'created_at' in c.patch) return c
    return { ...c, patch: { ...c.patch, completed_by: done ? actor || null : null } }
  })
}

/**
 * Who created a task (OpenSpec change task-created-by, design D3): a task patch that
 * writes `created_at` without `created_by`, for a task this device does not hold yet,
 * gets the signed-in account (null when unknown) in the same batch. A patch that
 * names it keeps it: an occurrence record or a split piece carries its series' value
 * (`recordFields`), a copy into another project the original's. Rewriting an existing
 * task's `created_at` adds nothing: the field never changes after creation.
 */
export async function withCreatedBy(changes: Change[], actor: string): Promise<Change[]> {
  if (!changes.some((c) => c.entity === 'task' && 'created_at' in c.patch && !('created_by' in c.patch))) return changes
  const out: Change[] = []
  for (const c of changes) {
    if (c.entity !== 'task' || !('created_at' in c.patch) || 'created_by' in c.patch || (await db.tasks.get(c.entityId))) out.push(c)
    else out.push({ ...c, patch: { ...c.patch, created_by: actor || null } })
  }
  return out
}

/** The op field prefix of a task's custom field values (custom-fields D2). */
export const FIELD_VALUE_PREFIX = 'fields.'
const FIELD_ID = /^[A-Za-z0-9_-]{1,64}$/

/** The definition id of a `fields.<id>` op field, or null for any other field. */
export function fieldValueId(field: string): string | null {
  if (!field.startsWith(FIELD_VALUE_PREFIX)) return null
  const id = field.slice(FIELD_VALUE_PREFIX.length)
  return FIELD_ID.test(id) ? id : null
}

/** The op field prefix of a comment's per-account reactions (editor-everywhere D8). */
export const REACTION_PREFIX = 'reactions.'

/** The account id of a `reactions.<account>` op field, or null for any other field. */
export function reactionAccount(field: string): string | null {
  if (!field.startsWith(REACTION_PREFIX)) return null
  const id = field.slice(REACTION_PREFIX.length)
  return FIELD_ID.test(id) ? id : null
}

/** The op field prefix of a pending append on a task's or note's note (notes-overview D13). */
export const APPEND_PREFIX = 'appends.'

/** The append id of an `appends.<id>` op field, or null for any other field. */
export function appendId(field: string): string | null {
  if (!field.startsWith(APPEND_PREFIX)) return null
  const id = field.slice(APPEND_PREFIX.length)
  return FIELD_ID.test(id) ? id : null
}

/** Whether a change writes a non-empty pending append (`appends.<id>`) of a task or note. */
function hasAppendPatch(c: Change): boolean {
  return (c.entity === 'task' || c.entity === 'note') && Object.entries(c.patch).some(([f, v]) => appendId(f) !== null && typeof v === 'string' && v !== '')
}

/** The row map and key a field family op lives under, or null for a plain field. */
function familyOf(entity: string, field: string): { key: 'fields' | 'reactions' | 'appends'; id: string } | null {
  const fid = entity === 'task' ? fieldValueId(field) : null
  if (fid) return { key: 'fields', id: fid }
  const aid = entity === 'task' || entity === 'note' ? appendId(field) : null
  if (aid) return { key: 'appends', id: aid }
  const account = entity === 'comment' ? reactionAccount(field) : null
  return account ? { key: 'reactions', id: account } : null
}

/** A row's value of an op field: `fields.<id>` reads row.fields[id], `reactions.<account>` row.reactions[account], `appends.<id>` row.appends[id]. */
export function readField(row: Record<string, unknown>, field: string): unknown {
  const id = fieldValueId(field)
  if (id) return (row.fields as Record<string, unknown> | undefined)?.[id]
  const aid = appendId(field)
  if (aid) return (row.appends as Record<string, unknown> | undefined)?.[aid]
  const account = reactionAccount(field)
  return account ? (row.reactions as Record<string, unknown> | undefined)?.[account] : row[field]
}

/**
 * A task patch's `fields` entry is a partial map of values: each key becomes its
 * own `fields.<id>` op, so writing one value never touches the others
 * (custom-fields D2). `mutate('task', id, { fields: { [costId]: 120 } })`.
 */
export function unfoldFieldPatches(changes: Change[]): Change[] {
  if (!changes.some((c) => c.entity === 'task' && c.patch.fields !== undefined)) return changes
  return changes.map((c) => {
    if (c.entity !== 'task' || c.patch.fields === undefined) return c
    const { fields, ...patch } = c.patch
    for (const [id, value] of Object.entries((fields ?? {}) as Record<string, unknown>)) {
      if (FIELD_ID.test(id)) patch[FIELD_VALUE_PREFIX + id] = value ?? null
    }
    return { ...c, patch }
  })
}

/** Tables a read-modify-write helper must lock to wrap mutate()/mutateMany() in one transaction. */
export function mutationTables() {
  return [...entityTables(), db.outbox, db.meta]
}

/**
 * Record field changes for several entities as one batch: applied locally, enqueued
 * and the clock persisted in a single transaction (one render, no intermediate state).
 * Each field is still its own op, so sync semantics are unchanged. Callers that must
 * read the current row first (e.g. the task label array) wrap the read and this call in
 * `db.transaction('rw', mutationTables(), …)` after awaiting getDeviceId() once.
 */
export async function mutateMany(changes: Change[], opts: MutateOptions = {}): Promise<void> {
  changes = unfoldFieldPatches(changes)
  checkEncryptedSize(changes)
  const device = await deviceFor(opts)
  // Dating a task that holds a time sector clears it in the same batch (time-sectors D2).
  if (!opts.restore) changes = await withSectorClears(changes)
  changes = await withPersonLinks(await withCommentCopies(changes) as Change[])
  // A task that gets a due date gets the person's default reminder (default-reminders D3).
  if (!opts.restore) changes = [...changes, ...(await defaultReminderChanges(changes))]
  changes = [...changes, ...(await reminderFollowUps(changes))]
  if (!changes.some((c) => Object.keys(c.patch).length > 0)) return
  const rt = await richTextFor(changes)
  const ts = hlcNow()
  await db.transaction('rw', mutationTables(), async () => {
    if (rt) {
      changes = await withNotePairs(rt, changes, ts, device, opts.docAlone === true)
      // The pair adds a projection and a merged document: check them too (e2ee).
      checkEncryptedSize(changes)
    }
    // The author of local edits, read inside the transaction (activity log).
    const actor = ((await db.meta.get('userId'))?.value as string | undefined) ?? ''
    changes = withCompletedBy(changes, actor)
    changes = await withCreatedBy(changes, actor)
    const ops: Op[] = []
    for (const { entity, entityId, patch } of changes) {
      for (const [field, value] of Object.entries(patch)) {
        ops.push({ id: uuid(), entity, entityId, field, value, ts, device })
      }
    }
    await applyOps(ops, { actor, local: true })
    // One pending document per field (design D3): a newer state supersedes the queued one,
    // and its projection in the same batch the queued projection (notes-save-cadence:
    // a push after a pause would otherwise carry every intermediate projection).
    const docOps = ops.filter((o) => isDocField(o.entity, o.field))
    if (docOps.length) {
      const pairs = ops.filter((o) => docOps.some((d) => d.entity === o.entity && d.entityId === o.entityId && DOC_FIELDS[`${d.entity}.${d.field}`] === o.field))
      const superseded = [...docOps, ...pairs]
      const stale = await db.outbox
        .filter((o) => superseded.some((d) => d.entity === o.entity && d.entityId === o.entityId && d.field === o.field))
        .primaryKeys()
      if (stale.length) await db.outbox.bulkDelete(stale)
    }
    await db.outbox.bulkAdd(opts.seal ? ops.map((o): OutboxOp => ({ ...o, seal: true })) : ops)
    await db.meta.put({ key: HLC_META, value: ts })
  })
  const info = { push: opts.push ?? 'now' }
  for (const fn of mutationListeners) fn(info)
}

/**
 * Load the document code when a batch writes a note document, or a plain-text
 * note of a task that already has a document (it must be folded in). Plain
 * notes of plain tasks never load it.
 */
async function richTextFor(changes: Change[]): Promise<RichText | null> {
  const notes = changes.filter((c) => NOTE_ENTITIES.has(c.entity) && ('notes_doc' in c.patch || 'description' in c.patch || hasAppendPatch(c)))
  if (notes.length === 0) return null
  if (notes.some((c) => 'notes_doc' in c.patch || hasAppendPatch(c))) return loadRichText()
  for (const c of notes) {
    const row = (await tableOf(c.entity).get(c.entityId)) as { notes_doc?: string } | undefined
    if (row?.notes_doc) return loadRichText()
  }
  return null
}

/**
 * Keep notes_doc and description a pair in every local batch (design D2/D3):
 * a document write is merged with the stored document (so a remote change that
 * arrived while the editor held an older copy is never undone) and carries its
 * projection; a plain-text write to a task that has a document is folded into it
 * with this batch's clock. Refuses a document over the size cap.
 */
async function withNotePairs(rt: RichText, changes: Change[], ts: number, device: string, docAlone = false): Promise<Change[]> {
  const out: Change[] = []
  for (const c of changes) {
    if (!NOTE_ENTITIES.has(c.entity) || !('notes_doc' in c.patch || 'description' in c.patch || hasAppendPatch(c))) {
      out.push(c)
      continue
    }
    const row = (await tableOf(c.entity).get(c.entityId)) as { notes_doc?: string } | undefined
    const stored = row?.notes_doc ?? ''
    const patch = { ...c.patch }
    const fits = projectionFits(c.entity)
    if (hasAppendPatch(c)) {
      // An append made on this device (an assistant proposal it confirmed) is a
      // direct insertion into the document, never a pending `appends.<id>` op
      // (rule 5): fold it into the stored document now.
      const appends: Record<string, string> = { ...((row as AppendRow | undefined)?.appends ?? {}) }
      const added: string[] = []
      for (const [f, v] of Object.entries(c.patch)) {
        const aid = appendId(f)
        if (aid && typeof v === 'string' && v) {
          appends[aid] = v
          added.push(f)
        }
      }
      const clock = { ...((row as AppendRow | undefined)?._clock ?? {}) }
      for (const f of added) clock[f] = { ts, device }
      const folded = rt.foldAppends(rt, { ...(row as AppendRow | undefined), appends, _clock: clock, notes_doc: (patch.notes_doc as string | undefined) ?? stored }, undefined, docCap(), fits)
      if (folded) {
        // Folded: no op for the new keys. Not folded (the note is full): the
        // append goes as a pending op, so the text is never lost.
        for (const f of added) {
          if (f in folded) delete patch[f]
          delete folded[f]
        }
        Object.assign(patch, folded)
      }
      if (!('notes_doc' in patch)) {
        out.push({ ...c, patch })
        continue
      }
    }
    if ('notes_doc' in patch) {
      const doc = rt.mergeDocs(stored, String(patch.notes_doc ?? ''))
      patch.notes_doc = doc
      if (doc && rt.isReadable(doc)) patch.description = rt.projectDoc(doc)
    } else if (stored && rt.isReadable(stored)) {
      patch.notes_doc = rt.foldText(stored, String(patch.description ?? ''), ts, device)
      patch.description = rt.projectDoc(patch.notes_doc as string)
    }
    // Pending appends are folded before any local write of the pair (rule 5).
    if (typeof patch.notes_doc === 'string' && row) {
      const folded = rt.foldAppends(rt, { ...(row as AppendRow), notes_doc: patch.notes_doc }, patch.notes_doc, docCap(), fits)
      if (folded) Object.assign(patch, folded)
    }
    if (typeof patch.notes_doc === 'string' && patch.notes_doc.length > MAX_DOC_CHARS) throw new DocTooLargeError(patch.notes_doc.length)
    // The projection is an ordinary string field: it must fit the 64 KB value
    // cap, measured in UTF-8 bytes as the server does (note-text-byte-cap), and
    // the plaintext cap on an encrypted account. The document always travels:
    // a republish, or an edit that does not make an oversized note longer
    // (note-followups D3), goes as its document alone; only an edit that grows
    // the note past the cap is refused.
    if (typeof patch.description === 'string' && patch.notes_doc !== undefined && !fits(patch.description)) {
      if (docAlone || !grows(rt, stored, patch.description)) delete patch.description
      else if (!fitsTextValue(patch.description)) throw new DocTooLargeError(textValueBytes(patch.description), MAX_TEXT_VALUE)
      // Otherwise it is over the plaintext cap only: checkEncryptedSize refuses it.
    }
    out.push({ ...c, patch })
  }
  return out
}

/** Whether a note's new projection is longer than the stored document's (note-followups D3). */
function grows(rt: RichText, stored: string, projection: string): boolean {
  if (!stored || !rt.isReadable(stored)) return true
  return textValueBytes(projection) > textValueBytes(rt.projectDoc(stored))
}

/**
 * Bring a note's document up to date when it is opened (design D2 and Migration
 * Plan): a legacy note (no document) becomes one built from description, a
 * newer plain-text write is folded in, an unpaired projection is refreshed. The
 * fold is deterministic, so devices doing this concurrently converge. Returns
 * true when something was written.
 */
export async function foldNote(entityOrTaskId: string, id?: string): Promise<boolean> {
  // foldNote(taskId) is the task form; foldNote(entity, id) works for any note entity (project-notes).
  const entity = (id === undefined ? 'task' : entityOrTaskId) as Entity
  const entityId = id ?? entityOrTaskId
  if (!NOTE_ENTITIES.has(entity)) return false
  const rt = await loadRichText()
  const row = (await tableOf(entity).get(entityId)) as Pick<Task, 'notes_doc' | 'description' | '_clock' | 'deleted_at'> | undefined
  if (!row || row.deleted_at) return false
  if (!row.notes_doc) {
    if (!row.description) return false
    const c = row._clock?.description ?? { ts: 0, device: '' }
    const doc = rt.foldBack('', row)
    if (doc.length > MAX_DOC_CHARS) return false
    hlcSeed(c.ts)
    await mutate(entity, entityId, { notes_doc: doc })
    return true
  }
  const patch = reconcileNote(rt, row, undefined, projectionFits(entity))
  if (!patch) return false
  hlcSeed(Math.max(row._clock?.description?.ts ?? 0, row._clock?.notes_doc?.ts ?? 0))
  await mutate(entity, entityId, patch)
  return true
}


/**
 * Relative reminders follow their task's due time (OpenSpec change `reminders`,
 * design D2): every change that sets a task's `due` (an edit, a reschedule, a
 * recurring series rolling forward or skipping) carries a new `fire_at` for each
 * live relative reminder of that task. They join the same batch, so they share the
 * due op's HLC timestamp and device and last-writer-wins picks the due date and the
 * firing times from the same edit. `fire_at` is always written, even when unchanged,
 * for that reason; a firing that moved also clears delivered/dismissed state.
 * Deadline reminders (OpenSpec change `deadlines`, design D5) follow `deadline`
 * the same way and ignore `due`. A subtask without the date of its own counts from
 * the nearest task above with it (subtask-reminders-follow-parent), so a change to a
 * task's date moves the reminders of the subtasks below it that have none, and a
 * subtask moved under another parent follows its new one.
 */
async function reminderFollowUps(changes: Change[]): Promise<Change[]> {
  const overlay = new Map<string, Record<string, unknown>>()
  for (const c of changes) if (c.entity === 'task') overlay.set(c.entityId, { ...overlay.get(c.entityId), ...c.patch })
  const touched = changes.filter((c) => c.entity === 'task' && ('due' in c.patch || 'deadline' in c.patch || 'parent_id' in c.patch))
  if (!touched.length) return []
  const reader: TaskReader = {
    task: async (id) => {
      const row = await db.tasks.get(id)
      const p = overlay.get(id)
      if (!row && !p) return undefined
      return { ...(row ?? { id, parent_id: null, due: null, deadline: null }), ...p, id } as Task
    },
    children: async (id) => {
      const out = new Map<string, Task>()
      for (const row of await db.tasks.where('parent_id').equals(id).toArray()) {
        const t = { ...row, ...overlay.get(row.id) } as Task
        if (t.parent_id === id && !t.deleted_at) out.set(t.id, t)
      }
      for (const [oid, p] of overlay) {
        if (p.parent_id !== id || out.has(oid)) continue
        const t = await reader.task(oid)
        if (t && !t.deleted_at) out.set(oid, t)
      }
      return [...out.values()]
    },
  }
  const roots: Root[] = []
  for (const { entityId, patch } of touched) {
    const task = await reader.task(entityId)
    for (const kind of ['relative', 'deadline'] as const) {
      // Its own date changed, or it moved under another parent while it has none.
      if ((kind === 'relative' ? 'due' : 'deadline') in patch || ('parent_id' in patch && task && !hasOwnDate(task, kind))) roots.push({ id: entityId, kind })
    }
  }
  // A reminder whose firing time the batch already writes (a default reminder
  // switching kind, default-reminders D5) keeps that value.
  const written = new Set(changes.filter((c) => c.entity === 'reminder' && 'fire_at' in c.patch).map((c) => c.entityId))
  const out: Change[] = []
  for (const { reminder: r, fireAt, offset } of await followerFirings(roots, reader)) {
    if (written.has(r.id)) continue
    const p: Record<string, unknown> = { fire_at: fireAt, ...(offset !== undefined ? { offset_minutes: offset } : {}) }
    if (fireAt !== r.fire_at) {
      if (r.delivered_at !== null) p.delivered_at = null
      if (r.dismissed_at !== null) p.dismissed_at = null
    }
    out.push({ entity: 'reminder', entityId: r.id, patch: p })
  }
  return out
}

/** A content value too long to fit the server's value limit once encrypted (OpenSpec e2ee, design D3). */
export class PlaintextTooLongError extends Error {
  constructor(public entity: Entity, public entityId: string, public field: string) {
    super(t('{field, select, title {This title} name {This name} other {This text}} is too long to encrypt (at most {max, number} bytes). Shorten it and try again.', { field, max: MAX_PLAINTEXT_BYTES }))
  }
}

/** Refuse, before any op exists, content an encrypted account could not upload. */
function checkEncryptedSize(changes: Change[]): void {
  if (!encryptionSnapshot().enabled) return
  for (const { entity, entityId, patch } of changes) {
    for (const [field, value] of Object.entries(patch)) {
      // A note document (ASCII envelope) has its own, larger cap: its ciphertext
      // must fit MaxDocBytes (collaborative-rich-text).
      if (typeof value === 'string' && isDocField(entity, field) && isContentField(entity, field)) {
        if (value.length > MAX_DOC_CHARS_ENCRYPTED) throw new DocTooLargeError(value.length, MAX_DOC_CHARS_ENCRYPTED)
        continue
      }
      if (typeof value === 'string' && value.length > MAX_PLAINTEXT_BYTES / 4 && isContentField(entity, field) && byteLength(value) > MAX_PLAINTEXT_BYTES) {
        throw new PlaintextTooLongError(entity, entityId, field)
      }
    }
  }
}

/** Record field changes for one entity: apply locally and enqueue for the server. */
export async function mutate(entity: Entity, entityId: string, patch: Record<string, unknown>, opts?: MutateOptions): Promise<void> {
  await mutateMany([{ entity, entityId, patch }], opts)
}

/** Every non-deleted project; the tree helpers take the whole set so cycles are handled. */
async function liveProjects(): Promise<Project[]> {
  return db.projects.filter((p) => !p.deleted_at).toArray()
}

/** A position after every live sibling under `parentId` (excluding `id` itself). */
function lastAmongProjectSiblings(all: Project[], id: string, parentId: string | null): number {
  let position = Date.now()
  for (const p of all) {
    if (p.id !== id && p.parent_id === parentId && p.position >= position) position = p.position + 1
  }
  return position
}

/** A new project goes last at the top level, or last under `parent_id` when given. */
export async function createProject(input: { name: string; color?: string; icon?: string | null; parent_id?: string | null }): Promise<string> {
  const { id, change } = await planProject(input)
  await mutate('project', id, change.patch)
  return id
}

/** createProject's write, for a batch (a plan from a note, note-to-plan); `workspaceId` places a top-level one. */
export async function planProject(input: { name: string; color?: string; icon?: string | null; parent_id?: string | null; description?: string; workspaceId?: string | null }): Promise<{ id: string; change: Change }> {
  const id = uuid()
  const all = await liveProjects()
  const parent = input.parent_id ? all.find((p) => p.id === input.parent_id) : undefined
  const parentId = parent && !parent.archived ? parent.id : null
  const patch = {
    name: input.name.trim(), color: input.color ?? pickColor(), position: lastAmongProjectSiblings(all, id, parentId),
    archived: false, parent_id: parentId, created_at: Date.now(), deleted_at: null,
    ...(input.icon ? { icon: input.icon } : {}),
    ...(input.description ? { description: input.description } : {}),
    // A top-level project starts in the current workspace; a sub-project follows its parent (workspaces).
    ...(parentId ? {} : input.workspaceId !== undefined ? { workspace_id: input.workspaceId } : await workspaceFields()),
  }
  return { id, change: { entity: 'project', entityId: id, patch } }
}

/**
 * Re-parent a project (null = top level). Refuses the project itself, any of its
 * descendants and an archived or deleted parent; the REST API enforces the cycle
 * rule too. The project is placed last among its new siblings. Two ops, so a
 * concurrent move on another device resolves field by field (design D2).
 */
export async function moveProject(id: string, parentId: string | null): Promise<void> {
  const project = await db.projects.get(id)
  if (!project || project.deleted_at) throw new Error(LOCAL_ERRORS.projectNotFound)
  if (parentId === project.parent_id) return
  const all = await liveProjects()
  if (parentId !== null) {
    if (parentId === id) throw new Error(t('a project cannot be its own parent'))
    const parent = all.find((p) => p.id === parentId)
    if (!parent || parent.archived) throw new Error(LOCAL_ERRORS.parentProjectNotFound)
    if (isDescendant(parentId, id, all)) throw new Error(t('parent cannot be a descendant of the project'))
  }
  // It stays in the workspace it is in when it becomes a top-level project (issue 544).
  const ws = await keepProjectWorkspace(id)
  await mutate('project', id, { parent_id: parentId, position: lastAmongProjectSiblings(all, id, parentId), ...(ws === undefined ? {} : { workspace_id: ws }) })
}

/** Archiving cascades to every descendant, one op each (design D3); unarchive does not cascade. */
export async function archiveProject(id: string): Promise<void> {
  const all = await liveProjects()
  const changes: Change[] = [{ entity: 'project', entityId: id, patch: { archived: true } }]
  for (const d of descendants(id, all)) {
    const p = all.find((x) => x.id === d)
    if (p && !p.archived) changes.push({ entity: 'project', entityId: d, patch: { archived: true } })
  }
  await mutateMany(changes)
}

export type NewTaskInput = {
  title: string; description?: string; project_id?: string | null; parent_id?: string | null; due?: Task['due']; priority?: Task['priority']; labels?: string[]
  estimate_minutes?: number | null
  /** Minutes already spent (quick add `30m/2h`): one closed time entry ending at creation (time-tracking D10). */
  spent_minutes?: number | null
  deadline?: string | null
  /** "someday" or a date (someday-and-evening); only sent when set. */
  start?: string | null
  /** "HH:MM" a dated start begins at (start-time); only sent with a dated `start`. */
  start_time?: string | null
  evening?: boolean
  /** Draw from `start` to `due` (multi-day-tasks); only sent when set. */
  span?: boolean
  /** Morning or Afternoon (day-parts); only sent when set. Evening is `evening`. */
  day_part?: 'morning' | 'afternoon' | null
  /** Deep, Medium or Low (task-energy); only sent when set. */
  energy?: 'deep' | 'medium' | 'low' | 'minimal' | null
  /** A time sector such as "2026-W45" (time-sectors); only sent when set. */
  sector?: string | null
  /** A recurrence rule (any spelling the grammar accepts; stored canonical). Throws when invalid. */
  recurrence?: string | null
  /** Assignee account id (task-assignment); only sent when set. */
  assignee_id?: string | null
  /** Section of `project_id` (board-view); only sent when set. */
  section_id?: string | null
  /** Where the task came from (task-origin); only sent when set. */
  origin?: Origin | null
  /** Where the task happens (task-locations); only sent when set. */
  location?: TaskLocation | null
  /**
   * Reminders typed in quick add (quick-add-recurrence D3), resolved against the
   * task's final due and written in the same batch as the task.
   */
  reminders?: ReminderPhrase[]
  /** URLs typed in quick add (quick-add-links D2): link attachments written in the same batch as the task. */
  links?: string[]
  /** Someone of People named with `&name` (people-in-quick-add D2): an "about" link written in the same batch as the task. */
  person_id?: string
  /** Someone the task waits on, taken from the add bar's suggestions (bottom-bar D4): written with today as the day it started. */
  waiting_on?: string
  /** Files pasted into quick add (quick-add-files D1): attachments written in the same batch as the task. */
  files?: File[]
  /**
   * Created already done (today-closed-list D6, Log a win): `completed_at` is now and
   * `completed_by` the signed-in account, in the creating batch.
   */
  completed?: boolean
  /**
   * Where a top-level task lands in its manual list (add-position D2): 'top' above every
   * task, 'bottom' (the default) appended. Subtasks always append.
   */
  placement?: Placement
  /** The calendar event the task follows and the event's start (event-linked-tasks D2); only sent when set. */
  event_link?: string | null
  event_at?: string | null
}

/** Where a new task lands in its manual list (add-position). */
export type Placement = 'top' | 'bottom'

/** The ops of a new task without writing them, for a batch with other changes (a shared file's attachments). */
export async function planTask(input: NewTaskInput, position?: number, id = uuid()): Promise<{ id: string; change: Change }> {
  const now = Date.now()
  const at = position ?? (input.placement === 'top' && !input.parent_id ? (await topTaskPositions(1))[0] : await nextTaskPosition(now))
  let due = input.due ?? null
  const extra: Record<string, unknown> = {}
  if (input.recurrence) {
    // Only recurring tasks carry the field, so plain tasks keep their op footprint.
    const parsed = parseRule(input.recurrence)
    if (!parsed.ok) throw new Error(`invalid recurrence: ${parsed.error}`)
    if (!due) due = { date: firstOccurrence(parsed.rule, logicalToday()) }
    // The form a 1.0 client reads when one means the same thing (recurrence-1-0-compatible).
    extra.recurrence = compatibleRule(parsed.canonical, due.date)
  }
  if (input.assignee_id) extra.assignee_id = input.assignee_id
  // Only tasks created in a section carry the field (board-view).
  if (input.section_id) extra.section_id = input.section_id
  // Only tasks created with a deadline carry the field (deadlines).
  if (input.deadline) extra.deadline = input.deadline
  // Only parked, deferred or evening tasks carry these (someday-and-evening).
  if (input.start) extra.start = input.start
  if (input.start && input.start !== 'someday' && input.start_time) extra.start_time = input.start_time
  // Only spans carry the flag (multi-day-tasks).
  if (input.span) extra.span = true
  if (input.evening) extra.evening = true
  else if (input.day_part) extra.day_part = input.day_part
  // Only tasks created with an energy carry the field (task-energy).
  if (input.energy) extra.energy = input.energy
  // Only tasks created with a time sector carry the field (time-sectors).
  if (input.sector) extra.sector = input.sector
  // Only captured, mailed or imported tasks carry the field (task-origin).
  if (input.origin) extra.origin = input.origin
  if (input.location) extra.location = input.location
  // Waiting on someone from the add bar (bottom-bar D4), as waitingOnUndoable writes it; the bar cuts the name to WAITING_NAME_MAX.
  if (input.waiting_on?.trim()) Object.assign(extra, { waiting_on: input.waiting_on.trim(), waiting_since: logicalToday() })
  if (input.event_link && input.event_at) Object.assign(extra, { event_link: input.event_link, event_at: input.event_at })
  // A task without a project or parent lands in the current workspace's Inbox (workspaces).
  if (!input.project_id && !input.parent_id) Object.assign(extra, await workspaceFields())
  // The fields' default values where the task lands (field-defaults D1); fields.ts imports this module.
  const defaults = input.project_id ? await (await import('./fields')).defaultValues(input.project_id) : null
  if (defaults) extra.fields = defaults
  return { id, change: { entity: 'task', entityId: id, patch: {
    title: input.title.trim(), description: input.description ?? '', project_id: input.project_id ?? null, parent_id: input.parent_id ?? null,
    priority: input.priority ?? 4, due, labels: input.labels ?? [], position: at, created_at: now,
    completed_at: input.completed ? now : null, deleted_at: null, estimate_minutes: input.estimate_minutes ?? null, ...extra,
  } } }
}

/** The reminder ops for phrases typed in quick add, resolved against the task's due (quick-add-recurrence D3). */
export function planReminders(taskId: string, due: Task['due'], phrases: readonly ReminderPhrase[] | undefined, now = new Date()): Change[] {
  const hhmm = hhmmOf(now)
  return (phrases ?? []).map((phrase) => {
    const r = resolveReminder(phrase, due, todayISO(now), hhmm)
    const relative = r.kind === 'relative'
    return { entity: 'reminder', entityId: uuid(), patch: {
      task_id: taskId, kind: r.kind, offset_minutes: relative ? r.offsetMinutes : null,
      // A time of day typed for a dated task stays that time (reminder-keeps-time D1).
      ...(relative && phrase.kind === 'moment' ? { at_time: phrase.time } : {}),
      fire_at: relative ? relativeFireAt(due, r.offsetMinutes) : dueToInstant({ date: r.date, time: r.time }),
      delivered_at: null, dismissed_at: null, created_at: now.getTime(), deleted_at: null,
    } } satisfies Change
  })
}

/** A planned task with what quick add asked for alongside it: its reminders, the time already spent, its links and the person it is about. */
export async function planCompanions(input: NewTaskInput, planned: { id: string; change: Change }, now: Date): Promise<Change[]> {
  const { id, change } = planned
  const changes: Change[] = [change, ...planReminders(id, (change.patch as { due: Task['due'] }).due, input.reminders, now)]
  // Time already spent (quick add `30m/2h`, time-tracking D10): one closed entry ending now.
  const me = input.spent_minutes || input.links?.length ? await currentUserId() : null
  // Links typed in the line (quick-add-links D2): link attachments, not the origin again.
  changes.push(...linkChanges(id, input.links, me, { origin: input.origin?.url, now: now.getTime(), id: uuid }))
  if (input.person_id) changes.push(linkChange(input.person_id, id, 'about', '', now.getTime()))
  if (me && input.spent_minutes) {
    const end = now.getTime()
    changes.push({ entity: 'time_entry', entityId: uuid(), patch: {
      task_id: id, user_id: me, started_at: end - input.spent_minutes * 60000, ended_at: end, device_id: await getDeviceId(), note: '', created_at: end, deleted_at: null,
    } })
  }
  return changes
}

/** Creates a task; `id` is the caller's when it chose one (a shell's quick-add reply, android-quick-add-notification D4). */
export async function createTask(input: NewTaskInput, now = new Date(), id?: string): Promise<string> {
  const planned = await planTask(input, undefined, id)
  // One batch: the task never syncs without its reminders, its time entry and its files.
  const changes = await planCompanions(input, planned, now)
  // attachments.ts imports this module: loaded only for pasted files (quick-add-files D1).
  if (input.files?.length) await (await import('./attachments')).withFiles([planned.id], [input], changes, mutateMany)
  else await mutateMany(changes)
  return planned.id
}

/**
 * The changes of several new tasks in their given order (paste-to-tasks D3, D4): each
 * with its quick-add reminders and time entry, positions increasing in input order
 * (at the top as one block, or appended). Nothing is written.
 */
export async function planNewTasks(inputs: readonly NewTaskInput[], placement: Placement = 'bottom', now = new Date()): Promise<{ ids: string[]; changes: Change[] }> {
  const planned = await planTasks(inputs, placement)
  const changes: Change[] = []
  for (const [i, p] of planned.entries()) changes.push(...(await planCompanions(inputs[i], p, now)))
  return { ids: planned.map((p) => p.id), changes }
}

/**
 * Creates several tasks as one batch (a pasted list, paste-to-tasks D3): applied
 * locally first and uploaded together; a title too long to encrypt refuses the whole
 * batch before any op exists. Returns the new ids in input order.
 * @internal
 */
export async function createTasks(inputs: readonly NewTaskInput[], placement: Placement = 'bottom', now = new Date()): Promise<string[]> {
  const { ids, changes } = await planNewTasks(inputs, placement, now)
  if (ids.length) await mutateMany(changes)
  return ids
}

/**
 * New tasks are appended at the end of their list (manual-ordering): the creation
 * time, unless some task was moved past it (a move to the bottom writes last + GAP),
 * then just past the largest position anywhere. One indexed read.
 */
async function nextTaskPosition(now: number): Promise<number> {
  const last = await db.tasks.orderBy('position').last()
  const top = last && Number.isFinite(last.position) ? last.position : -Infinity
  let position = top >= now ? top + GAP : now
  // Two tasks created at once (a paste of several lines, a quick double Enter) both
  // read the table before either is written: the second goes just past the first.
  // Only a position handed out moments ago and not yet in the table counts.
  const issued = issuedPositions.get(db)
  if (issued !== undefined && issued > top && position <= issued && issued - position < GAP) position = issued + 1
  return remember(position)
}

/**
 * Positions above every task (add-position D2): one indexed read of the smallest
 * position, then a block of `count` increasing positions ending at smallest − GAP, so
 * several tasks planned together keep their reading order at the top. The smallest
 * position anywhere is below every task of every list, so the block is first in
 * whichever manual list (project, section, column, Inbox) the tasks land in.
 */
export async function topTaskPositions(count: number): Promise<number[]> {
  const first = await db.tasks.orderBy('position').first()
  const low = first && Number.isFinite(first.position) ? first.position : Date.now()
  let end = low - GAP
  // Two adds at the top in quick succession both read the table before either is
  // written: the later one goes above the earlier, as if the first had been stored.
  const issued = issuedTopPositions.get(db)
  if (issued !== undefined && issued < low && end >= issued) end = issued - GAP
  const positions = Array.from({ length: count }, (_, i) => end - (count - 1 - i) * GAP)
  if (positions.length > 0) issuedTopPositions.set(db, positions[0])
  return positions
}

/** Plans several new tasks as one block in their given order (a pasted list), at the top or appended. */
export async function planTasks(inputs: readonly NewTaskInput[], placement: Placement = 'bottom'): Promise<{ id: string; change: Change }[]> {
  const top = placement === 'top' ? await topTaskPositions(inputs.length) : []
  const out: { id: string; change: Change }[] = []
  for (const [i, input] of inputs.entries()) out.push(await planTask({ ...input, placement: 'bottom' }, input.parent_id ? undefined : top[i]))
  return out
}

/** The smallest position handed out at the top per database, not yet necessarily written. */
const issuedTopPositions = new WeakMap<object, number>()

/** The last position handed out per database, not yet necessarily written. */
const issuedPositions = new WeakMap<object, number>()
function remember(position: number): number {
  issuedPositions.set(db, position)
  return position
}

/**
 * A new subtask lives in its parent's project, with default priority and no due date
 * unless its line set them (subtask-line-tokens D4): a title, or what the line understood.
 */
export async function createSubtask(parentId: string, input: string | NewTaskInput): Promise<string> {
  const parent = await db.tasks.get(parentId)
  if (!parent || parent.deleted_at) throw new Error(LOCAL_ERRORS.parentTaskNotFound)
  return createTask({ ...(typeof input === 'string' ? { title: input } : input), project_id: parent.project_id, parent_id: parentId })
}

/** Every non-deleted task; the tree helpers take the whole set so cycles are handled. */
async function liveTasks(): Promise<Task[]> {
  return db.tasks.filter((task) => !task.deleted_at).toArray()
}

/**
 * Re-parent a task. Refuses the task itself, any of its descendants and a parent in
 * another project; the REST API enforces the same rules. The task is placed last
 * among its new siblings. One op per changed field, so the move converges by LWW.
 */
/**
 * The change that makes a task a subtask of `parentId` (null: top level), last among its new
 * siblings; null when it is already there. Throws for a parent that is the task, one of its
 * descendants or in another project.
 */
export async function planTaskParent(id: string, parentId: string | null): Promise<Change | null> {
  const task = await db.tasks.get(id)
  if (!task || task.deleted_at) throw new Error(LOCAL_ERRORS.taskNotFound)
  if (parentId === (task.parent_id ?? null)) return null
  const all = await liveTasks()
  if (parentId !== null) {
    if (parentId === id) throw new Error(t('a task cannot be its own parent'))
    const parent = all.find((tk) => tk.id === parentId)
    if (!parent) throw new Error(LOCAL_ERRORS.parentTaskNotFound)
    if (parent.project_id !== task.project_id) throw new Error(t('parent must be in the same project'))
    if (isDescendant(parentId, id, all)) throw new Error(t('parent cannot be a descendant of the task'))
  }
  let position = Date.now()
  for (const item of all) {
    if (item.id !== id && item.parent_id === parentId && item.project_id === task.project_id && item.position >= position) position = item.position + 1
  }
  return { entity: 'task', entityId: id, patch: { parent_id: parentId, position } }
}

/**
 * Fields a cross-scope copy carries over (project-sharing); ids, tree links and
 * tombstones are new. `section_id` is deliberately absent: every copy lands in a
 * different project, and changing a task's project clears its section (board-view).
 */
// blocked_by stays behind: blockers live in one sharing scope (task-dependencies D5).
const COPY_FIELDS = ['title', 'description', 'notes_doc', 'priority', 'due', 'labels', 'estimate_minutes', 'deadline', 'start', 'evening', 'span', 'day_part', 'energy', 'sector', 'recurrence', 'series_id', 'assignee_id', 'co_assignees', 'completed_at', 'completed_by', 'position', 'created_at', 'created_by', 'origin'] as const

/**
 * Copy tasks into `projectId` under new ids, keeping parent links between copied
 * tasks (a parent that is not copied becomes null). Returns the changes and the
 * old → new id map. The originals are untouched; callers tombstone them.
 */
function copyTasks(
  tasks: Task[], projectId: string | null, assignable: Set<string>, overrides: Record<string, Partial<Task>> = {},
): { changes: Change[]; ids: Map<string, string> } {
  const ids = new Map(tasks.map((task) => [task.id, uuid()]))
  const changes: Change[] = []
  for (const tk of tasks) {
    const patch: Record<string, unknown> = {}
    for (const f of COPY_FIELDS) patch[f] = tk[f]
    Object.assign(patch, overrides[tk.id] ?? {})
    // task-assignment: the copy keeps its assignee only when that person may be
    // assigned in the destination; the server would refuse it otherwise.
    // An unassigned copy needs no op (null is the default; rows synced before the
    // field existed hold undefined, which must never be sent).
    // A copy carries the note's document only when there is one (collaborative-rich-text).
    if (typeof patch.notes_doc !== 'string' || !patch.notes_doc) delete patch.notes_doc
    // The copy keeps its part of the day (day-parts); none needs no op.
    if (typeof patch.day_part !== 'string') delete patch.day_part
    // And its energy (task-energy); none needs no op.
    if (typeof patch.energy !== 'string' || !patch.energy) delete patch.energy
    // And its time sector (time-sectors); none needs no op.
    if (typeof patch.sector !== 'string' || !patch.sector) delete patch.sector
    // The copy keeps where the task came from (task-origin); none needs no op.
    if (!patch.origin || typeof patch.origin !== 'object') delete patch.origin
    // Custom field values travel with the copy (custom-fields), one op each.
    if (tk.fields && Object.keys(tk.fields).length) patch.fields = { ...tk.fields }
    // The copy keeps who completed it (completed-date-filters D5); unknown stays null.
    if (patch.completed_at === null || patch.completed_at === undefined) delete patch.completed_by
    else patch.completed_by = patch.completed_by ?? null
    // And who created it (task-created-by D4); unknown stays null, never the mover.
    patch.created_by = patch.created_by ?? null
    if (typeof patch.assignee_id !== 'string') delete patch.assignee_id
    else if (!assignable.has(patch.assignee_id)) patch.assignee_id = null
    // The co-assignees who can be assigned in the new project stay (multiple-assignees).
    if (Array.isArray(patch.co_assignees)) patch.co_assignees = (patch.co_assignees as string[]).filter((id) => assignable.has(id))
    else delete patch.co_assignees
    patch.project_id = projectId
    patch.parent_id = (tk.parent_id && ids.get(tk.parent_id)) ?? null
    patch.deleted_at = null
    changes.push({ entity: 'task', entityId: ids.get(tk.id) as string, patch, copyOf: tk.id })
  }
  return { changes, ids }
}

/**
 * Move a task (with its subtree) into a project of another sharing scope: who can
 * see an existing task never changes, so the server refuses that `project_id`
 * (reason `scope_change`). The move is a copy in the destination plus a tombstone
 * on every original, in one batch, so it works offline and converges by LWW.
 * Returns the id of the copy.
 */
export async function moveTaskAcrossScopes(id: string, patch: Partial<Omit<Task, 'id' | '_clock'>>, opts?: MutateOptions): Promise<string> {
  const task = await db.tasks.get(id)
  if (!task || task.deleted_at) throw new Error(LOCAL_ERRORS.taskNotFound)
  const assignable = assignableIn(patch.project_id ?? null, await membershipMap(), await currentUserId())
  const plan = planProjectChange(task, await liveTasks(), patch, { assignable }, Date.now(), await keepWorkspaceFor())
  await mutateMany(plan.changes, opts)
  return plan.id
}

/**
 * The changes of a project change (bulk-edit D4, shared by updateTask and bulk
 * moves). Same scope: the subtree follows, the task leaves a parent that stays
 * behind, and sections are cleared unless the patch picked one. Another scope
 * (`cross` set): copies in the destination plus tombstones on the originals.
 * Returns the task's id afterwards (the copy's id across scopes).
 */
export function planProjectChange(task: Task, all: Task[], patch: Partial<Omit<Task, 'id' | '_clock'>>, cross?: { assignable: Set<string> }, now = Date.now(), keep?: KeepWorkspace): { changes: Change[]; id: string } {
  const id = task.id
  // Leaving its project for the Inbox, a task keeps the workspace it was in (#508).
  if (keep && !patch.project_id && task.project_id && !('workspace_id' in patch)) {
    const ws = keep(task)
    if (ws !== undefined && ws !== (task.workspace_id ?? null)) patch = { ...patch, workspace_id: ws }
  }
  if (cross) {
    const subtree = [task, ...[...descendants(id, all)].map((d) => all.find((tk) => tk.id === d)).filter((item): item is Task => !!item)]
    const { project_id: projectId = null, parent_id: _parent, ...rest } = patch
    const { changes, ids } = copyTasks(subtree, projectId, cross.assignable, { [id]: { ...rest, position: now } })
    for (const tVar of subtree) changes.push({ entity: 'task', entityId: tVar.id, patch: { deleted_at: now } })
    return { changes, id: ids.get(id) as string }
  }
  const next = { ...patch }
  if (task.parent_id) {
    const parent = all.find((tVar) => tVar.id === task.parent_id)
    if (!parent || parent.project_id !== patch.project_id) next.parent_id = null
  }
  // A section belongs to one project: a project change clears it in the same
  // batch (board-view), unless the caller picked a section of the new project.
  if (!('section_id' in patch) && task.section_id) next.section_id = null
  const changes: Change[] = [{ entity: 'task', entityId: id, patch: next }]
  for (const d of descendants(id, all)) {
    const tVar = all.find((x) => x.id === d)
    if (tVar && tVar.project_id !== patch.project_id) {
      changes.push({ entity: 'task', entityId: d, patch: tVar.section_id ? { project_id: patch.project_id, section_id: null } : { project_id: patch.project_id } })
    }
  }
  return { changes, id }
}

/**
 * Edit fields and return the task's id afterwards. Changing `project_id` moves the
 * whole subtree (one op per descendant) and detaches the task from a parent that
 * stays behind, so a subtask is always in its parent's project. A move into another
 * sharing scope becomes copy + tombstone and returns the copy's id.
 */
/** A start that is no longer a date drops its time in the same batch (start-time D1). */
export function withStartTime<P extends Partial<Task>>(task: Pick<Task, 'start_time'> | undefined, patch: P): P {
  if ('start' in patch && (!patch.start || patch.start === 'someday') && !('start_time' in patch) && task?.start_time) return { ...patch, start_time: null }
  return patch
}

/** What else a patch writes on its task: un-parking on a date, ending a repetition with no date. */
function fullPatch(task: Task | undefined, patch: Partial<Omit<Task, 'id' | '_clock'>>): Partial<Omit<Task, 'id' | '_clock'>> {
  // Scheduling a parked task un-parks it in the same batch (someday-and-evening D3).
  if (!('start' in patch) && patch.due && task?.start === 'someday') patch = { ...patch, start: null }
  patch = withStartTime(task, patch)
  // A recurrence rule needs a due date; clearing the date ends the repetition.
  if (patch.due === null && !('recurrence' in patch) && task?.recurrence) patch = { ...patch, recurrence: null }
  return patch
}

/** Whether the next edit of task `id` splits the series (This and following, series-split D6). */
export function editRedirected(id: string): boolean {
  return redirect?.id === id
}

/** Whether Also past ones is chosen for the series `id` (series-past-edits). */
export function pastScopeActive(id: string): boolean {
  return pastScope?.id === id
}

/**
 * The changes updateTask writes for a patch that neither moves the task to another project nor
 * takes the panel's scope: the task, and for a series the open records still holding the previous
 * value (series-exceptions D6). Null for a task that is not there.
 */
export async function planTaskEdit(id: string, patch: Partial<Omit<Task, 'id' | '_clock'>>): Promise<Change[] | null> {
  const task = await db.tasks.get(id)
  if (!task) return null
  const full = fullPatch(task, patch)
  return [{ entity: 'task', entityId: id, patch: full }, ...(await carried(task, full))]
}

export async function updateTask(id: string, patch: Partial<Omit<Task, 'id' | '_clock'>>, opts?: MutateOptions): Promise<string> {
  const redirect = takeRedirect(id)
  if (redirect) return (await redirect(patch)) ?? id
  patch = fullPatch(await db.tasks.get(id), patch)
  if ('project_id' in patch) {
    const task = await db.tasks.get(id)
    if (task && patch.project_id !== task.project_id) {
      const memberships = await membershipMap()
      if (scopeOf(task.project_id, memberships) !== scopeOf(patch.project_id, memberships)) {
        return moveTaskAcrossScopes(id, patch, opts)
      }
      await commitEdit(task, patch, [...planProjectChange(task, await liveTasks(), patch, undefined, Date.now(), await keepWorkspaceFor()).changes, ...(await carried(task, patch))], opts)
      return id
    }
  }
  const task = await db.tasks.get(id)
  await commitEdit(task, patch, [{ entity: 'task', entityId: id, patch }, ...(task ? await carried(task, patch) : [])], opts)
  return id
}

/** The panel's "Also past ones" for one series (series-all-scope D4): its edits also reach the past, with an Undo reported to `committed`. */
export interface PastScope { id: string; committed: (label: string, entryId: string) => void }
let pastScope: PastScope | null = null
resettable('pastScope', () => { pastScope = null })

/** Choose Also past ones for the series `next.id` (null: Only future ones). */
export function setPastScope(next: PastScope | null): void {
  pastScope = next
}

/** Write an edit of `task`; under Also past ones with its past writes, as one undoable batch. */
async function commitEdit(task: Task | undefined, patch: Record<string, unknown>, changes: Change[], opts?: MutateOptions): Promise<void> {
  const past = task && pastScope?.id === task.id ? pastScope : null
  if (past && task) {
    const { commitWithPast } = await import('./seriesPastActions')
    if (await commitWithPast(task, patch, changes, past.committed)) return
  }
  await mutateMany(changes, opts)
}

/** Save a note (the note editor); a series' note under Also past ones also reaches the past records that held its previous text (D3). */
export async function saveNote(entity: Entity, id: string, patch: Record<string, unknown>, opts: MutateOptions = {}): Promise<void> {
  const before = entity === 'task' && pastScope?.id === id ? await db.tasks.get(id) : undefined
  await mutate(entity, id, patch, opts)
  if (before) await (await import('./seriesPastActions')).carryNotePast(before)
}

type EditRedirect = (patch: Record<string, unknown>) => Promise<string | null>
let redirect: { id: string; run: EditRedirect } | null = null
resettable('editRedirect', () => { redirect = null })

/**
 * Send the next edit of task `id` (updateTask, setRecurrence) to `run` instead,
 * once: the first edit under the panel's This and following splits the series
 * (series-split D6). Returns the clean-up that drops it unused.
 */
export function redirectNextEdit(id: string, run: EditRedirect): () => void {
  const mine = { id, run }
  redirect = mine
  return () => { if (redirect === mine) redirect = null }
}

function takeRedirect(id: string): EditRedirect | null {
  if (redirect?.id !== id) return null
  const { run } = redirect
  redirect = null
  return run
}

/**
 * An All-occurrences edit of a series carries to its open records that still hold
 * the series' previous value (series-exceptions D6), in the same batch.
 */
async function carried(task: Task, patch: Record<string, unknown>): Promise<Change[]> {
  if (!task.recurrence) return []
  const { planCarry } = await import('./seriesPlan')
  return planCarry(task, patch, await db.tasks.filter((tk) => tk.series_id === task.id).toArray())
}

/**
 * Park a task in Someday (someday-and-evening D3): one batch that sets the start,
 * clears the due date (which ends a recurrence) and the evening flag.
 */
export async function parkTask(id: string): Promise<void> {
  const task = await db.tasks.get(id)
  const patch: Partial<Task> = { start: 'someday' }
  if (task?.due) patch.due = null
  if (task?.evening) patch.evening = false
  await updateTask(id, patch)
}

/** Return a parked task to the active list, without a date. */
export async function unparkTask(id: string): Promise<void> {
  await updateTask(id, { start: null })
}

/**
 * Completing a parent completes every open descendant in one batch; reopening touches
 * only the task. A task with a recurrence rule rolls forward instead (completeTask).
 */
export async function setTaskCompleted(id: string, completed: boolean): Promise<void> {
  if (!completed) {
    // Reopening an occurrence record leaves series_id, so it becomes a standalone
    // open task; reopening an ended series keeps its rule (design D6).
    // Reopening a request writes open in the same batch (desk-forms D2).
    // A skipped occurrence comes back open, no longer skipped.
    const task = await db.tasks.get(id)
    await mutate('task', id, { completed_at: null, ...(isRequest(task) ? { request_status: 'open' } : {}), ...(task?.skipped ? { skipped: false } : {}) })
    return
  }
  // An overdue habit's completion is its check-in for today (#3564), as in completeUndoable.
  const task = await db.tasks.get(id)
  if (task?.habit && !task.completed_at) {
    const { isOverdueToday, planOverdueCheckIn } = await import('./habitActions')
    const now = Date.now()
    const today = logicalToday()
    const overdue = isOverdueToday(task, today) ? planOverdueCheckIn(task, await lineageRows(id), false, now, today) : null
    if (overdue) return void await mutateMany([...overdue, ...await trackingStops(id, now)])
  }
  await completeTask(id)
}

async function completePlain(id: string, now: number, stops: Change[]): Promise<void> {
  const changes = planCompletePlain(id, await liveSubtree(id), now, await keepsSubtasksNow())
  await mutateMany([...changes, ...await planParentsCompleted(changes, now), ...stops])
}

/**
 * The parents a batch of completions finishes when the account completes a parent with its last
 * subtask (user_prefs.complete_parent "auto", #3731), to write in the same batch so one Undo
 * reopens them all; empty otherwise. A parent is completed when it is live, open, neither
 * repeating nor a habit, and every live subtask of it is completed once the batch is written;
 * then its own parent is looked at the same way. Only tasks that were open count as completed by
 * the batch, so a repeating subtask's new occurrence record never finishes its parent.
 */
export async function planParentsCompleted(changes: readonly Change[], now: number): Promise<Change[]> {
  const completing = new Set(changes.filter((c) => c.entity === 'task' && c.patch.completed_at).map((c) => c.entityId))
  if (!completing.size || !completesParentWithLast(await db.userPrefs.get('me'))) return []
  const out: Change[] = []
  const done = (task: Task) => !!task.completed_at || completing.has(task.id)
  let level: string[] = []
  for (const id of completing) {
    const task = await db.tasks.get(id)
    if (task && !task.completed_at && !task.deleted_at) level.push(id)
  }
  while (level.length) {
    const next: string[] = []
    for (const id of level) {
      const pid = (await db.tasks.get(id))?.parent_id
      const parent = pid ? await db.tasks.get(pid) : undefined
      if (!parent || parent.deleted_at || done(parent) || seriesRule(parent) || parent.habit) continue
      const siblings = await db.tasks.where('parent_id').equals(parent.id).toArray()
      if (!siblings.filter((x) => !x.deleted_at).every(done)) continue
      completing.add(parent.id)
      // Its subtasks are all done: only the parent is written.
      out.push(...planCompletePlain(parent.id, [parent], now, true))
      next.push(parent.id)
    }
    level = next
  }
  return out
}

/** Whether this account keeps open subtasks when a parent is completed (keep-open-subtasks D1): user_prefs.complete_subtasks "keep". */
export async function keepsSubtasksNow(): Promise<boolean> {
  return keepsOpenSubtasks(await db.userPrefs.get('me'))
}

/**
 * The task and its live descendants, read level by level through the parent_id
 * index: the same set `descendants` finds in every live task, without reading the
 * 10,000 tasks of a large account on each completion (list-rendering-at-scale).
 */
export async function liveSubtree(id: string): Promise<Task[]> {
  const root = await db.tasks.get(id)
  const out: Task[] = root && !root.deleted_at ? [root] : []
  const seen = new Set([id])
  for (let level = [id]; level.length > 0; ) {
    const kids = (await db.tasks.where('parent_id').anyOf(level).toArray()).filter((tk) => !tk.deleted_at && !seen.has(tk.id))
    for (const k of kids) seen.add(k.id)
    out.push(...kids)
    level = kids.map((k) => k.id)
  }
  return out
}

/**
 * Completing a task ends the user's running entry on it in the same batch
 * (time-tracking "Start and stop from the web app"). The server's completion
 * paths do not: they cannot know whether the person is still working.
 */
export async function trackingStops(taskId: string, now: number): Promise<Change[]> {
  const me = await currentUserId()
  if (!me) return []
  const rows = await db.timeEntries.where('task_id').equals(taskId).toArray()
  return rows.filter((e) => e.user_id === me && !e.deleted_at && e.ended_at === null)
    .map((e) => ({ entity: 'time_entry', entityId: e.id, patch: { ended_at: Math.max(now, e.started_at) } }))
}

/**
 * Completing a plain task completes its open descendants too (bulk-edit D4 shares it),
 * unless `keep`: then only the task, and its open subtasks are kept (keep-open-subtasks D4).
 */
export function planCompletePlain(id: string, all: Task[], now: number, keep = false): Change[] {
  // Completing a request writes resolved in the same batch (desk-forms D2).
  const own = all.find((x) => x.id === id)
  const resolved = isRequest(own) ? { request_status: 'resolved' } : {}
  // Blocks not yet started go with the completion; started ones stay as the record (task-time-blocks D5).
  const left = own ? blocksLeftAtCompletion(own, now) : null
  const changes: Change[] = [{ entity: 'task', entityId: id, patch: { completed_at: now, ...resolved, ...(left ? { time_blocks: left } : {}) } }]
  if (keep) return changes
  for (const d of descendants(id, all)) {
    const task = all.find((x) => x.id === d)
    if (task && !task.completed_at) changes.push({ entity: 'task', entityId: d, patch: { completed_at: now } })
  }
  return changes
}

/**
 * The subtasks a recurring checklist reopens when its series moves on
 * (recurring-checklists D1): every completed live descendant, except one that
 * repeats on its own rule. Trashed ones stay gone; the record of the occurrence and
 * the history keep what was done.
 */
export function planReopenSubtasks(id: string, all: Task[]): Change[] {
  const changes: Change[] = []
  for (const d of descendants(id, all)) {
    const task = all.find((x) => x.id === d)
    if (task && task.completed_at && !task.deleted_at && !task.recurrence) changes.push({ entity: 'task', entityId: d, patch: { completed_at: null } })
  }
  return changes
}

/**
 * Complete a task. For a recurring series this records the occurrence (an entity
 * whose id is derived from the series id and occurrence date) and moves the series
 * to its next occurrence in one batch; once the end condition is reached it
 * completes like a plain task. `today` is the device's logical today (day-boundary D5; tests pass it).
 * Returns the id of the occurrence record when the series rolled, otherwise null.
 */
export async function completeTask(id: string, opts: { now?: number; today?: string } = {}): Promise<string | null> {
  const now = opts.now ?? Date.now()
  const today = opts.today ?? logicalToday()
  await getDeviceId()
  const stops = await trackingStops(id, now)
  // The project's members as this device knows them, for a rotating series (chore-rotation D2).
  const pid = (await db.tasks.get(id))?.project_id
  const members = pid ? memberSet(await db.memberships.get(pid)) : undefined
  let recordId: string | null = null
  let plain = false
  await db.transaction('rw', mutationTables(), async () => {
    const series = await db.tasks.get(id)
    const rule = seriesRule(series)
    if (!series || !rule) {
      plain = true
      return
    }
    // The series' own records and pieces, by index: never every task (lineageRows.ts).
    const plan = planCompletion(series, rule, await lineageRows(id), now, today, series.project_id === pid ? members : undefined)
    if (plan.kind === 'end') {
      plain = true
      return
    }
    recordId = plan.recordId
    // A recurring checklist starts again (recurring-checklists D1): in the same batch, one Undo.
    const reopen = series.reopen_subtasks ? planReopenSubtasks(id, await liveSubtree(id)) : []
    await mutateMany([...plan.changes, ...reopen, ...stops])
  })
  if (plain) await completePlain(id, now, stops)
  return recordId
}


/**
 * "This occurrence only": write the current occurrence's open record (no rule,
 * series_id and occurrence_date set, id derived from series and date, the series'
 * relative reminders copied) and move the series on (series-exceptions D5).
 * Returns the record's id, or null when there is no next occurrence.
 */
export async function detachOccurrence(id: string, opts: { now?: number; today?: string } = {}): Promise<string | null> {
  const now = opts.now ?? Date.now()
  const today = opts.today ?? logicalToday()
  await getDeviceId()
  let copyId: string | null = null
  // Loaded before the transaction, which must not wait on anything but the database.
  const { planDetach } = await import('./seriesPlan')
  await db.transaction('rw', mutationTables(), async () => {
    const series = await db.tasks.get(id)
    const rule = seriesRule(series)
    const records = await lineageRows(id)
    const plan = series && rule ? planDetach(series, now, today, records, await db.reminders.where('task_id').equals(id).toArray()) : null
    if (!plan) return
    await mutateMany(plan.changes)
    copyId = plan.copyId
  })
  return copyId
}

/**
 * Set or clear a task's recurrence rule. The rule is stored in canonical form; a
 * task that gets a rule without a due date is given its first occurrence from today.
 */
export async function setRecurrence(
  id: string, input: string | null, opts: { today?: string } = {},
): Promise<{ ok: true; rule: string | null } | { ok: false; error: string }> {
  const task = await db.tasks.get(id)
  if (!task) return { ok: false, error: 'task not found' }
  const parsedInput = input?.trim() ? parseRule(input) : null
  if (parsedInput?.ok === false) return { ok: false, error: parsedInput.error }
  const redirect = takeRedirect(id)
  if (redirect) {
    await redirect({ recurrence: parsedInput?.canonical ?? null })
    return { ok: true, rule: parsedInput?.canonical ?? null }
  }
  const plan = planRecurrence(task, input, opts)
  if (!plan.ok) return plan
  // Stopping is a plain write; a new rule follows the panel's scope (Also past ones).
  if (plan.patch && plan.rule === null) await mutate('task', id, plan.patch)
  else if (plan.patch) await commitEdit(task, plan.patch, [{ entity: 'task', entityId: id, patch: plan.patch }])
  return { ok: true, rule: plan.rule }
}

/**
 * The patch setRecurrence writes on `task` for `input` (null or empty: stop repeating), with no
 * scope: the rule in the form a 1.0 client reads, and a first date when the task has none. A
 * null patch when nothing changes.
 */
export function planRecurrence(
  task: Task, input: string | null, opts: { today?: string } = {},
): { ok: true; rule: string | null; patch: Record<string, unknown> | null } | { ok: false; error: string } {
  if (input === null || input.trim() === '') return { ok: true, rule: null, patch: task.recurrence !== null ? { recurrence: null } : null }
  const parsed = parseRule(input)
  if (!parsed.ok) return { ok: false, error: parsed.error }
  const patch: Record<string, unknown> = {}
  const due = task.due?.date ?? firstOccurrence(parsed.rule, opts.today ?? logicalToday())
  // The form a 1.0 client reads when one means the same thing (recurrence-1-0-compatible).
  const rule = compatibleRule(parsed.canonical, due)
  if (rule !== task.recurrence) patch.recurrence = rule
  if (!task.due) patch.due = { date: due }
  return { ok: true, rule, patch: Object.keys(patch).length ? patch : null }
}

/** Deleting a task tombstones its whole subtree, one op per task, in one batch. @internal */
export async function deleteTask(id: string): Promise<void> {
  const now = Date.now()
  const all = await liveTasks()
  const task = all.find((tk) => tk.id === id)
  // An open occurrence of a live series is skipped instead (series-exceptions D3).
  if (task && skipsInstead(task, new Map(all.map((tk) => [tk.id, tk])))) {
    await mutate('task', id, { completed_at: now, skipped: true })
    return
  }
  const changes: Change[] = [{ entity: 'task', entityId: id, patch: { deleted_at: now } }]
  for (const d of descendants(id, all)) changes.push({ entity: 'task', entityId: d, patch: { deleted_at: now } })
  await mutateMany(changes)
}

export async function updateProject(id: string, patch: Partial<Omit<Project, 'id' | '_clock'>>): Promise<void> {
  await mutate('project', id, patch)
}

/**
 * Deleting a project writes only its tombstone and moves its direct sub-projects
 * to its own parent (design D4 of project-hierarchy). Its tasks keep their
 * `project_id` and are hidden while the project is in the Trash (trash-and-history
 * D2), so restoring the project is a single op. One batch.
 *
 * A shared project (project-sharing D8) can only be deleted by its owner: the
 * project and every task in it are tombstoned for all members, and the owner's
 * open tasks are copied into the owner's Inbox, since a task never leaves its scope.
 */
export async function deleteProject(id: string): Promise<void> {
  const memberships = await membershipMap()
  if (memberships.has(id) && roleOf(id, memberships) !== 'owner') throw new Error(t('only the owner can delete a shared project'))
  await mutateMany(await planDeleteProjects([id], memberships))
}

/**
 * The changes that move `ids` to the Trash as deleting each one does (deleteProject),
 * in one list (trash-several-projects): a sub-project left out moves up to its nearest
 * ancestor that stays. The caller checks the roles.
 */
export async function planDeleteProjects(ids: readonly string[], memberships: Map<string, Membership>, now = Date.now()): Promise<Change[]> {
  const gone = new Set(ids)
  const all = await liveProjects()
  const byId = new Map(all.map((p) => [p.id, p]))
  const changes: Change[] = []
  for (const id of gone) {
    const project = byId.get(id) ?? await db.projects.get(id)
    const shared = memberships.has(id)
    if (shared) {
      const tasks = await db.tasks.where('project_id').equals(id).toArray()
      const live = tasks.filter((task) => !task.deleted_at)
      changes.push(...copyTasks(live.filter((tk) => !tk.completed_at), null, assignableIn(null, memberships, await currentUserId())).changes)
      for (const item of live) changes.push({ entity: 'task', entityId: item.id, patch: { deleted_at: now } })
      // Its standalone notes go to the Trash for everyone, and the owner keeps a
      // personal copy of each, in the project's workspace (notes-overview D2).
      for (const note of await db.notes.where('project_id').equals(id).toArray()) {
        if (note.deleted_at) continue
        changes.push(copyNoteChange(note, null, project?.workspace_id ?? null))
        changes.push({ entity: 'note', entityId: note.id, patch: { deleted_at: now } })
      }
    }
  }
  // A sub-project left out moves up to the nearest ancestor that is not deleted with it.
  const stays = (from: string | null, self: string): string | null => {
    const seen = new Set<string>()
    let cur = from
    while (cur && gone.has(cur) && !seen.has(cur)) { seen.add(cur); cur = byId.get(cur)?.parent_id ?? null }
    return cur && !gone.has(cur) && cur !== self ? cur : null
  }
  for (const p of all) {
    // A sub-project never inherits itself as parent (only possible inside an unresolved cycle).
    if (p.parent_id && gone.has(p.parent_id) && !gone.has(p.id) && p.id !== p.parent_id) changes.push({ entity: 'project', entityId: p.id, patch: { parent_id: stays(p.parent_id, p.id) } })
  }
  for (const id of gone) changes.push({ entity: 'project', entityId: id, patch: { deleted_at: now } })
  return changes
}

/**
 * A copy of a standalone note in another place (notes-overview D2): a new id
 * with the same title, document, text, labels and position, in `projectId`
 * (null: the author's personal notes, in `workspaceId`). A note never changes
 * sharing scope, so moving it across scopes is this copy and a tombstone of
 * the original. Merges of the copy are independent of the original's.
 */
export function copyNoteChange(note: Note, projectId: string | null, workspaceId: string | null = null): Change {
  return {
    entity: 'note', entityId: uuid(), patch: {
      title: note.title, notes_doc: note.notes_doc ?? '', description: note.description ?? '', labels: note.labels ?? [],
      project_id: projectId, workspace_id: projectId ? null : workspaceId, position: note.position, created_at: note.created_at || Date.now(), deleted_at: null,
    },
  }
}

/**
 * Restore a task from the Trash (trash-and-history): clears its tombstone and the
 * tombstones of descendants deleted with it (same deletion time), in one batch.
 * When its project is still deleted the task goes to the Inbox in the same batch;
 * for a task of a shared project that means a copy in the Inbox, because a task
 * never changes sharing scope. Returns the id of the visible task.
 */
export async function restoreTask(id: string): Promise<string> {
  const task = await db.tasks.get(id)
  if (!task) throw new Error(LOCAL_ERRORS.taskNotFound)
  if (!task.deleted_at) return id
  const all = await db.tasks.toArray()
  const subtree = [task, ...[...descendants(id, all)].map((d) => all.find((tk) => tk.id === d)).filter((item): item is Task => !!item && item.deleted_at === task.deleted_at)]
  const project = task.project_id ? await db.projects.get(task.project_id) : undefined
  const projectGone = !!project?.deleted_at
  if (projectGone) {
    const memberships = await membershipMap()
    if (scopeOf(task.project_id, memberships) !== 'personal') {
      const { changes, ids } = copyTasks(subtree, null, assignableIn(null, memberships, await currentUserId()), { [id]: { position: Date.now() } })
      await mutateMany(changes, { restore: true })
      return ids.get(id) as string
    }
  }
  const changes: Change[] = subtree.map((tVar) => ({
    entity: 'task' as const, entityId: tVar.id, patch: projectGone ? { deleted_at: null, project_id: null } : { deleted_at: null },
  }))
  // A task whose parent stays in the Trash is restored at the top level.
  const parent = task.parent_id ? all.find((tVar) => tVar.id === task.parent_id) : undefined
  if (projectGone || (parent && parent.deleted_at)) changes[0].patch.parent_id = null
  await mutateMany(changes, { restore: true })
  return id
}

/**
 * Restore a project from the Trash: one op clearing its tombstone. Its tasks kept
 * their project reference and reappear without any task op (trash-and-history D2).
 */
export async function restoreProject(id: string): Promise<void> {
  const project = await db.projects.get(id)
  if (!project) throw new Error(LOCAL_ERRORS.projectNotFound)
  if (!project.deleted_at) return
  const memberships = await membershipMap()
  if (memberships.has(id) && roleOf(id, memberships) !== 'owner') throw new Error(t('only the owner can restore a shared project'))
  await mutate('project', id, { deleted_at: null })
}

const PALETTE = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899']
function pickColor(): string {
  return PALETTE[Math.floor(Math.random() * PALETTE.length)]
}
