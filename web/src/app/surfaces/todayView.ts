// The `today` view of the version 2 channel (OpenSpec change native-today-android, design
// D1): Today as the native list draws it, worked out from what the phone Today draws: the
// groups of the list model (useListModel), the phone row's facts (rowModel.tsx), the
// glance's tiles (TodayGlance) and the briefing. Each action a row or a heading offers
// carries its `task` intent ready to send. Nothing here decides what Today holds.
import type { ShellListCard, ShellListSection, ShellListTile, ShellListView, ShellRowAction, ShellRowFact, ShellRowView, ShellTaskIntent } from '../../generated/bridge'
import { dateOfPick } from '../../lib/bulk'
import type { Briefing } from '../../lib/briefing'
import type { ResolvedDateTime } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { earlierCollapsed, type ListGroup, type ListRow } from '../../lib/listGroups'
import { priorityName } from '../../lib/priority'
import type { Progress } from '../../lib/subtasks'
import type { Label, Project, RowProperty, Task } from '../../lib/types'
import { HUES, hueFor } from '../../ui'
import { factsOf, shownTitle } from '../../phone/rowModel'
import { briefingHead } from '../Briefing'
import { routePath } from '../router'
import { formatMinutes } from '../../lib/duration'
import { minutesUntil } from '../../phone/components/TodayGlance'

/** Rows a section sends at most; the rest are counted in `more` (design, risks: large Todays). */
export const SECTION_PAGE = 200

/** One event of the Today agenda, its time already in the person's format ("All day", "09:00–10:00"). */
export interface TodayEvent { id: string; title: string; when: string }

/** Events sent at most; the cards stay under the contract's ten. */
export const EVENT_CARDS = 6

export interface Glance { done: number; total: number; next: Task | null; late: number; open: number }

/** What the view is worked out from: the phone Today's own inputs. */
export interface TodayInput {
  title: string
  subtitle?: string
  groups: readonly ListGroup[]
  today: string
  zone?: string
  dateTime?: ResolvedDateTime
  projectMap: ReadonlyMap<string, Project>
  labelMap: ReadonlyMap<string, Label>
  progress: ReadonlyMap<string, Progress>
  hidden?: readonly RowProperty[]
  /** The per-device group store (useCollapsedGroups): Earlier's fold. */
  collapsedGroups: ReadonlySet<string>
  /** The day order's groups take a reorder (day-manual-order); Today grouped by project keeps its own. */
  reorderable: (group: ListGroup) => boolean
  glance: Glance
  /** The minute the glance was taken at, for Up next's "in 47m" (absent: no such note). */
  now?: number
  /** The person's time format, for Up next. */
  formatTime: (hhmm: string) => string
  briefing: Briefing | null
  /** Today's calendar events while the person shows them (today-agenda): all-day first, then by start. */
  events?: readonly TodayEvent[]
  habits: boolean
  /** The day was closed, at this time in the person's format (CloseDayRow). */
  closedAt?: string
  locked: boolean
}

const intent = (action: ShellTaskIntent['action'], ids: string[], extra: Partial<ShellTaskIntent> = {}): ShellTaskIntent => ({ action, ids, ...extra })

const projectColor = (p: Project | undefined): string | undefined => {
  if (!p?.color) return undefined
  const name = hueFor(p.color)
  return HUES.find((h) => h.name === name)?.hex
}

/** The hold menu's and the swipes' actions (design D3): `complete` swipes right, `schedule` left. Move stays in the task page for now. */
function rowActions(task: Task): ShellRowAction[] {
  const id = task.id, done = !!task.completed_at
  const actions: ShellRowAction[] = [
    done
      ? { id: 'complete', label: t('Reopen'), icon: 'rotate-ccw', task: intent('reopen', [id]) }
      : { id: 'complete', label: t('Complete'), icon: 'check', task: intent('complete', [id]) },
  ]
  if (done) return [...actions, { id: 'delete', label: t('Move to Trash'), icon: 'trash', destructive: true, task: intent('delete', [id]) }]
  actions.push({ id: 'schedule', label: t('Schedule…'), icon: 'calendar-days', task: intent('sheet', [id], { sheet: 'date' }) })
  for (const p of [1, 2, 3, 4] as const) {
    if (p !== task.priority) actions.push({ id: `priority:${p}`, label: priorityName(p), icon: 'flag', task: intent('priority', [id], { priority: p }) })
  }
  actions.push({ id: 'delete', label: t('Move to Trash'), icon: 'trash', destructive: true, task: intent('delete', [id]) })
  return actions
}

function rowView(r: ListRow, input: TodayInput): ShellRowView {
  const task = r.task
  const project = task.project_id ? input.projectMap.get(task.project_id) : undefined
  const labels = (task.labels ?? []).map((id) => input.labelMap.get(id)).filter((l): l is Label => !!l)
  const facts: ShellRowFact[] = factsOf(task, r.implied, {
    today: input.today, zone: input.zone, dateTime: input.dateTime, project, progress: input.progress.get(task.id), labels, hidden: input.hidden,
  }).map((f) => ({
    kind: f.id, text: f.text,
    ...(f.tone === 'danger' || f.tone === 'accent' ? { tone: f.tone } : {}),
    ...(f.id === 'project' && projectColor(project) ? { color: projectColor(project)! } : {}),
  }))
  const priority = task.priority >= 1 && task.priority <= 4 ? task.priority : 4
  const title = shownTitle(task)
  const a11y = [title, ...facts.map((f) => f.text), priority < 4 ? priorityName(priority) : '', task.completed_at ? t('Completed') : ''].filter(Boolean).join(', ')
  return {
    id: task.id, title, done: !!task.completed_at, priority, facts, actions: rowActions(task),
    route: routePath({ view: 'task', id: task.id }), a11y,
    ...(r.depth ? { depth: r.depth } : {}), ...(r.contextual ? { contextual: true } : {}),
  }
}

/** Earlier's Reschedule, as the phone's pill offers it (phone-calm D5): Today first. */
function earlierActions(ids: string[], today: string): ShellRowAction[] {
  return [
    { id: 'today', label: t('Today'), icon: 'calendar-check', task: intent('reschedule', ids, { date: dateOfPick('today', today) }) },
    { id: 'tomorrow', label: t('Tomorrow'), icon: 'calendar-days', task: intent('reschedule', ids, { date: dateOfPick('tomorrow', today) }) },
    { id: 'next-week', label: t('Next week'), icon: 'calendar-range', task: intent('reschedule', ids, { date: dateOfPick('next-week', today) }) },
  ]
}

function sectionOf(g: ListGroup, input: TodayInput): ShellListSection {
  const rows = g.rows.slice(0, SECTION_PAGE).map((r) => rowView(r, input))
  const count = g.count ?? g.rows.filter((r) => !r.task.completed_at && !r.contextual).length
  const earlier = g.key === 'earlier'
  const folded = !!g.folded || (earlier && earlierCollapsed(input.collapsedGroups, count))
  return {
    id: g.key, rows, reorderable: input.reorderable(g),
    ...(g.heading ? { title: g.heading } : {}),
    ...(g.heading ? { count } : {}),
    ...(g.rows.length > SECTION_PAGE ? { more: g.rows.length - SECTION_PAGE } : {}),
    ...(folded ? { folded: true } : {}),
    ...(earlier ? { tone: 'danger' as const, actionsLabel: t('Reschedule'), actions: earlierActions(g.rows.filter((r) => !r.contextual).map((r) => r.task.id), input.today) } : {}),
    ...(g.key === 'done' ? { actions: [{ id: 'win', label: t('Log a win'), icon: 'plus', task: intent('sheet', [], { sheet: 'win' }) }] } : {}),
    ...(g.hint ? { hint: g.hint } : {}),
  }
}

/** The glance's tiles (phone-delight D10): Up next while two open tasks or more are listed, Done today, Late. */
function tilesOf(g: Glance, input: TodayInput): ShellListTile[] {
  if (!g.total && !g.late) return []
  const tiles: ShellListTile[] = []
  if (g.next && g.open > 1) {
    const time = g.next.due?.time
    const title = shownTitle(g.next)
    const soon = time && input.now !== undefined ? minutesUntil(time, input.now) : null
    const note = soon !== null && soon > 0 ? t('in {time}', { time: formatMinutes(soon) }) : undefined
    tiles.push({ kind: 'next', label: t('Up next'), value: time ? input.formatTime(time) : '', detail: title, ...(note ? { note } : {}), route: routePath({ view: 'task', id: g.next.id }), a11y: [t('Up next'), time && input.formatTime(time), note, title].filter(Boolean).join(', ') })
  }
  // The card's "2 left" when Late does not share its row (TodayGlance).
  const left = Math.max(0, g.total - g.done)
  tiles.push({ kind: 'done', label: t('Done today'), value: `${g.done}/${g.total}`, done: g.done, total: g.total, ...(!g.late && left > 0 ? { note: t('{n} left', { n: left }) } : {}), ...(g.done > 0 ? { section: 'done' } : {}), a11y: `${t('Done today')}, ${g.done}/${g.total}` })
  if (g.late > 0) tiles.push({ kind: 'late', label: t('Late'), value: String(g.late), section: 'earlier', a11y: `${t('Late')}, ${g.late}` })
  return tiles
}

/** The parts that stay web (design D4), in the phone's order (the briefing, the events, the habits, then Close the day after the list), each left out exactly when the phone leaves it out. */
function cardsOf(input: TodayInput): ShellListCard[] {
  const cards: ShellListCard[] = []
  if (input.briefing) cards.push({ kind: 'briefing', title: briefingHead(input.briefing) })
  for (const e of (input.events ?? []).slice(0, EVENT_CARDS)) cards.push({ kind: 'event', title: e.title, summary: e.when })
  if (input.habits) cards.push({ kind: 'habits', title: t('Habits'), route: routePath({ view: 'habits' }) })
  const close = routePath({ view: 'review', step: 'close' })
  cards.push(input.closedAt
    ? { kind: 'close-day', title: t('Close again'), summary: t('Day closed, {time}', { time: input.closedAt }), end: true, route: close }
    : { kind: 'close-day', title: t('Close the day'), end: true, route: close })
  return cards
}

/** The words the native list draws that no part carries (ShellListWords). */
const words = () => ({ undo: t('Undo'), menu: t('More actions'), more: t('{n} more', { n: '{count}' }), syncing: t('Syncing…'), drawer: t('Open menu') })

/** The `today` view (design D1). Locked: the title alone. */
export function todayView(input: TodayInput): ShellListView {
  const base = { view: 'today', title: input.title, ...(input.subtitle ? { subtitle: input.subtitle } : {}), words: words() }
  if (input.locked) return { ...base, menu: [], tiles: [], cards: [], sections: [], locked: true }
  const sections = input.groups.map((g) => sectionOf(g, input))
  const own = input.groups.filter((g) => g.key !== 'done').some((g) => g.rows.length > 0 || (g.count ?? 0) > 0)
  // A briefing that says the day is done or clear already speaks for an empty Today (phone-ease D2).
  const speaks = input.briefing?.mode === 'done' || input.briefing?.mode === 'clear'
  return {
    ...base,
    // Selection is web (design D5): the web Today in selection mode, over which the frame shows the page.
    menu: [{ id: 'select', label: t('Select'), icon: 'check-square', task: intent('sheet', [], { sheet: 'select', view: 'today' }) }],
    tiles: tilesOf(input.glance, input),
    cards: cardsOf(input),
    sections,
    ...(!own && !speaks ? { empty: { title: t('Nothing due today.') } } : {}),
    locked: false,
  }
}
