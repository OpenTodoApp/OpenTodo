// Activity runs for the task panel's Activity tab (OpenSpec task-detail-redesign,
// design D6; activity-log "Grouped activity runs"). Presentation only: events are
// never changed, only folded into runs of consecutive events by one actor on one
// task, each within the window of the previous one. Comment events stay single.
import type { ActivityEvent, ActivityKind } from './types'
import { t, msg, formatList } from './i18n'
import { activitySentence } from './activity'

export const RUN_WINDOW_MS = 10 * 60_000

const COMMENT_KINDS: ReadonlySet<ActivityKind> = new Set(['commented', 'comment_edited', 'comment_deleted'])

export interface ActivityRun {
  /** The id of the run's newest event (stable as older events join). */
  id: string
  /** 'comment' runs always hold exactly one comment event. */
  type: 'changes' | 'comment'
  actor: string
  /** Newest first, as given. */
  events: ActivityEvent[]
  /** Newest and oldest event time. */
  ts: number
  firstTs: number
  /** Some event of the run is still waiting in the outbox. */
  pending: boolean
}

const taskOf = (ev: ActivityEvent) => ev.taskId ?? ev.entityId

/**
 * Folds a newest-first event list into runs. An event joins the current run when
 * it has the same actor and task, neither is a comment event, and it is at most
 * `windowMs` older than the run's oldest event so far.
 */
export function groupRuns(events: readonly ActivityEvent[], opts: { windowMs?: number; pending?: ReadonlySet<string> } = {}): ActivityRun[] {
  const windowMs = opts.windowMs ?? RUN_WINDOW_MS
  const pending = opts.pending
  const out: ActivityRun[] = []
  for (const ev of events) {
    const isComment = COMMENT_KINDS.has(ev.kind)
    const last = out[out.length - 1]
    // A public link's ticks (device public:…) never join the link creator's own run (public-links D6).
    const joins = last && last.type === 'changes' && !isComment && last.actor === ev.actor && (last.events[0].device ?? '') === (ev.device ?? '')
      && taskOf(last.events[0]) === taskOf(ev) && last.firstTs - ev.ts <= windowMs
    const evPending = !!pending && ev.opIds.some((id) => pending.has(id))
    if (joins) {
      last.events.push(ev)
      last.firstTs = Math.min(last.firstTs, ev.ts)
      last.pending ||= evPending
    } else {
      out.push({ id: ev.id, type: isComment ? 'comment' : 'changes', actor: ev.actor, events: [ev], ts: ev.ts, firstTs: ev.ts, pending: evPending })
    }
  }
  return out
}

// One summary part per kind of change, in a fixed precedence. A verb part reads on
// its own ("renamed the task"); noun parts are gathered into "changed the …".
type Part = { order: number; verb?: string; noun?: string }

// The nouns in "changed the …", in the `activity` context so a language can give each
// its article ("das Fälligkeitsdatum und die Priorität"); the plain words stay for
// other views. A literal t() per noun, so the extractor sees each context key.
const NOUN_TEXT: Record<string, () => string> = {
  'due date': () => t('due date', { context: 'activity' }), project: () => t('project', { context: 'activity' }),
  priority: () => t('priority', { context: 'activity' }), assignee: () => t('assignee', { context: 'activity' }),
  labels: () => t('labels', { context: 'activity' }), notes: () => t('notes', { context: 'activity' }),
  estimate: () => t('estimate', { context: 'activity' }), 'repeat rule': () => t('repeat rule', { context: 'activity' }),
  'parent task': () => t('parent task', { context: 'activity' }), section: () => t('section', { context: 'activity' }),
  order: () => t('order', { context: 'activity' }),
}

const FIELD_NOUNS: Record<string, [number, string]> = {
  due: [3, msg('due date')], project_id: [4, msg('project')], priority: [5, msg('priority')], assignee_id: [6, msg('assignee')], labels: [7, msg('labels')],
  description: [8, msg('notes')], notes_doc: [8, msg('notes')], estimate_minutes: [8, msg('estimate')], recurrence: [8, msg('repeat rule')],
  parent_id: [8, msg('parent task')], section_id: [8, msg('section')], position: [9, msg('order')],
}

function partsOf(ev: ActivityEvent): Part[] {
  switch (ev.kind) {
    case 'created': return [{ order: 0, verb: msg('created the task') }]
    case 'completed': return [{ order: 1, verb: msg('completed the task') }]
    case 'reopened': return [{ order: 1, verb: msg('reopened the task') }]
    case 'deleted': return [{ order: 1, verb: msg('deleted the task') }]
    case 'restored': return [{ order: 1, verb: msg('restored the task') }]
    case 'rescheduled': return [{ order: 3, noun: msg('due date') }]
    case 'moved': return [{ order: 4, verb: msg('moved the task') }]
    case 'assigned': case 'unassigned': return [{ order: 6, noun: msg('assignee') }]
    case 'time_tracked': case 'time_changed': return [{ order: 7, verb: msg('tracked time') }]
    default: {
      const parts: Part[] = []
      for (const c of ev.changes) {
        if (c.field === 'title') parts.push({ order: 2, verb: msg('renamed the task') })
        else if (FIELD_NOUNS[c.field]) parts.push({ order: FIELD_NOUNS[c.field][0], noun: FIELD_NOUNS[c.field][1] })
      }
      return parts.length ? parts : [{ order: 10, verb: msg('edited the task') }]
    }
  }
}


/**
 * The run's sentence, e.g. "You renamed the task and changed the due date and
 * priority". At most three changes are named; the rest read "and N more".
 * `self` when the reader made the run (isOwnEvent), for languages that conjugate.
 */
export function summarizeRun(run: ActivityRun, actorName: string, self = false): string {
  if (run.type === 'comment') {
    const kind = run.events[0].kind
    return activitySentence(self, actorName, kind === 'commented' ? t('commented') : kind === 'comment_edited' ? t('edited a comment') : t('deleted a comment'))
  }
  const seen = new Set<string>()
  const parts = run.events.flatMap(partsOf).filter((p) => {
    const k = p.verb ?? `n:${p.noun}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  }).sort((a, b) => a.order - b.order)
  const shown = parts.slice(0, 3)
  const more = parts.length - shown.length
  const verbs = shown.filter((p) => p.verb).map((p) => t(p.verb!))
  const nouns = shown.filter((p) => p.noun).map((p) => NOUN_TEXT[p.noun!]?.() ?? t(p.noun!))
  const clauses = [...verbs]
  if (nouns.length) clauses.push(t('changed the {fields}', { fields: formatList(nouns) }))
  let text = formatList(clauses)
  if (more > 0) text = t('{text} and {n} more', { text, n: more })
  return activitySentence(self, actorName, text)
}
