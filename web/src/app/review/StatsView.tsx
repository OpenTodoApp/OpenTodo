// Statistics (OpenSpec changes `stats-and-review` and `stats-dashboard`): a dashboard
// of what was done, when, and where the time went, computed on this device from the
// local rows by lib/dashboard.ts. It sends nothing and writes nothing, so it works
// offline and every synced device shows the same numbers, except "keeps slipping",
// which reads this device's own activity record and says so (design D5).
import { type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, Icon, Menu, MenuItem, PageBody, PageHeader, SegmentedControl } from '../../ui'
import { NO_TASK_ROWS, useAllLabels, useAllProjects, useMemberships, useWorkspaceTaskRows } from '../../lib/localData'
import { currentDayStart, formatDate, formatTime, hhmmOf, monthName, weekdayName } from '../../lib/dates'
import { useMe } from '../../lib/sharing'
import { comparisonOf, PERIOD_KINDS, PERIOD_LABELS, periodFor, sharedIds, type DashboardPeriod, type Period } from '../../lib/stats'
import { buildModel, completedAt, completedIn, createdIn, dashboardOf, inShare, labelsUsed, lateIn, timeOf, trackedTasksIn, type Breakdown, type Dashboard, type DashboardModel, type ListedEntry, type Range, type StatRecord } from '../../lib/dashboard'
import { slippingFrom, useSlipRows } from '../../lib/statsSlipping'
import { useFeature } from '../../lib/features'
import { notesHeatmap, type NoteLike } from '../../lib/notesHeatmap'
import { useNoteRows } from '../../lib/noteRows'
import type { Label, Membership, Project, Task, TimeEntry } from '../../lib/types'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { HelpLink } from '../help/HelpLink'
import { setPanelTaskId } from '../panel'
import { currentAddress, returningTo } from '../taskTrail'
import { openTaskTime } from '../task-detail/taskDialogs'
import { entryParts } from '../task-detail/EntryLine'
import { useToday } from '../useViews'
import { navigate, useRoute } from '../router'
import { ChartFigure, DayRow, DotGrid, EmptyPanel, HBars, Heatmap, LineChart, Meter, PANEL_CARD, SparkBars, StatTile, type Cell, type Direction, type HeatDay, type LinePoint } from './charts'
import { Details, group, type DetailData, type DetailItem } from './StatsDetail'
import { formatMinutes } from '../../lib/duration'
import { useLiveEntries, useMinuteNow } from '../../lib/timeEntries'
import { useTimeExport } from './timeExport'
import { groupEntries, type EntryGrouping } from '../../lib/entryGroups'
import { heatColumnLabels, heatMonthRows, heatTableHead, YearOfNotes } from './YearOfNotes'
import { t } from '../../lib/i18n'
import { readEnum, writeString } from '../../lib/deviceStorage'
import { resettable } from '../../lib/moduleState'

const PERIOD_KEY = 'ot.stats.period'
/** The stored period; a value this version no longer offers (the 4 and 12 weeks) opens on this week. */
export function readPeriod(): DashboardPeriod {
  return readEnum(PERIOD_KEY, PERIOD_KINDS, 'this-week')
}
function writePeriod(p: DashboardPeriod): void {
  writeString(PERIOD_KEY, p) // device convenience only
}

/**
 * The period chooser: one button with the period's name that opens the six periods as a menu,
 * in the header's row at every width (phone-stats-period, header-diet).
 */
export function PeriodChooser({ value, onChange }: { value: DashboardPeriod; onChange: (p: DashboardPeriod) => void }) {
  // One menu button with the period's name in the header's row, at every width (header-diet).
  return (
    <Menu kind="menu" label={t('Period')} namedByContent align="end" triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target" triggerProps={{ 'data-period-chooser': value }}
      trigger={<><span className="sr-only">{t('Period')} </span>{PERIOD_LABELS[value]}<Icon name="chevron-down" size="sm" /></>}>
      {PERIOD_KINDS.map((p) => <MenuItem key={p} label={PERIOD_LABELS[p]} checked={p === value} radio data-period={p} onSelect={() => onChange(p)} />)}
    </Menu>
  )
}

// ---------------------------------------------------------------- wording

/** What a period is compared with, in words. */
function versus(kind: DashboardPeriod): string {
  switch (kind) {
    case 'today': return t('vs yesterday')
    case 'this-month': return t('vs last month')
    case 'this-quarter': return t('vs last quarter')
    case 'this-year': return t('vs last year')
    case 'last-week': return t('vs the week before')
    default: return t('vs last week')
  }
}

/** A change in words and a direction, never judged good or bad (D2). */
function change(value: number, previous: number, vs: string, unit: 'percent' | 'points' | 'count' = 'percent', format: (n: number) => string = String): { text: string; direction: Direction } {
  const diff = value - previous
  const direction: Direction = diff > 0 ? 'up' : diff < 0 ? 'down' : 'same'
  if (diff === 0) return { text: t('No change {vs}', { vs }), direction }
  const sign = diff > 0 ? '+' : '−'
  if (unit === 'points') return { text: t('{sign}{n} pts {vs}', { sign, n: Math.abs(diff), vs }), direction }
  if (unit === 'count' || previous === 0) return { text: `${sign}${format(Math.abs(diff))} ${vs}`, direction }
  return { text: `${sign}${Math.round((Math.abs(diff) / previous) * 100)} % ${vs}`, direction }
}

const hourText = (h: number) => `${String(h).padStart(2, '0')}:00`

// ---------------------------------------------------------------- the dashboard

interface Slip {
  task: Task
  moves: number
}

/** The previous period's name, for the tick on a bar and its column (statistics-inspect D5). */
function previousName(kind: DashboardPeriod): string {
  switch (kind) {
    case 'today': return t('Yesterday')
    case 'this-month': return t('Last month')
    case 'this-quarter': return t('Last quarter')
    case 'this-year': return t('Last year')
    case 'last-week': return t('The week before')
    default: return t('Last week')
  }
}

const BREAKDOWN_KEY = 'ot.stats.breakdown'
const BREAKDOWNS = ['project', 'label'] as const

/** How the details word a task: its project, and when it was completed or how long it took (statistics-inspect D4). */
interface Words {
  project: (task: Task) => string
  /** "Tue 13 Oct · 14:20", or "14:20" within one day. */
  when: (rec: StatRecord<Task>, oneDay: boolean) => string
}

function useWords(names: ReadonlyMap<string, string>): Words {
  const dt = useDateTimeFormat().resolved
  return useMemo(() => ({
    project: (task: Task) => (task.project_id ? names.get(task.project_id) ?? t('Project') : t('Inbox')),
    when: (rec: StatRecord<Task>, oneDay: boolean) => {
      const clock = rec.task.completed_at === null ? '' : formatTime(hhmmOf(new Date(rec.task.completed_at)), dt)
      return oneDay ? clock : `${formatDate(rec.day, 'compact', dt)} · ${clock}`
    },
  }), [names, dt])
}

/** How a list words its rows: `project` false when every row is of one project, which the heading names. */
interface Wording { oneDay: boolean; project: boolean }
const meta = (...parts: string[]) => parts.filter(Boolean).join(' · ')
const doneWord = (w: Words, o: Wording) => (x: StatRecord<Task>): DetailItem =>
  ({ key: `d${x.task.id}`, taskId: x.task.id, title: x.task.title, meta: meta(o.project ? w.project(x.task) : '', w.when(x, o.oneDay)) })
const createdWord = (w: Words, o: Wording) => (x: StatRecord<Task>): DetailItem =>
  ({ key: `c${x.task.id}`, taskId: x.task.id, title: x.task.title, meta: meta(o.project ? w.project(x.task) : '', o.oneDay ? '' : formatDate(x.day, 'compact')) })
const trackedWord = (w: Words, o: Pick<Wording, 'project'>) => (x: { task: Task; minutes: number }): DetailItem =>
  ({ key: `t${x.task.id}`, taskId: x.task.id, title: x.task.title, meta: meta(o.project ? w.project(x.task) : '', formatMinutes(x.minutes)) })

interface PanelProps {
  dash: Dashboard
  model: DashboardModel<Task>
  range: Period
  words: Words
}

/** The screen's content for given rows; the view below feeds it live rows. */
export function StatsContent({ tasks, projects, labels = [], memberships, me, today, weekStart, dayStart = 0, period, entries, now, slipping = [], returnTo = null, notes }: {
  tasks: readonly Task[]
  /** Standalone notes, where Notes is on (notes-statistics D4). */
  notes?: readonly NoteLike[]
  projects: readonly Project[]
  labels?: readonly Label[]
  memberships: readonly Membership[]
  me: string | null
  today: string
  weekStart: number
  dayStart?: number
  period: DashboardPeriod
  /** Time entries this device holds (time-tracking); the user's own count. */
  entries?: readonly TimeEntry[]
  now?: number
  /** "Keeps slipping", from this device's activity record. */
  slipping?: readonly Slip[]
  /** The entry opened from the list, back from its task: shown and focused again (D4). */
  returnTo?: OpenedEntry | null
}) {
  // One pass over the rows; a period change only slices it (design D8).
  const model = useMemo(() => buildModel({ tasks, projects, labels, shared: sharedIds(memberships), me, today, weekStart, dayStart, entries, now }),
    [tasks, projects, labels, memberships, me, today, weekStart, dayStart, entries, now])
  const range = useMemo(() => periodFor(period, today, weekStart), [period, today, weekStart])
  const previous = useMemo(() => comparisonOf(range, weekStart), [range, weekStart])
  const dash = useMemo(() => dashboardOf(model, range, previous), [model, range, previous])
  const names = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects])
  const words = useWords(names)
  const vs = versus(period)
  const panel: PanelProps = { dash, model, range, words }
  const noteHeat = useMemo(() => notes && notesHeatmap(notes, {
    today, weekStart, dayStart, shared: sharedIds(memberships), deletedProjects: new Set(projects.filter((p) => p.deleted_at).map((p) => p.id)),
  }), [notes, today, weekStart, dayStart, memberships, projects])
  return (
    // One well of the column surface holds the cards (statistics-inspect D2); its width, not the window's, sets the columns (D1).
    <div className="@container/stats space-y-3" data-stats-content>
      {/* Keyed by the period: a new period starts with no selection and the list's first rows. */}
      <Tiles key={`tiles-${period}`} {...panel} vs={vs} />
      <TimeEntries key={period} entries={dash.entries} tasks={model.tasks} oneDay={period === 'today'} now={now ?? Date.now()} returnTo={returnTo} />
      <div key={`panels-${period}`} className="grid grid-cols-1 gap-3 @min-[40rem]/stats:grid-cols-2 @min-[80rem]/stats:grid-cols-3" data-testid="stats-panels">
        <KeepingUp {...panel} />
        <WhereTimeGoes {...panel} previous={previous} previousName={previousName(period)} />
        <WhenDone {...panel} />
        {/* In three columns these two share the third, stacked; below that they are cells of their own (D1). */}
        <div className="contents @min-[80rem]/stats:flex @min-[80rem]/stats:flex-col @min-[80rem]/stats:gap-3" data-stats-stack>
          <EstimatesPanel dash={dash} />
          <KeepsSlipping slipping={slipping} projectOf={words.project} />
        </div>
        <YearOfDone {...panel} weekStart={weekStart} streak={dash.tiles.streak.current} />
        {noteHeat && <YearOfNotes heat={noteHeat} weekStart={weekStart} />}
      </div>
      <p className="flex flex-wrap items-center gap-2 px-2 text-meta text-muted" data-testid="stats-local">
        {range.start === range.end
          ? t('{date}. Computed on this device; nothing is sent anywhere.', { date: formatDate(range.start, 'long') })
          : t('{date} – {date2}. Computed on this device; nothing is sent anywhere.', { date: formatDate(range.start, 'long'), date2: formatDate(range.end, 'long') })}
        <HelpLink screen="stats" topic={t('Statistics')} />
      </p>
    </div>
  )
}

/** Rows the time entries list shows first, and how many more each "Show more" adds (statistics-time-entries D5). */
export const ENTRIES_FIRST = 10
export const ENTRIES_STEP = 50

/** An entry opened from the list: which, and how many rows were shown (D4). */
export interface OpenedEntry { id: string; shown: number; address: string }
/**
 * The entry last opened from the list. Statistics honours it only on the return
 * `taskTrail` reports to the same address, and drops it as soon as it has been read,
 * so leaving the task some other way and coming back later opens as usual.
 */
let opened: OpenedEntry | null = null
resettable('statsOpenedEntry', () => { opened = null })

/** The opened entry if this render is the return to `address`, else null. Pure: the screen drops it once mounted. */
function openedOnReturn(address: string): OpenedEntry | null {
  return opened && opened.address === address && returningTo(address) ? opened : null
}

/**
 * "Time entries" (statistics-time-entries): the period's own entries, newest first, as
 * the Tracked tile counts them; a row opens its task on the Time tab, where it is edited.
 * Left out when the period has none: the Tracked tile already reads 0m (D2).
 */
const ENTRIES_BY_KEY = 'ot.stats.entries-by'
const ENTRY_GROUPINGS: readonly EntryGrouping[] = ['entry', 'task', 'parent']

function TimeEntries({ entries, tasks, oneDay, now, returnTo }: { entries: readonly ListedEntry[]; tasks: ReadonlyMap<string, Task>; oneDay: boolean; now: number; returnTo: OpenedEntry | null }) {
  const dt = useDateTimeFormat()
  // Grouped by task or by top-level task (#4244), remembered on the device.
  const [by, setBy] = useState<EntryGrouping>(() => readEnum(ENTRIES_BY_KEY, ENTRY_GROUPINGS, 'entry'))
  const grouped = useMemo(() => (by === 'entry' ? null : groupEntries(entries, tasks, by)), [entries, tasks, by])
  const [shown, setShown] = useState(() => Math.max(ENTRIES_FIRST, returnTo?.shown ?? 0))
  const list = useRef<HTMLUListElement>(null)
  // After "Show more": focus to the first row it added, since the button may be gone (D8).
  const firstNew = useRef<number | null>(null)
  useEffect(() => {
    if (!returnTo) return
    // The entry may be gone (deleted in the Time tab): then the page's heading, as on any open.
    const row = list.current?.querySelector<HTMLElement>(`[data-entry-id="${CSS.escape(returnTo.id)}"]`)
    ;(row ?? document.querySelector<HTMLElement>('[data-stats-page] [data-page-title], [data-stats-page] h1'))?.focus()
  }, [returnTo])
  useEffect(() => {
    if (firstNew.current === null) return
    list.current?.querySelectorAll<HTMLElement>('[data-entry-id]')[firstNew.current]?.focus()
    firstNew.current = null
  }, [shown])
  if (entries.length === 0) return null
  const title = t('Time entries')
  const rest = entries.length - shown
  return (
    <section className={`${PANEL_CARD} col-span-full`} aria-labelledby="stats-entries-h" data-panel="entries">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id="stats-entries-h" className="text-body font-semibold text-strong">{title}</h2>
        <SegmentedControl label={t('Group by')} value={by} onChange={(v) => { setBy(v); writeString(ENTRIES_BY_KEY, v) }} data-entries-by
          options={[{ id: 'entry', label: t('Entries') }, { id: 'task', label: t('Tasks') }, { id: 'parent', label: t('Top-level tasks') }]} />
      </div>
      {grouped ? (
        <ul className="grid grid-cols-1 gap-x-6 @min-[64rem]/stats:grid-cols-2" aria-label={title} data-entry-groups>
          {grouped.map((g) => (
            <li key={g.taskId} className="min-w-0 border-t border-(--ot-border)">
              <a href={`/task/${encodeURIComponent(g.taskId)}`} data-task-id={g.taskId} data-entry-group={g.taskId}
                className="touch-target block rounded-control px-1 py-2 text-body hover:bg-sunken focus-visible:outline-2 focus-visible:outline-focus"
                onClick={(e) => {
                  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                  e.preventDefault()
                  openTaskTime(g.taskId)
                }}>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-default">{tasks.get(g.taskId)?.title || t('Untitled')}</span>
                  <span className="sr-only">, </span>
                  <span className="shrink-0 tabular-nums text-default" data-group-duration>{formatMinutes(g.minutes)}</span>
                </span>
                <span className="sr-only">, </span>
                <span className="block text-meta text-muted" data-group-meta>
                  {g.subtasks ? t('{n, plural, one {# entry, with subtasks} other {# entries, with subtasks}}', { n: g.entries }) : t('{n, plural, one {# entry} other {# entries}}', { n: g.entries })}
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : <>
      {/* From 64 rem of content the rows flow in two columns, row by row (statistics-inspect D1). */}
      <ul ref={list} className="grid grid-cols-1 gap-x-6 @min-[64rem]/stats:grid-cols-2" aria-label={title}>
        {entries.slice(0, shown).map(({ entry }) => {
          const task = tasks.get(entry.task_id)
          const line = entryParts(entry, now, dt.resolved)
          const taskTitle = task?.title || t('Untitled')
          return (
            <li key={entry.id} className="min-w-0 border-t border-(--ot-border)">
              <a href={`/task/${encodeURIComponent(entry.task_id)}`} data-task-id={entry.task_id} data-entry-id={entry.id} data-running={line.running || undefined}
                className="touch-target block rounded-control px-1 py-2 text-body hover:bg-sunken focus-visible:outline-2 focus-visible:outline-focus"
                onClick={(e) => {
                  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                  e.preventDefault()
                  opened = { id: entry.id, shown, address: currentAddress() }
                  openTaskTime(entry.task_id)
                }}>
                {/* The visible text is the link's name (WCAG 2.5.3): hidden separators keep its parts apart, and
                    "running" is said in words beside the "–now" that shows it. */}
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-default" data-entry-title>{taskTitle}</span>
                  <span className="sr-only">, </span>
                  <span className="shrink-0 tabular-nums text-default" data-entry-duration>{line.duration}</span>
                </span>
                <span className="sr-only">, </span>
                <span className="flex min-w-0 gap-x-2 text-meta text-muted">
                  <span className="shrink-0 tabular-nums" data-entry-span>{oneDay ? line.span : `${line.dayText} · ${line.span}`}{line.running && <span className="sr-only">, {t('running')}</span>}</span>
                  {entry.note && <><span className="sr-only">, </span><span className="user-text min-w-0 truncate" data-entry-note>{entry.note}</span></>}
                </span>
              </a>
            </li>
          )
        })}
      </ul>
      {rest > 0 && (
        <Button variant="ghost" size="sm" className="mt-2 self-start" onClick={() => { firstNew.current = shown; setShown((n) => n + ENTRIES_STEP) }} data-entries-more>
          {t('{n, plural, one {Show # more} other {Show # more}}', { n: Math.min(rest, ENTRIES_STEP) })}
        </Button>
      )}
      </>}
    </section>
  )
}

type TileKey = 'done' | 'on-time' | 'tracked'

function Tiles({ dash, model, range, words, vs }: PanelProps & { vs: string }) {
  const { done, onTime, streak, tracked } = dash.tiles
  const [chosen, setOpen] = useState<TileKey | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const oneDay = range.start === range.end
  // A tile is a toggle only while something is behind it; one that stops being one closes (statistics-inspect review).
  const has: Record<TileKey, boolean> = { done: done.value > 0, 'on-time': onTime.late > 0, tracked: tracked.minutes > 0 }
  const open = chosen && has[chosen] ? chosen : null
  const stale = chosen !== null && !has[chosen]
  useEffect(() => { if (stale) setOpen(null) }, [stale])
  const toggle = (k: TileKey) => setOpen((o) => (o === k ? null : k))
  const close = () => setOpen(null)
  const tileKeys = (k: TileKey) => (e: KeyboardEvent) => { if (e.key === 'Escape' && open === k) { e.preventDefault(); close() } }
  const trackedNote = [
    tracked.estimate > 0 ? t('against {time} estimated', { time: formatMinutes(tracked.estimate) }) : '',
    tracked.noEstimate > 0 ? t('{n, plural, one {# tracked task has no estimate} other {# tracked tasks have no estimate}}', { n: tracked.noEstimate }) : '',
  ].filter(Boolean).join(' · ')
  // The shapes (statistics-inspect D3): the period's buckets, left out for one day; the last 14 days of the streak.
  const buckets = dash.keepingUp.length > 1 ? dash.keepingUp : null
  const days = dash.heatmap.weeks.flat().filter((d): d is HeatDay => d !== null).slice(-14).map((d) => d.count > 0)
  const detailId = 'stats-tile-details'
  // The rows behind the open tile, found once per model, period and tile; worded only as far as shown.
  const rows = useMemo(() => (open === 'done' ? { done: completedIn(model, range) } : open === 'on-time' ? { late: lateIn(model, range) } : open === 'tracked' ? { tracked: trackedTasksIn(model, range) } : null), [open, model, range])
  const wording = { oneDay, project: true }
  const detail: DetailData | null = !rows ? null
    : rows.done ? { key: 'tile:done', id: detailId, title: `${t('Done')} · ${rows.done.length}`, groups: [group(rows.done, doneWord(words, wording))], onClose: close }
      : rows.late ? {
        key: 'tile:on-time', id: detailId,
        title: t('{n, plural, one {# completed after its due date} other {# completed after their due date}}', { n: rows.late.length }),
        groups: [group(rows.late, ({ record, days: n }) => ({ key: `l${record.task.id}`, taskId: record.task.id, title: record.task.title, meta: meta(words.project(record.task), t('{n, plural, one {# day late} other {# days late}}', { n })) }))],
        onClose: close,
      }
        : rows.tracked ? { key: 'tile:tracked', id: detailId, title: `${t('Tracked')} · ${formatMinutes(tracked.minutes)}`, groups: [group(rows.tracked, trackedWord(words, wording))], onClose: close } : null
  const toggleProps = (k: TileKey) => (has[k] ? { open: open === k, onToggle: () => toggle(k), onKeyDown: tileKeys(k), controls: detailId } : {})
  return (
    <div ref={box} data-stats-tiles-block>
      <dl className="grid grid-cols-1 gap-3 @min-[21.25rem]/stats:grid-cols-2 @min-[40rem]/stats:grid-cols-4" data-testid="stats-tiles">
        <StatTile roomy testId="done" label={t('Done')} value={String(done.value)} change={change(done.value, done.previous, vs)}
          shape={buckets && <SparkBars values={buckets.map((b) => b.done)} />} {...toggleProps('done')} />
        {onTime.value === null
          ? <StatTile roomy testId="on-time" label={t('On time')} value="–" note={t('No due dates in this period')} />
          : <StatTile roomy testId="on-time" label={t('On time')} value={`${onTime.value} %`}
            change={onTime.previous === null ? undefined : change(onTime.value, onTime.previous, vs, 'points')}
            note={t('{n, plural, one {of # task with a due date} other {of # tasks with a due date}}', { n: onTime.dated })}
            shape={<Meter percent={onTime.value} />} {...toggleProps('on-time')} />}
        <StatTile roomy testId="streak" label={t('Streak')} value={t('{n, plural, one {# day} other {# days}}', { n: streak.current })}
          note={t('Best: {n, plural, one {# day} other {# days}} in the last 53 weeks', { n: streak.best })}
          shape={<DayRow days={days} />} />
        <StatTile roomy testId="tracked" label={t('Tracked')} value={formatMinutes(tracked.minutes)}
          change={tracked.minutes === 0 && tracked.previous === 0 ? undefined : change(tracked.minutes, tracked.previous, vs, 'percent', formatMinutes)}
          note={trackedNote || undefined}
          shape={buckets && tracked.minutes > 0 && <SparkBars values={buckets.map((b) => b.minutes)} />} {...toggleProps('tracked')} />
      </dl>
      {/* One surface: the details are a card of their own on the well, not a well inside a card. */}
      <Details data={detail} className="surface-card mt-3 p-2" returnFocus={() => box.current?.querySelector<HTMLElement>(`[data-tile-toggle="${open}"]`) ?? null} />
    </div>
  )
}

/**
 * A selection in a panel, kept by what it names (a day, a project or label id, a weekday and
 * hour), never by its position: after a sync or a new week the same key finds its mark again,
 * or the selection ends if it is gone (statistics-inspect review).
 */
function useSelection<K extends string>(cellOf: (key: K) => Cell | null, keyOf: (cell: Cell) => K) {
  const [key, setKey] = useState<K | null>(null)
  const selected = key === null ? null : cellOf(key)
  useEffect(() => { if (key !== null && selected === null) setKey(null) }, [key, selected])
  return {
    key: selected ? key : null,
    selected,
    onSelect: (cell: Cell | null) => setKey(cell ? keyOf(cell) : null),
    clear: () => setKey(null),
  }
}

function KeepingUp({ dash, model, range, words }: PanelProps) {
  const title = t('Am I keeping up?')
  const buckets = dash.keepingUp
  const pick = useSelection((start: string) => { const c = buckets.findIndex((b) => b.start === start); return c < 0 ? null : { r: 0, c } }, (cell) => buckets[cell.c].start)
  const short = range.kind === 'this-week' || range.kind === 'last-week'
  const points: LinePoint[] = buckets.map((b) => ({
    a: b.done, b: b.created,
    label: range.unit === 'month' ? monthName(b.start, 'short') : short ? weekdayName(new Date(`${b.start}T12:00:00Z`).getUTCDay(), 'short') : formatDate(b.start, 'compact'),
    name: range.unit === 'month' ? monthName(b.start, 'long', true) : range.unit === 'week' ? t('Week of {date}', { date: formatDate(b.start, 'long') }) : formatDate(b.start, 'heading'),
  }))
  const bucket = pick.selected ? buckets[pick.selected.c] : undefined
  const rows = useMemo(() => (bucket ? { done: completedIn(model, bucket), created: createdIn(model, bucket) } : null), [bucket, model])
  const done = points.reduce((n, p) => n + p.a, 0)
  const created = points.reduce((n, p) => n + p.b, 0)
  const span = '@min-[80rem]/stats:col-span-2'
  if (done === 0 && created === 0) {
    return <EmptyPanel title={title} testId="keeping-up" className={span}>{t('Nothing completed or created in this period yet.')}</EmptyPanel>
  }
  // One day is one point per line: its two counts read as a sentence (statistics-time-entries D6).
  if (range.kind === 'today') {
    return (
      <section className={`${PANEL_CARD} ${span}`} aria-label={title} data-panel="keeping-up" data-one-day>
        <h2 className="text-body font-semibold text-strong">{title}</h2>
        <p className="mt-1 text-meta text-muted">{t('{done, plural, one {# completed} other {# completed}} and {created, plural, one {# created} other {# created}} today.', { done, created })}</p>
      </section>
    )
  }
  const best = points.reduce((a, p) => (p.a > a.a ? p : a), points[0])
  const summary = t('{done} completed and {created} created in this period; most completed: {name}, {n}.', { done, created, name: best.name, n: best.a })
  const detail: DetailData | null = bucket && rows && pick.key ? (() => {
    const wording = { oneDay: bucket.start === bucket.end, project: true }
    return {
      key: `bucket:${pick.key}`,
      title: `${points[pick.selected!.c].name} · ${t('{a} completed, {b} created', { a: bucket.done, b: bucket.created })}`,
      groups: [group(rows.done, doneWord(words, wording), t('Completed')), group(rows.created, createdWord(words, wording), t('Created'))],
      onClose: pick.clear,
    }
  })() : null
  return (
    <ChartFigure title={title} summary={summary} testId="keeping-up" className={span} detail={detail} fill
      table={{ head: [t('Period'), t('Completed'), t('Created')], rows: points.map((p) => [p.name, String(p.a), String(p.b)]) }}>
      <LineChart points={points} aName={t('Completed')} bName={t('Created')} summary={summary} selected={pick.selected} onSelect={pick.onSelect}
        canSelect={(_r, c) => (buckets[c]?.done ?? 0) + (buckets[c]?.created ?? 0) > 0} />
    </ChartFigure>
  )
}

function WhereTimeGoes({ model, range, words, previous, previousName: prevName }: PanelProps & { previous: Range; previousName: string }) {
  const title = t('Where does my time go?')
  const [stored, setStored] = useState<Breakdown>(() => readEnum(BREAKDOWN_KEY, BREAKDOWNS, 'project'))
  const offered = useMemo(() => labelsUsed(model, range), [model, range])
  const by: Breakdown = offered ? stored : 'project'
  const { kind, rows } = useMemo(() => timeOf(model, range, by, previous), [model, range, by, previous])
  const pick = useSelection((id: string) => { const r = rows.findIndex((x) => x.id === id); return r < 0 ? null : { r, c: 0 } }, (cell) => rows[cell.r].id)
  const share = pick.selected ? rows[pick.selected.r] : undefined
  const tasksOf = useMemo(() => {
    if (!share) return null
    const keep = (task: Task) => inShare(model, by, share, task)
    return kind === 'tracked' ? { tracked: trackedTasksIn(model, range, keep) } : { done: completedIn(model, range, (x) => keep(x.task)) }
  }, [share, model, range, by, kind])
  const choose = (b: Breakdown) => { pick.clear(); setStored(b); writeString(BREAKDOWN_KEY, b) }
  const head = offered && (
    <SegmentedControl label={t('Group by')} value={by} onChange={choose} data-breakdown
      options={[{ id: 'project', label: t('Projects') }, { id: 'label', label: t('Labels') }]} />
  )
  if (rows.length === 0) return <EmptyPanel title={title} testId="time">{t('No time tracked and nothing completed in this period.')}</EmptyPanel>
  // Without tracked time the bars count completed tasks, and say so in each value (quiet-interface).
  const text = (v: number) => (kind === 'tracked' ? formatMinutes(v) : t('{n, plural, one {# task} other {# tasks}}', { n: v }))
  const bars = rows.map((r) => ({ label: r.name, value: r.value, text: text(r.value), previous: r.previous, previousText: r.previous === undefined ? undefined : text(r.previous) }))
  const values = bars.map((b) => `${b.label} ${b.text}`).join(', ')
  const summary = kind === 'tracked'
    ? (by === 'label' ? t('Tracked time per label: {values}.', { values }) : t('Tracked time per project: {values}.', { values }))
    : (by === 'label' ? t('Completed tasks per label: {values}.', { values }) : t('Completed tasks per project: {values}.', { values }))
  // A project's own list names the project once, in its heading; "Other" and labels keep it per row.
  const wording = { oneDay: range.start === range.end, project: by === 'label' || share?.id === 'other' }
  const detail: DetailData | null = share && tasksOf && pick.key ? {
    key: `share:${by}:${pick.key}`,
    title: `${share.name} · ${text(share.value)}`,
    groups: [tasksOf.tracked ? group(tasksOf.tracked, trackedWord(words, wording)) : group(tasksOf.done ?? [], doneWord(words, wording))],
    onClose: pick.clear,
  } : null
  return (
    <ChartFigure title={title} summary={summary} testId="time" head={head} detail={detail}
      table={{ head: [by === 'label' ? t('Label') : t('Project'), kind === 'tracked' ? t('Tracked') : t('Completed'), prevName], rows: bars.map((b) => [b.label, b.text, b.previousText ?? '–']) }}>
      <HBars bars={bars} summary={summary} previousName={prevName} selected={pick.selected} onSelect={pick.onSelect} />
    </ChartFigure>
  )
}

function YearOfDone({ dash, model, words, weekStart, streak }: PanelProps & { weekStart: number; streak: number }) {
  const title = t('A year of done tasks')
  const { weeks, total, busiest } = dash.heatmap
  // Kept by its date: a new week shifts the columns, not the day selected.
  const pick = useSelection((date: string) => {
    for (let c = 0; c < weeks.length; c++) { const r = weeks[c].findIndex((d) => d?.date === date); if (r >= 0) return { r, c } }
    return null
  }, (cell) => weeks[cell.c][cell.r]!.date)
  const tip = useCallback((d: HeatDay) => t('{date}: {n} completed', { date: formatDate(d.date, 'long'), n: d.count }), [])
  const canSelect = useCallback((r: number, c: number) => (weeks[c]?.[r]?.count ?? 0) > 0, [weeks])
  const day = pick.selected ? weeks[pick.selected.c]?.[pick.selected.r] ?? null : null
  const rows = useMemo(() => (day ? completedIn(model, { start: day.date, end: day.date }) : null), [day, model])
  const summary = busiest
    ? t('{total} completed in the last 53 weeks; busiest day {date} with {n}; current streak {streak, plural, one {# day} other {# days}}.', { total, date: formatDate(busiest.date, 'long'), n: busiest.count, streak })
    : t('Nothing completed in the last 53 weeks.')
  const detail: DetailData | null = day && rows && day.count > 0 ? {
    key: `day:${day.date}`, title: tip(day), groups: [group(rows, doneWord(words, { oneDay: true, project: true }))], onClose: pick.clear,
  } : null
  return (
    <ChartFigure title={title} summary={summary} className="col-span-full" testId="heatmap" detail={detail}
      table={{ head: heatTableHead(), rows: heatMonthRows(weeks) }}>
      <Heatmap weeks={weeks} tip={tip} summary={summary} columnLabels={heatColumnLabels(weeks)} selected={pick.selected} onSelect={pick.onSelect} canSelect={canSelect}
        rowLabels={Array.from({ length: 7 }, (_, i) => weekdayName((weekStart + i) % 7, 'short'))} />
    </ChartFigure>
  )
}

function WhenDone({ dash, model, range, words }: PanelProps) {
  const grid = dash.hours
  const title = t('When do I get things done?')
  const pick = useSelection((key: string) => {
    const [wd, h] = key.split(':').map(Number)
    const r = grid.weekdays.indexOf(wd)
    const c = grid.hours.indexOf(h)
    return r < 0 || c < 0 || grid.counts[r][c] === 0 ? null : { r, c }
  }, (cell) => `${grid.weekdays[cell.r]}:${grid.hours[cell.c]}`)
  const tip = useCallback((r: number, c: number) => t('{day} {hour}: {n} completed', { day: weekdayName(grid.weekdays[r], 'long'), hour: hourText(grid.hours[c]), n: grid.counts[r][c] }), [grid])
  const sel = pick.selected
  const rows = useMemo(() => {
    if (!pick.key) return null
    const [wd, h] = pick.key.split(':').map(Number)
    return completedAt(model, range, wd, h)
  }, [pick.key, model, range])
  const span = '@min-[80rem]/stats:col-span-2'
  if (grid.total === 0) return <EmptyPanel title={title} testId="hours" className={span}>{t('Complete a few tasks in this period to see when you work best.')}</EmptyPanel>
  let best = { r: 0, c: 0 }
  grid.counts.forEach((row, r) => row.forEach((n, c) => { if (n > grid.counts[best.r][best.c]) best = { r, c } }))
  const summary = t('{total} completions by weekday and hour; most often on {day} at {hour}.', { total: grid.total, day: weekdayName(grid.weekdays[best.r], 'long'), hour: hourText(grid.hours[best.c]) })
  const detail: DetailData | null = sel && rows && pick.key ? {
    key: `hour:${pick.key}`, title: tip(sel.r, sel.c), groups: [group(rows, doneWord(words, { oneDay: range.start === range.end, project: true }))], onClose: pick.clear,
  } : null
  return (
    <ChartFigure title={title} summary={summary} testId="hours" className={span} detail={detail} fill
      table={{ head: [t('Day'), ...grid.hours.map(hourText)], rows: grid.counts.map((row, r) => [weekdayName(grid.weekdays[r], 'long'), ...row.map(String)]) }}>
      <DotGrid counts={grid.counts} max={grid.max} tip={tip} summary={summary} selected={pick.selected} onSelect={pick.onSelect}
        rowLabels={grid.weekdays.map((d) => weekdayName(d, 'short'))} columnLabels={grid.hours.map((h) => String(h).padStart(2, '0'))} />
    </ChartFigure>
  )
}

const times = (ratio: number) => `${ratio.toFixed(1)}×`

function EstimatesPanel({ dash }: { dash: Dashboard }) {
  const title = t('How good are my estimates?')
  const e = dash.estimates
  const fill = '@min-[80rem]/stats:flex-1'
  if (!e.ok) {
    return <EmptyPanel title={title} testId="estimates" className={fill}>{t('Needs at least three completed tasks with an estimate and tracked time; {n} so far.', { n: e.count })}</EmptyPanel>
  }
  const sentence = t('Most tasks take {ratio} their estimate ({n} tasks).', { ratio: times(e.median), n: e.count })
  const bars = e.groups.map((g) => ({ label: g.kind === 'label' ? `@${g.name}` : g.name, value: g.median, text: times(g.median) }))
  const summary = bars.length ? `${sentence} ${t('Furthest from the estimate: {values}.', { values: bars.map((b) => `${b.label} ${b.text}`).join(', ') })}` : sentence
  return (
    <ChartFigure title={title} summary={summary} testId="estimates" className={fill}
      table={{ head: [t('Group'), t('Tracked ÷ estimate'), t('Tasks')], rows: [[t('All tasks'), times(e.median), String(e.count)], ...e.groups.map((g, i) => [bars[i].label, bars[i].text, String(g.count)])] }}>
      <p className="mb-3 text-body text-default" data-estimate-median>{sentence}</p>
      {bars.length > 0 && <HBars bars={bars} summary={summary} />}
    </ChartFigure>
  )
}

function KeepsSlipping({ slipping, projectOf }: { slipping: readonly Slip[]; projectOf: (task: Task) => string }) {
  const title = t('What keeps slipping?')
  const note = t("Based on this device's history")
  // Both columns in two, its share of the third in three (statistics-inspect D1).
  const span = '@min-[40rem]/stats:col-span-2 @min-[80rem]/stats:flex-1'
  if (slipping.length === 0) {
    return <EmptyPanel title={title} testId="slipping" className={span}>{t('No open task was moved later three times or more in the last 90 days, on this device.')}</EmptyPanel>
  }
  return (
    <section className={`${PANEL_CARD} ${span}`} aria-label={title} data-panel="slipping">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-body font-semibold text-strong">{title}</h2>
        <p className="text-meta text-muted">{note}</p>
      </div>
      <ul className="divide-y divide-(--ot-border)">
        {slipping.map(({ task, moves }) => (
          <li key={task.id}>
            <button type="button" className="touch-target flex w-full flex-wrap items-baseline justify-between gap-x-3 rounded-control px-1 py-2 text-start text-body hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus"
              onClick={() => setPanelTaskId(task.id)} data-slipping={task.id}>
              <span className="min-w-0 truncate text-default">{task.title}</span>
              <span className="text-meta text-muted">{t('{project} · moved {n, plural, one {# time} other {# times}}', { project: projectOf(task), n: moves })}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function StatsView() {
  const today = useToday()
  const weekStart = useDateTimeFormat().resolved.weekStart
  // The current workspace's tasks, every shown workspace's in All workspaces (#3209).
  const { tasks, outside } = useWorkspaceTaskRows()
  const notes = useNoteRows()
  const notesOn = useFeature('notes')
  // Deleted projects too: their tasks are in the Trash with them and must not count.
  const projects = useAllProjects()
  const labels = useAllLabels()
  const memberships = useMemberships()
  const me = useMe()
  const liveEntries = useLiveEntries()
  const entries = useMemo(() => (outside.size ? liveEntries.filter((e) => !outside.has(e.task_id)) : liveEntries), [liveEntries, outside])
  const now = useMinuteNow(entries.some((e) => e.ended_at === null))
  // This device's due-date changes, read once per open (design D5, D8).
  const read = useSlipRows()
  const rows = useMemo(() => read ?? [], [read])
  // The panels wait for the tasks and this device's date changes: panels that fill in stages move the page (ux-fixes-phone, audit M12).
  const ready = tasks !== NO_TASK_ROWS && read !== null
  const slipping = useMemo(() => slippingFrom(rows, { tasks, projects, shared: sharedIds(memberships), me }, Date.now()), [rows, tasks, projects, memberships, me])
  // `/stats?period=today` opens on that period without remembering it; a choice is remembered
  // and drops it from the address (statistics "Opening Statistics on a period", D7).
  const route = useRoute()
  const addressed = route.view === 'stats' ? route.period : undefined
  const [stored, setStored] = useState<DashboardPeriod>(readPeriod)
  const period = addressed ?? stored
  const choose = (p: DashboardPeriod) => {
    setReturnTo(null) // the return applies to the period it came back to
    setStored(p)
    writePeriod(p)
    if (addressed) navigate({ view: 'stats' }, { replace: true })
  }
  const exportCsv = useTimeExport(entries, tasks, projects, period, today, weekStart)
  const title = useRef<HTMLHeadingElement>(null)
  // Back from a task opened from the list: that entry is focused instead of the heading (D4).
  const [returnTo, setReturnTo] = useState(() => openedOnReturn(currentAddress()))
  const returning = useRef(returnTo !== null)
  // Used or stale, it is gone once the screen is up: a later visit opens as usual.
  useEffect(() => { opened = null }, [])
  // The heading takes focus, so Tab reaches the period chooser first (statistics "Keyboard"),
  // unless a return is pending: then the list focuses its row once it has rendered.
  useEffect(() => { if (!returning.current) title.current?.focus() }, [])
  const chooser = <PeriodChooser value={period} onChange={choose} />
  const exportItem = <MenuItem label={t('Export time entries')} icon="download" description={t('A CSV of the period, made on this device')} onSelect={exportCsv} data-export-time />
  return (
    <PageBody width="full" className="max-w-[100rem]" data-stats-page>
      {/* One row: the title, the period button and the page's menu (header-diet). */}
      <PageHeader title={t('Statistics')} titleRef={title} titleTabIndex={-1} actions={chooser} barActions overflow={exportItem} />
      {ready && <StatsContent tasks={tasks} projects={projects} labels={labels} memberships={memberships} me={me} today={today} weekStart={weekStart}
        dayStart={currentDayStart()} entries={entries} now={now} period={period} slipping={slipping} returnTo={returnTo} notes={notesOn ? notes : undefined} />}
    </PageBody>
  )
}
