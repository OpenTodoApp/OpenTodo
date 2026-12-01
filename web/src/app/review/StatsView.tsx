// Statistics (OpenSpec changes `stats-and-review` and `stats-dashboard`): a dashboard
// of what was done, when, and where the time went, computed on this device from the
// local rows by lib/dashboard.ts. It sends nothing and writes nothing, so it works
// offline and every synced device shows the same numbers, except "keeps slipping",
// which reads this device's own activity record and says so (design D5).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, DESKTOP_HEADER_QUERY, Icon, Menu, MenuItem, PageBody, PageHeader, SegmentedControl, useMediaQuery, useNarrow } from '../../ui'
import { NO_TASK_ROWS, useAllLabels, useAllProjects, useAllTaskRows, useMemberships } from '../../lib/localData'
import { currentDayStart, formatDate, monthName, weekdayName } from '../../lib/dates'
import { useMe } from '../../lib/sharing'
import { comparisonOf, PERIOD_KINDS, PERIOD_LABELS, periodFor, sharedIds, type DashboardPeriod, type Period } from '../../lib/stats'
import { buildModel, dashboardOf, type Dashboard, type HourGrid, type ListedEntry } from '../../lib/dashboard'
import { slippingFrom, useSlipRows } from '../../lib/statsSlipping'
import type { Label, Membership, Project, Task, TimeEntry } from '../../lib/types'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { HelpLink } from '../help/HelpLink'
import { setPanelTaskId } from '../panel'
import { currentAddress, returningTo } from '../taskTrail'
import { openTaskOnTab } from '../task-detail/taskTab'
import { entryParts } from '../task-detail/EntryLine'
import { useToday } from '../useViews'
import { navigate, useRoute } from '../router'
import { ChartFigure, DotGrid, EmptyPanel, HBars, Heatmap, LineChart, StatTile, type Direction, type HeatDay, type LinePoint } from './charts'
import { formatMinutes } from '../../lib/duration'
import { useLiveEntries, useMinuteNow } from '../../lib/timeEntries'
import { useTimeExport } from './timeExport'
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
 * The column the six periods need side by side, each label whole: French, the longest
 * locale, fits from 58 rem with the page's padding, at any text size (the limit scales with rem).
 * Measured with Today added (statistics-time-entries D6), Chromium: the French group is 53.3 rem
 * wide (Italian 52.7, English 35.1), and the page's padding and the menu take 4 rem.
 */
const PERIOD_ROW_REM = 58

/**
 * The period chooser: a radio group with roving focus; the arrow keys change the period.
 * Below 768 px it is one button with the period's name that opens the six as a menu
 * (phone-stats-period), as the calendar's views are, so it shares its row with the page's menu.
 * `narrow`: the same button in a column narrower than `PERIOD_ROW_REM` (tablet-header-room).
 */
export function PeriodChooser({ value, onChange, narrow = false }: { value: DashboardPeriod; onChange: (p: DashboardPeriod) => void; narrow?: boolean }) {
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  if (!desktop || narrow) {
    return (
      <Menu kind="menu" label={t('Period')} namedByContent align="start" triggerClassName="ui-btn ui-btn--ghost ui-btn--sm" triggerProps={{ 'data-period-chooser': value }}
        trigger={<><span className="sr-only">{t('Period')} </span>{PERIOD_LABELS[value]}<Icon name="chevron-down" size="sm" /></>}>
        {PERIOD_KINDS.map((p) => <MenuItem key={p} label={PERIOD_LABELS[p]} checked={p === value} radio data-period={p} onSelect={() => onChange(p)} />)}
      </Menu>
    )
  }
  return (
    <SegmentedControl label={t('Period')} value={value} onChange={onChange} data-period-chooser=""
      options={PERIOD_KINDS.map((p) => ({ id: p, label: PERIOD_LABELS[p] }))} />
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

/** The screen's content for given rows; the view below feeds it live rows. */
export function StatsContent({ tasks, projects, labels = [], memberships, me, today, weekStart, dayStart = 0, period, entries, now, slipping = [], returnTo = null }: {
  tasks: readonly Task[]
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
  const dash = useMemo(() => dashboardOf(model, range, comparisonOf(range, weekStart)), [model, range, weekStart])
  const names = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects])
  const vs = versus(period)
  return (
    <div className="space-y-4" data-stats-content>
      <Tiles dash={dash} vs={vs} />
      <TimeEntries key={period} entries={dash.entries} tasks={model.tasks} oneDay={period === 'today'} now={now ?? Date.now()} returnTo={returnTo} />
      <div className="grid grid-cols-1 gap-x-8 lg:grid-cols-2" data-testid="stats-panels">
        <KeepingUp dash={dash} range={range} />
        <WhereTimeGoes dash={dash} />
        <YearOfDone dash={dash} weekStart={weekStart} streak={dash.tiles.streak.current} />
        <WhenDone grid={dash.hours} />
        <EstimatesPanel dash={dash} />
        <KeepsSlipping slipping={slipping} projectOf={(task) => (task.project_id ? names.get(task.project_id) ?? t('Project') : t('Inbox'))} />
      </div>
      <p className="flex flex-wrap items-center gap-2 text-meta text-muted" data-testid="stats-local">
        {range.start === range.end
          ? t('{date}. Computed on this device from your tasks; nothing is sent anywhere.', { date: formatDate(range.start, 'long') })
          : t('{date} – {date2}. Computed on this device from your tasks; nothing is sent anywhere.', { date: formatDate(range.start, 'long'), date2: formatDate(range.end, 'long') })}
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
function TimeEntries({ entries, tasks, oneDay, now, returnTo }: { entries: readonly ListedEntry[]; tasks: ReadonlyMap<string, Task>; oneDay: boolean; now: number; returnTo: OpenedEntry | null }) {
  const dt = useDateTimeFormat()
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
    <section className="ui-section-flat ui-panel-flat min-w-0" aria-labelledby="stats-entries-h" data-panel="entries">
      <h2 id="stats-entries-h" className="mb-2 text-body font-semibold text-default">{title}</h2>
      <ul ref={list} className="divide-y divide-(--ot-border)" aria-label={title}>
        {entries.slice(0, shown).map(({ entry }) => {
          const task = tasks.get(entry.task_id)
          const line = entryParts(entry, now, dt.resolved)
          const taskTitle = task?.title || t('Untitled')
          return (
            <li key={entry.id}>
              <a href={`/task/${encodeURIComponent(entry.task_id)}`} data-task-id={entry.task_id} data-entry-id={entry.id} data-running={line.running || undefined}
                className="touch-target block rounded-control px-1 py-2 text-body hover:bg-sunken focus-visible:outline-2 focus-visible:outline-focus"
                onClick={(e) => {
                  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                  e.preventDefault()
                  opened = { id: entry.id, shown, address: currentAddress() }
                  openTaskOnTab(entry.task_id, 'time')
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
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => { firstNew.current = shown; setShown((n) => n + ENTRIES_STEP) }} data-entries-more>
          {t('{n, plural, one {Show # more} other {Show # more}}', { n: Math.min(rest, ENTRIES_STEP) })}
        </Button>
      )}
    </section>
  )
}

function Tiles({ dash, vs }: { dash: Dashboard; vs: string }) {
  const { done, onTime, streak, tracked } = dash.tiles
  const trackedNote = [
    tracked.estimate > 0 ? t('against {time} estimated', { time: formatMinutes(tracked.estimate) }) : '',
    tracked.noEstimate > 0 ? t('{n, plural, one {# tracked task has no estimate} other {# tracked tasks have no estimate}}', { n: tracked.noEstimate }) : '',
  ].filter(Boolean).join(' · ')
  return (
    <dl className="grid grid-cols-1 gap-3 min-[21.25rem]:grid-cols-2 lg:grid-cols-4" data-testid="stats-tiles">
      <StatTile testId="done" label={t('Done')} value={String(done.value)} change={change(done.value, done.previous, vs)} note={t('including each day of a recurring task')} />
      {onTime.value === null
        ? <StatTile testId="on-time" label={t('On time')} value="–" note={t('No due dates in this period')} />
        : <StatTile testId="on-time" label={t('On time')} value={`${onTime.value} %`}
          change={onTime.previous === null ? undefined : change(onTime.value, onTime.previous, vs, 'points')}
          note={t('{n, plural, one {of # task with a due date} other {of # tasks with a due date}}', { n: onTime.dated })} />}
      <StatTile testId="streak" label={t('Streak')} value={t('{n, plural, one {# day} other {# days}}', { n: streak.current })}
        note={t('Best: {n, plural, one {# day} other {# days}} in the last 53 weeks', { n: streak.best })} />
      <StatTile testId="tracked" label={t('Tracked')} value={formatMinutes(tracked.minutes)}
        change={tracked.minutes === 0 && tracked.previous === 0 ? undefined : change(tracked.minutes, tracked.previous, vs, 'percent', formatMinutes)}
        note={trackedNote || (tracked.minutes === 0 ? t('your own time entries') : undefined)} />
    </dl>
  )
}

function KeepingUp({ dash, range }: { dash: Dashboard; range: Period }) {
  const title = t('Am I keeping up?')
  const short = range.kind === 'this-week' || range.kind === 'last-week'
  const points: LinePoint[] = dash.keepingUp.map((b) => ({
    a: b.done, b: b.created,
    label: range.unit === 'month' ? monthName(b.start, 'short') : short ? weekdayName(new Date(`${b.start}T12:00:00Z`).getUTCDay(), 'short') : formatDate(b.start, 'compact'),
    name: range.unit === 'month' ? monthName(b.start, 'long', true) : range.unit === 'week' ? t('Week of {date}', { date: formatDate(b.start, 'long') }) : formatDate(b.start, 'heading'),
  }))
  const done = points.reduce((n, p) => n + p.a, 0)
  const created = points.reduce((n, p) => n + p.b, 0)
  if (done === 0 && created === 0) {
    return <EmptyPanel title={title} testId="keeping-up">{t('Nothing completed or created in this period yet.')}</EmptyPanel>
  }
  // One day is one point per line: its two counts read as a sentence (statistics-time-entries D6).
  if (range.kind === 'today') {
    return (
      <section className="ui-section-flat ui-panel-flat min-w-0" aria-label={title} data-panel="keeping-up" data-one-day>
        <h2 className="inline text-body font-semibold text-default">{title}</h2>
        <span className="text-meta text-muted"> · {t('{done, plural, one {# completed} other {# completed}} and {created, plural, one {# created} other {# created}} today.', { done, created })}</span>
      </section>
    )
  }
  const best = points.reduce((a, p) => (p.a > a.a ? p : a), points[0])
  const summary = t('{done} completed and {created} created in this period; most completed: {name}, {n}.', { done, created, name: best.name, n: best.a })
  return (
    <ChartFigure title={title} summary={summary} testId="keeping-up"
      table={{ head: [t('Period'), t('Completed'), t('Created')], rows: points.map((p) => [p.name, String(p.a), String(p.b)]) }}>
      <LineChart points={points} aName={t('Completed')} bName={t('Created')} summary={summary} />
    </ChartFigure>
  )
}

function WhereTimeGoes({ dash }: { dash: Dashboard }) {
  const title = t('Where does my time go?')
  const { kind, rows } = dash.time
  if (rows.length === 0) return <EmptyPanel title={title} testId="time">{t('No time tracked and nothing completed in this period.')}</EmptyPanel>
  const text = (v: number) => (kind === 'tracked' ? formatMinutes(v) : String(v))
  const bars = rows.map((r) => ({ label: r.name, value: r.value, text: text(r.value) }))
  const summary = kind === 'tracked'
    ? t('Tracked time per project: {values}.', { values: bars.map((b) => `${b.label} ${b.text}`).join(', ') })
    : t('Completed tasks per project: {values}.', { values: bars.map((b) => `${b.label} ${b.text}`).join(', ') })
  return (
    <ChartFigure title={title} summary={summary} testId="time" note={kind === 'tracked' ? undefined : t('No time tracked: completed tasks per project')}
      table={{ head: [t('Project'), kind === 'tracked' ? t('Tracked') : t('Completed')], rows: bars.map((b) => [b.label, b.text]) }}>
      <HBars bars={bars} summary={summary} />
    </ChartFigure>
  )
}

function YearOfDone({ dash, weekStart, streak }: { dash: Dashboard; weekStart: number; streak: number }) {
  const title = t('A year of done tasks')
  const { weeks, total, busiest } = dash.heatmap
  const tip = useCallback((d: HeatDay) => t('{date}: {n} completed', { date: formatDate(d.date, 'long'), n: d.count }), [])
  const days = weeks.flat().filter((d): d is HeatDay => d !== null)
  const summary = busiest
    ? t('{total} completed in the last 53 weeks; busiest day {date} with {n}; current streak {streak, plural, one {# day} other {# days}}.', { total, date: formatDate(busiest.date, 'long'), n: busiest.count, streak })
    : t('Nothing completed in the last 53 weeks.')
  // One row per month with the completions per day of the month.
  const months = new Map<string, string[]>()
  for (const d of days) {
    const key = d.date.slice(0, 7)
    const row = months.get(key) ?? Array.from({ length: 31 }, () => '')
    row[Number(d.date.slice(8)) - 1] = String(d.count)
    months.set(key, row)
  }
  const columnLabels = weeks.map((col) => {
    const first = col.find((d) => d && Number(d.date.slice(8)) <= 7 && d.date.slice(8) === '01') ?? col.find((d) => d?.date.slice(8) === '01')
    return first ? monthName(first.date, 'short') : ''
  })
  return (
    <ChartFigure title={title} summary={summary} wide testId="heatmap"
      table={{ head: [t('Month'), ...Array.from({ length: 31 }, (_, i) => String(i + 1))], rows: [...months.entries()].map(([m, r]) => [monthName(m, 'long', true), ...r]) }}>
      <Heatmap weeks={weeks} tip={tip} summary={summary} columnLabels={columnLabels}
        rowLabels={Array.from({ length: 7 }, (_, i) => weekdayName((weekStart + i) % 7, 'short'))} />
    </ChartFigure>
  )
}

function WhenDone({ grid }: { grid: HourGrid }) {
  const title = t('When do I get things done?')
  const tip = useCallback((r: number, c: number) => t('{day} {hour}: {n} completed', { day: weekdayName(grid.weekdays[r], 'long'), hour: hourText(grid.hours[c]), n: grid.counts[r][c] }), [grid])
  if (grid.total === 0) return <EmptyPanel title={title} testId="hours">{t('Complete a few tasks in this period to see when you work best.')}</EmptyPanel>
  let best = { r: 0, c: 0 }
  grid.counts.forEach((row, r) => row.forEach((n, c) => { if (n > grid.counts[best.r][best.c]) best = { r, c } }))
  const summary = t('{total} completions by weekday and hour; most often on {day} at {hour}.', { total: grid.total, day: weekdayName(grid.weekdays[best.r], 'long'), hour: hourText(grid.hours[best.c]) })
  return (
    <ChartFigure title={title} summary={summary} testId="hours"
      table={{ head: [t('Day'), ...grid.hours.map(hourText)], rows: grid.counts.map((row, r) => [weekdayName(grid.weekdays[r], 'long'), ...row.map(String)]) }}>
      <DotGrid counts={grid.counts} max={grid.max} tip={tip} summary={summary}
        rowLabels={grid.weekdays.map((d) => weekdayName(d, 'short'))} columnLabels={grid.hours.map((h) => String(h).padStart(2, '0'))} />
    </ChartFigure>
  )
}

const times = (ratio: number) => `${ratio.toFixed(1)}×`

function EstimatesPanel({ dash }: { dash: Dashboard }) {
  const title = t('How good are my estimates?')
  const e = dash.estimates
  if (!e.ok) {
    return <EmptyPanel title={title} testId="estimates">{t('Needs at least three completed tasks with an estimate and tracked time; {n} so far.', { n: e.count })}</EmptyPanel>
  }
  const sentence = t('Most tasks take {ratio} their estimate ({n} tasks).', { ratio: times(e.median), n: e.count })
  const bars = e.groups.map((g) => ({ label: g.kind === 'label' ? `@${g.name}` : g.name, value: g.median, text: times(g.median) }))
  const summary = bars.length ? `${sentence} ${t('Furthest from the estimate: {values}.', { values: bars.map((b) => `${b.label} ${b.text}`).join(', ') })}` : sentence
  return (
    <ChartFigure title={title} summary={summary} testId="estimates"
      table={{ head: [t('Group'), t('Tracked ÷ estimate'), t('Tasks')], rows: [[t('All tasks'), times(e.median), String(e.count)], ...e.groups.map((g, i) => [bars[i].label, bars[i].text, String(g.count)])] }}>
      <p className="mb-3 text-body text-default" data-estimate-median>{sentence}</p>
      {bars.length > 0 && <HBars bars={bars} summary={summary} />}
    </ChartFigure>
  )
}

function KeepsSlipping({ slipping, projectOf }: { slipping: readonly Slip[]; projectOf: (task: Task) => string }) {
  const title = t('What keeps slipping?')
  const note = t("Based on this device's history")
  if (slipping.length === 0) {
    return <EmptyPanel title={title} testId="slipping">{t('No open task was moved later three times or more in the last 90 days, on this device.')}</EmptyPanel>
  }
  return (
    <section className="ui-section-flat ui-panel-flat min-w-0" aria-label={title} data-panel="slipping">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-body font-semibold text-default">{title}</h2>
        <p className="text-meta text-muted">{note}</p>
      </div>
      <ul className="divide-y divide-(--ot-border)">
        {slipping.map(({ task, moves }) => (
          <li key={task.id}>
            <button type="button" className="flex w-full flex-wrap items-baseline justify-between gap-x-3 rounded-control px-1 py-2 text-start text-body hover:bg-sunken focus-visible:outline-2 focus-visible:outline-focus"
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
  const tasks = useAllTaskRows()
  // Deleted projects too: their tasks are in the Trash with them and must not count.
  const projects = useAllProjects()
  const labels = useAllLabels()
  const memberships = useMemberships()
  const me = useMe()
  const entries = useLiveEntries()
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
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const [room, narrow] = useNarrow<HTMLDivElement>(undefined, PERIOD_ROW_REM)
  const inRow = desktop && narrow
  const chooser = <PeriodChooser value={period} narrow={narrow} onChange={choose} />
  const exportItem = <MenuItem label={t('Export time entries')} icon="download" description={t('A CSV of the period, made on this device')} onSelect={exportCsv} data-export-time />
  return (
    <PageBody ref={room} width="full" className="max-w-5xl" data-stats-page>
      {/* A header's own row narrower than PERIOD_ROW_REM holds the period button and the menu beside the title: one row (tablet-header-room). */}
      <PageHeader title={t('Statistics')} icon="chart-column" titleRef={title} titleTabIndex={-1}
        actions={inRow ? chooser : undefined} overflow={inRow ? exportItem : undefined}>
        {!inRow && (
          <div className="flex flex-wrap items-center gap-2 max-md:w-full" data-stats-header-row>
            {chooser}
            {/* After the period chooser, which stays the first stop (statistics "Statistics screen"). */}
            <span className="ms-auto">
              <Menu kind="menu" label={t('More actions')} trigger={<Icon name="ellipsis" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-2 py-1" width="sm:w-64" align="end">
                {exportItem}
              </Menu>
            </span>
          </div>
        )}
      </PageHeader>
      {ready && <StatsContent tasks={tasks} projects={projects} labels={labels} memberships={memberships} me={me} today={today} weekStart={weekStart}
        dayStart={currentDayStart()} entries={entries} now={now} period={period} slipping={slipping} returnTo={returnTo} />}
    </PageBody>
  )
}
