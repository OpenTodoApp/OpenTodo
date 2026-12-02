import { type ReactNode, useMemo } from 'react'
import { Icon, type IconName, Kbd, Menu, MenuItem, ReadAs, SIDEBAR_HEADING, SidebarItem, StatusDot, Tooltip } from '../ui'
import { orderDestinations, readAppearance, type DestinationId, type Promotable } from '../lib/appearance'
import { useAssistantStatus } from '../lib/assistantStatus'
import { readCalendarMode } from '../lib/calendarMode'
import { formatInstant } from '../lib/dates'
import { formatUnread } from '../lib/feed'
import { useHabitsEnabled } from '../lib/habitPrefs'
import { t } from '../lib/i18n'
import { useReviewRow } from '../lib/localData'
import { readMethodMode, type MethodMode } from '../lib/method/mode'
import { dailyDue, dayClosed, monthlyDue, reviewAgo, reviewDue } from '../lib/review'
import { keysOf, SHORTCUTS } from '../lib/shortcuts'
import type { FeatureId } from '../lib/features'
import type { Review, UserPrefs } from '../lib/types'
import { navigateFromSidebar, type Route } from './router'
import { ROUTE_FEATURES } from './screens'
import { taskDrop } from './taskDrop'
import { openTasksLabel } from './useSidebarCounts'

/** The `g` key of each destination, from the registry's `go.*` rows. */
const GO_KEYS: Record<string, string> = Object.fromEntries(SHORTCUTS.filter((s) => s.id.startsWith('go.')).map((s) => [s.id.slice(3), s.keys[0]]))

/** The Inbox destination takes dropped tasks (ux-feedback-2 D4): a task dropped on it leaves its project. */
const INBOX_DROP = { 'data-task-drop': taskDrop.inbox, className: 'data-drop-active:ring-2 data-drop-active:ring-accent' }
// Today takes a dragged task too: it is planned for today (drop-on-today).
const TODAY_DROP = { 'data-task-drop': taskDrop.today, className: 'data-drop-active:ring-2 data-drop-active:ring-accent' }

/**
 * The sidebar's destinations (app-shell "Sidebar structure"): `item` draws one, `primary`
 * are the rows at the top, `rest` the More group's (or menu's) entries.
 */
export function useDestinations({ route, collapsed, drawer, hints, prefsRow, today, counts, shared, unreadTotal, on }: {
  route: Route; collapsed: boolean; drawer: boolean; hints: boolean; prefsRow: UserPrefs | null | undefined; today: string
  counts: { inbox?: number; today?: number }; shared: boolean; unreadTotal: number; on: (id: FeatureId | null | undefined) => boolean
}) {
  const review = useReviewRow()
  const assistant = useAssistantStatus()
  const habitsOn = useHabitsEnabled()
  // Promoted destinations (appearance preferences, synced): read with the rest of the row.
  const appearance = useMemo(() => readAppearance(prefsRow), [prefsRow])
  // A `tip` on a destination (the Review entry's rhythm text, weekly-review "Rhythm markers") is its tooltip.
  const item = (r: Route, label: string, icon: IconName, count?: number, badge?: ReactNode, tip?: string) => {
    // Day, Week, Month, Quarter, Plan and Year are one Calendar destination (ux-overhaul, planner-view).
    const calendar = (v: string) => v === 'day' || v === 'week' || v === 'month' || v === 'quarter' || v === 'plan' || v === 'year'
    // A Loop home address with a move open (/loop/<move>) is still the Loop home.
    // All notes and Graph: the Notes page's two modes, a note open beside them or not (notes-graph-page D1).
    const active = calendar(r.view) ? calendar(route.view) : r.view === 'loop' || r.view === 'stats' ? route.view === r.view : r.view === 'notes' && route.view === 'notes' ? (r.day ? route.day === r.day : !route.day && !!r.graph === !!route.graph) : JSON.stringify(r) === JSON.stringify(route)
    // With "Show shortcut hints" on, the destination prints its `g` key (keyboard-shortcuts "Hints preference").
    const go = hints && !collapsed && badge == null ? GO_KEYS[r.view] : undefined
    const node = <SidebarItem key={label} icon={icon} label={label} count={count} countLabel={openTasksLabel(count)} badge={go ? <Kbd k={go} only data-go-hint /> : badge} active={active} collapsed={collapsed} onClick={() => navigateFromSidebar(r)} data-destination={r.view} aria-description={tip && badge == null ? tip : undefined} {...(r.view === 'inbox' ? INBOX_DROP : r.view === 'today' ? TODAY_DROP : {})} />
    // Every destination with a `g` sequence names it in its tooltip (precision-shell D4).
    const goKey = GO_KEYS[r.view]
    return (tip || goKey) && !collapsed ? <Tooltip key={label} label={tip ?? t('Go to {page}', { page: label })} shortcut={goKey} side="right">{node}</Tooltip> : node
  }

  // The More group (app-shell "Sidebar structure"): the less frequent destinations,
  // collapsed by default on this device; a promoted destination (appearance
  // preferences, synced) leaves it for the primary items.
  const promoted = appearance.sidebar ?? []
  const unreadBadge = unreadTotal > 0 ? <UnreadBadge n={unreadTotal} label={t('unread updates')} /> : undefined
  // The weekly review (stats-and-review): when the last one was, and a marker once it is due.
  const method = readMethodMode(prefsRow)
  // More carries no marker (sidebar-v2 D7): the dot sits on the Review entry, the unread badge on Updates.
  const { text: reviewText, marker: reviewDot } = reviewMarker(review, method, today)
  // Each More destination once, as data: an item in the inline group, or a menu item
  // (with its badge as the item's description) in the desktop menu.
  const moreEntries = moreEntriesOf({ shared, reviewDot, reviewText, unreadBadge, unreadTotal, ask: !!assistant?.available, habits: habitsOn, on })
  const first = method === 'first', calendarMode = readCalendarMode()
  const moreList = first ? firstModeMore(moreEntries, calendarMode).filter((m) => routeOn(m.route, on)) : moreEntries
  const more = moreList.map((m) => ({ ...m, node: item(m.route, m.label, m.icon, undefined, m.badge, m.tip) }))
  const primaryExtra = first ? [] : more.filter((m) => m.id !== 'ask' && promoted.includes(m.id as Promotable))
  // The phone drawer lists only what the tab bar lacks (phone-v2 D7): Calendar, or the method's destinations.
  const rest = more.filter((m) => !primaryExtra.includes(m) && !(drawer && TAB_BAR_VIEWS.has(m.route.view)))
  const primary = orderedPrimary([...primaryDestinations(first, calendarMode, counts, reviewDot, reviewText).filter((d) => routeOn(d.route, on)).map((d) => ({ id: d.id, node: item(d.route, d.label, d.icon, d.count, d.badge, d.tip), view: d.route.view })),
    ...primaryExtra.map((m) => ({ id: m.id, node: m.node, view: m.route.view }))], first ? null : prefsRow?.sidebar_order ?? '', drawer)
  return { item, primary, rest }
}

/** Unread activity count (activity-feed): others' changes since the project's activity was last seen. */
function UnreadBadge({ n, label }: { n: number; label: string }) {
  const text = formatUnread(n)
  return (
    <span data-unread-count={n}
      className="rounded-full bg-accent px-1.5 text-hint font-semibold leading-4 text-on-accent"><ReadAs label={`${text} ${label}`}>{text}</ReadAs></span>
  )
}

// Each More destination once, as data: an item in the inline group, or a menu item.
export type MoreEntry = { id: Promotable | 'ask' | 'review' | 'stats' | 'upcoming' | 'calendar' | 'places' | 'rules'; route: Route; label: string; icon: IconName; badge?: ReactNode; note?: string; tip?: string }

/** Whether a destination's route is on in the current workspace (workspace-feature-switches D4). */
const routeOn = (r: Route, on: (id: FeatureId | null | undefined) => boolean) => on(ROUTE_FEATURES[r.view])

/**
 * The More group's destinations, each once, as data (app-shell "Sidebar structure"),
 * without those of features the current workspace has off (`on`, all on when absent).
 */
export function moreEntriesOf(o: { shared: boolean; reviewDot: ReactNode; reviewText: string; unreadBadge: ReactNode; unreadTotal: number; ask: boolean; habits: boolean; on?: (id: FeatureId | null | undefined) => boolean }): MoreEntry[] {
  const on = o.on ?? (() => true)
  const all: MoreEntry[] = [
    // The Open Loops views (open-loops-method D7, D9), in every mode.
    { id: 'loop', route: { view: 'loop' }, label: t('Loop home'), icon: 'rotate-ccw' },
    { id: 'next', route: { view: 'next' }, label: t('Next', { context: 'method' }), icon: 'arrow-right' },
    { id: 'waiting', route: { view: 'waiting' }, label: t('Waiting', { context: 'method' }), icon: 'hourglass' },
    { id: 'anytime', route: { view: 'anytime' }, label: t('Anytime'), icon: 'layers' },
    { id: 'someday', route: { view: 'someday' }, label: t('Someday'), icon: 'archive' },
    // Assigned to me only where tasks can be assigned: when the account shares a project.
    ...(o.shared ? [{ id: 'assigned' as const, route: { view: 'assigned' } as Route, label: t('Assigned to me'), icon: 'user-check' as IconName }] : []),
    { id: 'completed', route: { view: 'completed' }, label: t('Completed'), icon: 'circle-check-big' },
    { id: 'review', route: { view: 'review' }, label: t('Review'), icon: 'clipboard-check', badge: o.reviewDot, note: o.reviewText, tip: o.reviewText },
    { id: 'stats', route: { view: 'stats' }, label: t('Statistics'), icon: 'chart-column' },
    // Focus (focus-everywhere D1): after Statistics in every mode, promotable, no count.
    { id: 'focus', route: { view: 'focus' }, label: t('Focus'), icon: 'clock' },
    // Habits (habits-home D9): after Focus while Habits is on, promotable; nothing at all while it is not.
    ...(o.habits ? [{ id: 'habits' as const, route: { view: 'habits' } as Route, label: t('Habits'), icon: 'leaf' as IconName }] : []),
    ...(o.shared ? [{ id: 'feed' as const, route: { view: 'feed' } as Route, label: t('Updates'), icon: 'newspaper' as IconName, badge: o.unreadBadge, note: o.unreadTotal > 0 ? `${formatUnread(o.unreadTotal)} ${t('unread updates')}` : undefined }] : []),
    // Saved locations (task-locations "Locations page"): in More in every mode, never primary.
    { id: 'places', route: { view: 'places' }, label: t('Locations'), icon: 'map-pin' },
    // Automation rules (automation-rules "Rules page"): after Locations in every mode.
    { id: 'rules', route: { view: 'rules' }, label: t('Routines'), icon: 'zap' },
    { id: 'trash', route: { view: 'trash' }, label: t('Trash'), icon: 'trash-2' },
    { id: 'filter', route: { view: 'filter' }, label: t('New view'), icon: 'filter' },
    ...(o.ask ? [{ id: 'ask' as const, route: { view: 'ask' } as Route, label: t('Assistant'), icon: 'message-circle' as IconName }] : []),
  ]
  return all.filter((m) => routeOn(m.route, on))
}

/**
 * The Review entry's marker (weekly-review "Rhythm markers", quiet-sidebar D4): the
 * weekly review in every mode, the Monthly look in Companion and Open Loops first, the
 * Daily check in Open Loops first. One accent dot while something is due, never a
 * badge; `text` names each due rhythm (or when the last review was) for the tooltip,
 * the accessible name and the More menu's description.
 */
function reviewMarker(review: Review | null | undefined, method: MethodMode, today: string): { due: boolean; text: string; marker: ReactNode } {
  // Still loading (undefined, not null): no marker yet, rather than every rhythm due for a moment.
  if (review === undefined) return { due: false, text: t('Review'), marker: null }
  const weeklyDue = reviewDue(review?.completed_at)
  const parts = [
    ...(weeklyDue ? [review?.completed_at ? t('last weekly review {ago}', { ago: reviewAgo(review.completed_at) }) : t('no weekly review yet')] : []),
    ...(method !== 'lists' && monthlyDue(review?.monthly_at) ? [t('the Monthly look is due')] : []),
    ...(method === 'first' && dailyDue(review?.daily_at, today) ? [t('the Daily check is due')] : []),
  ]
  const due = parts.length > 0
  // Close the day (close-the-day D7): "Day closed" for the rest of the local day; a due marker wins and its text names both.
  const closed = review && dayClosed(review, today) ? formatInstant(review.closed_at, 'time') : null
  const text = due
    ? t('Review due · {details}', { details: parts.join('; ') }) + (closed ? `; ${t('the day is closed')}` : '')
    : closed ? t('Day closed, {time}', { time: closed }) : t('Last review {ago}', { ago: reviewAgo(review?.completed_at) })
  return { due, text, marker: due ? <StatusDot label={text} data-review-due /> : null }
}

/**
 * More in Open Loops first (open-loops-method D7, app-shell "Sidebar structure"): the
 * six primary destinations are fixed by the Places, so Upcoming and Calendar join More
 * and the method's own destinations leave it. Promotions are set aside, not cleared.
 */
function firstModeMore(entries: MoreEntry[], calendarMode: Route['view']): MoreEntry[] {
  const primary = new Set(['loop', 'next', 'waiting', 'review'])
  return [
    { id: 'upcoming', route: { view: 'upcoming' }, label: t('Upcoming'), icon: 'calendar-days' },
    { id: 'calendar', route: { view: calendarMode } as Route, label: t('Calendar'), icon: 'calendar-range' },
    ...entries.filter((m) => !primary.has(m.id)),
  ]
}

type PrimaryRow = { id: string; node: ReactNode; view: Route['view'] }

/**
 * The primary destinations as drawn (sidebar-polish D3): outside Open Loops first
 * (`order` not null) the fixed four and the promoted ones follow the user's order; the
 * phone drawer then leaves out what the tab bar holds.
 */
function orderedPrimary(rows: PrimaryRow[], order: string | null, drawer: boolean): PrimaryRow[] {
  const byId = new Map(rows.map((d) => [d.id, d]))
  const ordered = order === null ? rows : orderDestinations(rows.map((d) => d.id as DestinationId), order).map((id) => byId.get(id)!)
  return ordered.filter((d) => !(drawer && TAB_BAR_VIEWS.has(d.view)))
}

/** The destinations the phone tab bar already holds; the drawer leaves them out (phone-v2 D7). */
const TAB_BAR_VIEWS = new Set<Route['view']>(['inbox', 'today', 'upcoming'])

/** The primary destinations (app-shell "Sidebar structure"): by the Places in Open Loops first, else Inbox, Today, Upcoming and Calendar. */
function primaryDestinations(first: boolean, calendarMode: Route['view'], counts: { inbox?: number; today?: number }, reviewDot: ReactNode, reviewText: string): { id: string; route: Route; label: string; icon: IconName; count?: number; badge?: ReactNode; tip?: string }[] {
  const inbox = { id: 'inbox', route: { view: 'inbox' } as Route, label: t('Inbox'), icon: 'inbox' as IconName, count: counts.inbox }
  const today = { id: 'today', route: { view: 'today' } as Route, label: t('Today'), icon: 'calendar-check' as IconName, count: counts.today }
  return first
    ? [
        { id: 'loop', route: { view: 'loop' }, label: t('Loop home'), icon: 'rotate-ccw' }, inbox, today,
        { id: 'next', route: { view: 'next' }, label: t('Next', { context: 'method' }), icon: 'arrow-right' },
        { id: 'waiting', route: { view: 'waiting' }, label: t('Waiting', { context: 'method' }), icon: 'hourglass' },
        { id: 'review', route: { view: 'review' }, label: t('Review'), icon: 'clipboard-check', badge: reviewDot, tip: reviewText },
      ]
    : [inbox, today, { id: 'upcoming', route: { view: 'upcoming' }, label: t('Upcoming'), icon: 'calendar-days' }, { id: 'calendar', route: { view: calendarMode } as Route, label: t('Calendar'), icon: 'calendar-range' }]
}

/** The sidebar's Add task (add-task-button D1): the phone add button's accent mark, the row's quiet tone and the `q` key. The label is a node, so the item does not add a second tooltip in the rail. */
export function AddTaskItem({ collapsed, hint, onClick }: { collapsed: boolean; hint: boolean; onClick: () => void }) {
  const key = keysOf('list.quick-add')
  const label = t('Add task')
  const mark = <span className="flex size-[1.125rem] items-center justify-center rounded-full bg-accent text-on-accent"><Icon name="plus" size={12} /></span>
  return (
    <div className="mb-0.5" data-add-task>
      <Tooltip label={label} shortcut={key} side="right">
        <SidebarItem leading={mark} label={<>{label}</>} collapsed={collapsed} onClick={onClick} aria-keyshortcuts={key}
          badge={hint ? <Kbd k={key} only data-go-hint /> : undefined} data-add-task-button />
      </Tooltip>
    </div>
  )
}

/** More as a menu (sidebar-compact-desktop): one row after the primary destinations, its badge on the row, each destination a menu item. */
export function MoreMenu({ entries, active, collapsed, hints, extra }: {
  entries: MoreEntry[]
  active: boolean
  collapsed: boolean
  hints: boolean
  /** Items after the destinations (the start guide's entry). */
  extra?: ReactNode
}) {
  return (
    <div data-sidebar-more-menu>
      {/* A group heading that opens a menu (sidebar-v2 D7): the heading's type, a chevron, no icon; the rail keeps the ellipsis. */}
      <Menu kind="menu" label={t('More')} namedByContent={!collapsed} title={t('More')} align="start" width="sm:w-64" triggerProps={{ 'aria-current': active ? 'true' : undefined }}
        triggerClassName={collapsed
          ? `flex min-h-8 w-full items-center justify-center rounded-control py-1 ${active ? 'bg-selected text-strong' : 'text-faint hover:bg-hover hover:text-default'}`
          : `mt-2 flex min-h-6 w-full items-center gap-1 rounded-chip px-2 text-start ${SIDEBAR_HEADING} hover:text-muted focus-visible:text-muted ${active ? 'text-strong' : ''}`}
        trigger={collapsed ? <span aria-hidden="true"><Icon name="ellipsis" /></span> : <>
          <span aria-hidden="true"><Icon name="chevron-right" size="xs" /></span>
          <span className="min-w-0 flex-1 truncate">{t('More')}</span>
        </>}>
        {entries.map((m) => (
          <MenuItem key={m.id} icon={m.icon} label={m.label} description={m.note} marker={m.badge}
            shortcut={hints ? GO_KEYS[m.route.view] : undefined} onSelect={() => navigateFromSidebar(m.route)} />
        ))}
        {extra}
      </Menu>
    </div>
  )
}
