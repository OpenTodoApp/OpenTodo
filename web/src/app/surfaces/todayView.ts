// The `today` view of the version 2 channel (OpenSpec change native-today-android, design
// D1): Today as the native list draws it, worked out from what the phone Today draws: the
// groups of the list model (useListModel), the phone row's facts (rowModel.tsx), the
// glance's tiles (TodayGlance) and the briefing. Each action a row or a heading offers
// carries its `task` intent ready to send. Nothing here decides what Today holds.
import type { ShellListCard, ShellListTile, ShellListView } from '../../generated/bridge'
import type { Briefing } from '../../lib/briefing'
import { t } from '../../lib/i18n'
import type { ListGroup } from '../../lib/listGroups'
import type { Task } from '../../lib/types'
import { shownTitle } from '../../phone/rowModel'
import { briefingHead } from '../Briefing'
import { routePath } from '../router'
import { formatMinutes } from '../../lib/duration'
import { minutesUntil } from '../../phone/components/TodayGlance'
import { eventsItem, intent, listWords, moreItem, selectOf, sectionOf, type RowInput } from './listParts'


/** One event of the Today agenda, its time already in the person's format ("All day", "09:00–10:00"). */
export interface TodayEvent { id: string; title: string; when: string }

/** Events sent at most; the cards stay under the contract's ten. */
export const EVENT_CARDS = 6

export interface Glance { done: number; total: number; next: Task | null; late: number; open: number }

/** What the view is worked out from: the phone Today's own inputs. */
export interface TodayInput extends RowInput {
  title: string
  subtitle?: string
  groups: readonly ListGroup[]
  /** The per-device group store (useCollapsedGroups): Earlier's fold. */
  collapsedGroups: ReadonlySet<string>
  /** The day order's groups take a reorder (day-manual-order); Today grouped by project keeps its own. */
  reorderable: (group: ListGroup) => boolean
  /** The groups a row of another such group is dragged into (native-list-move): days' parts, or projects' groups. */
  across?: (group: ListGroup) => boolean
  /** The shell selects on the native screen (native-list-select): the view carries the selection's words. */
  select?: boolean
  /** Null while the tiles are hidden on this device (phone-today-tiles-option D1). */
  glance: Glance | null
  /** The minute the glance was taken at, for Up next's "in 47m" (absent: no such note). */
  now?: number
  /** The person's time format, for Up next. */
  formatTime: (hhmm: string) => string
  briefing: Briefing | null
  /** Today's calendar events while the person shows them (today-agenda): all-day first, then by start. */
  events?: readonly TodayEvent[]
  /** Whether the option shows the events, while the menu offers it (absent: not offered). */
  eventsShown?: boolean
  habits: boolean
  /** How many of today's habits are kept (calm-mobile): the card's "1 of 3"; none to keep, no card, as the phone's Habits row. */
  habitsKept?: { done: number; total: number }
  /** The day was closed, at this time in the person's format (CloseDayRow). */
  closedAt?: string
  /** Whether the workspace has Reviews on; off, no Close the day card (CloseDayRow). Absent reads as on. */
  closeDay?: boolean
  locked: boolean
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

/** The parts that stay web (design D4), in the phone's order (the briefing, the events, the habits, then Close the day after the list, the habits too once all are kept), each left out exactly when the phone leaves it out. */
function cardsOf(input: TodayInput): ShellListCard[] {
  const cards: ShellListCard[] = []
  if (input.briefing) cards.push({ kind: 'briefing', title: briefingHead(input.briefing) })
  for (const e of (input.events ?? []).slice(0, EVENT_CARDS)) cards.push({ kind: 'event', title: e.title, summary: e.when })
  const kept = input.habitsKept
  // Every habit kept: the card waits at the end, under Done today and above Close the day (habits-kept-below, #3422).
  const allKept = !!kept && kept.total > 0 && kept.done >= kept.total
  if (input.habits && (!kept || kept.total > 0)) cards.push({ kind: 'habits', title: t('Habits'), ...(kept ? { summary: t('{done} of {total}', kept) } : {}), ...(allKept ? { end: true } : {}), route: routePath({ view: 'habits' }) })
  if (input.closeDay === false) return cards
  const close = routePath({ view: 'review', step: 'close' })
  cards.push(input.closedAt
    ? { kind: 'close-day', title: t('Close again'), summary: t('Day closed, {time}', { time: input.closedAt }), end: true, route: close }
    : { kind: 'close-day', title: t('Close the day'), end: true, route: close })
  return cards
}

/** The `today` view (design D1). Locked: the title alone. */
export function todayView(input: TodayInput): ShellListView {
  const base = { view: 'today', title: input.title, ...(input.subtitle ? { subtitle: input.subtitle } : {}), words: listWords() }
  if (input.locked) return { ...base, menu: [], tiles: [], cards: [], sections: [], locked: true }
  const fold = { view: 'today', collapsedGroups: input.collapsedGroups, sectioned: false }
  const sections = input.groups.map((g) => sectionOf(g, { ...input, fold, earlierActions: true, logWin: true }))
  const own = input.groups.filter((g) => g.key !== 'done').some((g) => g.rows.length > 0 || (g.count ?? 0) > 0)
  // A briefing that says the day is done or clear already speaks for an empty Today (phone-ease D2).
  const speaks = input.briefing?.mode === 'done' || input.briefing?.mode === 'clear'
  // Habits still to keep are due today, so the empty line would be false (#3891).
  const habitsDue = input.habits && !!input.habitsKept && input.habitsKept.done < input.habitsKept.total
  return {
    ...base,
    // Select: on the native screen in a shell that lists `list-select` (native-list-select), else the web Today in
    // selection mode, over which the frame shows the page (design D5).
    // Display options as the other lists offer them, then the web Today's whole menu (native-list-menus D1).
    menu: [
      { id: 'select', label: t('Select'), icon: 'check-square', task: intent('sheet', [], { sheet: 'select', view: 'today' }) },
      { id: 'display', label: t('Display options'), icon: 'sliders-horizontal', task: intent('sheet', [], { sheet: 'display', view: 'today' }) },
      ...eventsItem('today', input.eventsShown),
      moreItem(),
    ],
    tiles: input.glance ? tilesOf(input.glance, input) : [],
    cards: cardsOf(input),
    sections,
    ...(input.select ? { select: selectOf('today') } : {}),
    ...(!own && !speaks && !habitsDue ? { empty: { title: t('Nothing due today.') } } : {}),
    locked: false,
  }
}
