// The calendar's Plan mode (OpenSpec change planner-view): the next days as columns
// of dated tasks without a time axis, seven per row, each with a capacity bar that
// counts task estimates, busy subscribed events and the projected occurrences of
// recurring tasks. A pure projection of local rows like Day, Week and Month; moving
// a task, by drag onto a day or with the arrows, is one due edit that keeps its time
// and zone. Projections and events are read-only and written nowhere. Works offline.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { lazy } from '../lib/lazy'
import { Button, Dialog, hueFor, Kbd, MenuItem, MenuSeparator, NumberInput, PageBody, Skeleton, useAnchored, useWide } from '../ui'
import { focusFromKeyboard } from '../lib/focusSource'
import { allDayEvents, calendarTasks, deadlineMarkers, eventBlocks, nudgeDue } from '../lib/calendar'
import { CalendarsToggle } from './calendar/CalendarsToggle'
import { rememberCalendarMode } from '../lib/calendarMode'
import { addDaysISO, daysBetweenISO, dueFromView, formatShort, viewedTask, formatDateParts } from '../lib/dates'
import { beginDrag } from '../lib/dnd'
import { getTask, saveGridPrefs, useMembershipMap } from '../lib/localData'
import { useCalendarShowCompleted, useGridPrefs, useLiveProjects } from '../lib/liveData'
import { NO_TASKS, useLiveTasks } from '../lib/liveTasks'
import { slotCapacity, slotsByDate, useSlots } from '../lib/slots'
import { useOnline } from '../lib/online'
import { calendarEditUndoable } from '../lib/undoActions'
import { columnEntries, followAnchor, MAX_PLAN_DAYS, MIN_PLAN_DAYS, PLAN_SPANS, planLoad, planSeries, projectedOccurrences, spanDates } from '../lib/plan'
import { canEditTasks, roleOf } from '../lib/sharing'
import type { Task } from '../lib/types'
import { t } from '../lib/i18n'
import { act, reportActionError } from './actionError'
import { CalendarRangeSwitch } from './CalendarRange'
import { CalendarPageHeader, useCalendarChrome } from './calendar/useCalendarChrome'
import { useCalendarGo } from './calendar/scope'
import { CalendarCompletedToggle } from './calendar/CalendarCompletedToggle'
import { CalendarStatus } from './calendar/CalendarStatus'
import { PlanAgenda } from './calendar/PlanAgenda'
import { useObjectivesOn } from '../lib/objectivePrefs'
import { usePlanActions, usePlanPanel, type PlanActions } from './calendar/PlanPanel'
import { CapacityBar, CapacityFigure, CapacityLegend, PlanDayRows, type PlanDayData } from './calendar/PlanRow'
import { useCalendarFeeds } from './calendar/useCalendarFeeds'
import { setPanelTaskId, usePanelTaskId } from './panel'
import { useShortcutScope } from './shortcuts'
import { isProjectionTarget } from './calendar/projections'
import { completeWithUndo, setDueWithUndo, spanWithUndo } from './undoable'
import { moveSpanPatch, spanOf } from '../lib/span'
import { useToday, useViewerZone } from './useViews'
import { inlineKey } from '../lib/direction'

const ARROWS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

/** The days of the span with their rows, events and load: everything the columns and the agenda draw. */
function usePlanDays(dates: string[], today: string, dayLength: number, showCompleted: boolean) {
  const zone = useViewerZone()
  const projects = useLiveProjects()
  const live = useLiveTasks()
  const rawTasks = live ?? NO_TASKS
  const from = dates[0], to = dates[dates.length - 1]
  const feeds = useCalendarFeeds(from, to)
  const viewed = useMemo(() => rawTasks.map((task) => viewedTask(task, zone)), [rawTasks, zone])
  // Colour by, the filter, the project scope and adding (calendar-clarity).
  const chrome = useCalendarChrome(viewed, projects)
  const { keeps, inScope } = chrome
  // The shared calendar visibility selection over the span, kept as stored rows so writes start from the original due.
  const shownRaw = useMemo(() => {
    const ids = new Set(calendarTasks(viewed, projects, from, to, showCompleted).map((task) => task.id))
    return rawTasks.filter((task) => ids.has(task.id))
  }, [rawTasks, viewed, projects, from, to, showCompleted])
  // The columns list what the scope and the filter keep; the load counts every task of the day (design D4).
  const drawnRaw = useMemo(() => shownRaw.filter(keeps), [shownRaw, keeps])
  const hiddenRaw = useMemo(() => shownRaw.filter((task) => !task.completed_at && inScope(task) && !keeps(task)), [shownRaw, inScope, keeps])
  const deadlines = useMemo(() => deadlineMarkers(viewed.filter(keeps), projects, from, to), [viewed, keeps, projects, from, to])
  const series = useMemo(() => planSeries(rawTasks, projects), [rawTasks, projects])
  const seriesMembers = useMembershipMap()
  // An editor of a calendar series may act on its projections (series-exceptions D4).
  const projections = useMemo(() => {
    const projectOf = new Map(series.map((s) => [s.id, s.project_id]))
    return projectedOccurrences(series, rawTasks, today, from, to, zone).map((p) => ({ ...p, actionable: !p.afterCompletion && canEditTasks(roleOf(projectOf.get(p.seriesId), seriesMembers)) }))
  }, [series, rawTasks, today, from, to, zone, seriesMembers])
  // The columns draw the projections of the series the scope and the filter keep (series-occurrences: the filter applies to projections too).
  const viewedById = useMemo(() => new Map(viewed.map((task) => [task.id, task])), [viewed])
  const drawnProjections = useMemo(() => projections.filter((p) => { const s = viewedById.get(p.seriesId); return !!s && keeps(s) }), [projections, viewedById, keeps])
  // Slots count once toward a day's load (calendar-slots D6); the Plan lists their tasks as usual.
  const slotRows = useSlots()
  const slotViews = useMemo(() => slotsByDate(slotRows, dates, new Map(viewed.map((task) => [task.id, task]))), [slotRows, dates, viewed])
  const days = useMemo<PlanDayData[]>(() => dates.map((date) => ({
    date,
    entries: columnEntries(drawnRaw, drawnProjections, date, zone),
    deadlines: deadlines.get(date),
    hidden: hiddenRaw.filter((task) => viewedTask(task, zone).due?.date === date).length,
    events: eventBlocks(feeds.visibleEvents, date, zone),
    allDay: allDayEvents(feeds.visibleEvents, date),
    load: planLoad(shownRaw, projections, feeds.visibleEvents, date, dayLength, zone, slotCapacity(slotViews.get(date))),
  })), [dates, shownRaw, drawnRaw, hiddenRaw, deadlines, projections, drawnProjections, feeds.visibleEvents, zone, dayLength, slotViews])
  return { zone, projects, rawTasks, viewed, feeds, days, chrome, loading: live === undefined }
}

// The Objectives strip (plan-objectives D3): its own chunk, loaded only while the switch is on.
const ObjectivesStrip = lazy(() => import('./objectives/ObjectivesStrip'))

export function PlanView({ date }: { date?: string }) {
  const today = useToday()
  const anchor = date ?? today
  const prefs = useGridPrefs()
  const showCompleted = useCalendarShowCompleted()
  const span = prefs.planDays
  const dates = useMemo(() => spanDates(anchor, span), [anchor, span])
  const wide = useWide()
  const online = useOnline()
  const objectivesOn = useObjectivesOn()
  useEffect(() => rememberCalendarMode('plan'), [])

  const { zone, projects, rawTasks, viewed, feeds, days, chrome, loading } = usePlanDays(dates, today, prefs.dayLength, showCompleted)
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const memberMap = useMembershipMap()
  const viewedMap = useMemo(() => new Map(viewed.map((task) => [task.id, task])), [viewed])
  const rawMap = useMemo(() => new Map(rawTasks.map((task) => [task.id, task])), [rawTasks])
  const canEdit = useCallback((task: Task) => canEditTasks(roleOf(task.project_id, memberMap)), [memberMap])
  const editable = useCallback((task: Task) => !task.completed_at && canEdit(task), [canEdit])
  /** Selection order: the span's task rows column by column; projected and event rows never take part. */
  const order = useMemo(() => [...new Set(days.flatMap((d) => d.entries.flatMap((e) => (e.kind === 'task' ? [e.task.id] : []))))], [days])

  const [focused, setFocused] = useState(anchor)
  const [customOpen, setCustomOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const setAdding = (d: string) => chrome.add.add({ date: d })
  const openId = usePanelTaskId()
  const gridRef = useRef<HTMLDivElement>(null)
  // A new anchor (navigation, a task followed past the span) moves the focus there unless a move set it.
  const followed = useRef<string | null>(null)
  useEffect(() => { setFocused(followed.current ?? anchor); followed.current = null }, [anchor])

  const go = useCalendarGo()
  const goTo = useCallback((d: string) => go('plan', d === today ? undefined : d), [go, today])
  // The latest span, for keyboard moves that finish after a re-render.
  const spanRef = useRef({ anchor, span })
  spanRef.current = { anchor, span }
  /** Keep a day on screen: outside the span, the span moves by whole weeks. */
  const show = useCallback((d: string) => {
    setFocused(d)
    const next = followAnchor(spanRef.current.anchor, spanRef.current.span, d)
    if (next !== spanRef.current.anchor) { followed.current = d; goTo(next) }
  }, [goTo])

  // Keyboard moves run one after another on the freshest row (as in the Month).
  const queue = useRef<Promise<void>>(Promise.resolve())
  const move = useCallback((id: string, n: number) => {
    queue.current = queue.current.then(async () => {
      const raw = await getTask(id)
      if (!raw || raw.deleted_at || raw.completed_at || !raw.due) return
      const task = viewedTask(raw)
      if (!task.due) return
      // A span moves whole (multi-day-tasks D4).
      const whole = spanOf(task) ? moveSpanPatch(task, n) : null
      const due = whole ? whole.due : nudgeDue(task.due, { days: n })
      // One step of undo history, no toast, as for the other single keyboard edits (undo-calendar-moves).
      await calendarEditUndoable(id, whole ? { start: whole.start, due: dueFromView(raw.due, due) } : { due: dueFromView(raw.due, due) })
      show(due.date)
    }).catch(reportActionError)
  }, [show])

  /** Dropped on a day: same time and zone, new date (one due edit, with Undo); a span moves by the distance from the column it was taken from (multi-day-tasks D3). */
  const dropOn = useCallback((id: string, d: string, from?: string) => {
    const task = viewedMap.get(id)
    const raw = rawMap.get(id)
    if (task && raw && from && spanOf(task) && !task.completed_at) {
      const patch = moveSpanPatch(raw, daysBetweenISO(from, d))
      if (patch && from !== d) { act(spanWithUndo(id, patch)); setSelectedId(id); setFocused(d) }
      return
    }
    if (!task || task.completed_at || task.due?.date === d) return
    act(setDueWithUndo(id, dueFromView(rawMap.get(id)?.due, { date: d, ...(task.due?.time ? { time: task.due.time } : {}) })))
    setSelectedId(id)
    setFocused(d)
  }, [viewedMap, rawMap])
  const startDrag = useCallback((task: Task, e: React.PointerEvent, from?: string) => {
    if (e.button !== 0 || !editable(task)) return
    beginDrag(e, { label: task.title || t('Untitled'), onDrop: (key) => { if (key.startsWith('day:')) dropOn(task.id, key.slice(4), from) } })
  }, [editable, dropOn])

  const selectedTask = selectedId && order.includes(selectedId) ? rawMap.get(selectedId) : undefined
  const step = (dir: 1 | -1) => {
    const idx = selectedId ? order.indexOf(selectedId) : -1
    const next = order[dir === 1 ? Math.min(order.length - 1, idx + 1) : Math.max(0, idx - 1)] ?? null
    setSelectedId(next)
    const d = next ? days.find((day) => day.entries.some((e) => e.kind === 'task' && e.task.id === next))?.date : undefined
    if (d) setFocused(d)
  }
  // The Plan's keys are `view` entries of the shortcut registry (planner-view D6).
  useShortcutScope('view', {
    'plan.move': (e) => {
      if (selectedTask) { if (editable(selectedTask)) move(selectedTask.id, ARROWS[inlineKey(e)]) } else show(addDaysISO(focused, ARROWS[inlineKey(e)]))
    },
    'plan.focus': (e) => show(addDaysISO(focused, ARROWS[inlineKey(e)])),
    'plan.next': () => step(1),
    'plan.prev': () => step(-1),
    // A focused button (a projected occurrence, series-occurrences D6) keeps its own Enter.
    'plan.open': (e) => { if (!selectedTask || isProjectionTarget(e.target)) return false; setPanelTaskId(selectedTask.id) },
    'plan.complete': () => {
      if (!selectedTask || !editable(selectedTask)) return false
      act(completeWithUndo(selectedTask.id, true))
      setSelectedId(null)
    },
    'plan.escape': () => { if (openId) setPanelTaskId(null); else setSelectedId(null) },
    'plan.quick-add': () => setAdding(focused),
    'plan.range-prev': () => goTo(addDaysISO(anchor, -7)),
    'plan.range-next': () => goTo(addDaysISO(anchor, 7)),
    'plan.today': () => goTo(today),
  }, { view: 'plan' })

  // The focused day takes the browser focus while the grid has it (roving tabindex).
  useEffect(() => {
    const g = gridRef.current
    if (!g || !g.contains(document.activeElement)) return
    g.querySelector<HTMLElement>(`[data-plan-day="${focused}"]`)?.focus()
  }, [focused])

  // The planning list in the panel slot (time-blocking): drag a task onto a day, or `s` puts it on the focused day.
  const planActions = useRef<PlanActions>({ onPointerDown: () => {}, onPlace: () => {}, onOpen: () => {} })
  usePlanActions(planActions)
  planActions.current = {
    onPointerDown: (e, id) => { const task = rawMap.get(id); if (task) startDrag(task, e) },
    onPlace: (id) => { const task = rawMap.get(id); if (task && editable(task)) dropOn(id, focused) },
    onOpen: (id) => setPanelTaskId(id),
  }
  const { planOpen, togglePlan } = usePlanPanel()

  const from = dates[0], to = dates[dates.length - 1]
  const title = `${anchor === today ? t('Next {n} days', { n: span }) : t('{n} days', { n: span })} · ${formatShort(from)} – ${formatShort(to)}`
  const eventHue = hueFor(feeds.subs[0]?.color ?? null)
  const rowProps = { today, selectedId, canEdit, projectMap, hueOf: chrome.color.hueOf, subMap: feeds.subMap, zone, onPointerDown: startDrag, onOpen: (id: string) => { setSelectedId(id); setPanelTaskId(id) } }
  const status = <CalendarStatus status={feeds.status} online={online} fetchedAt={feeds.win?.fetchedAt} />
  // The active filter is one chip in the lead line (design D4).
  const meta = chrome.chip ? <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-2">{chrome.chip}{status}</span> : status
  const overflow = <>
    <CalendarsToggle shown={feeds.eventsShown} subs={feeds.subs} menu />
    <CalendarCompletedToggle shown={showCompleted} menu />
    {PLAN_SPANS.map((n) => (
      <MenuItem key={n} label={t('{n} days', { n })} icon="calendar-days" checked={span === n} data-plan-span={n}
        onSelect={() => act(saveGridPrefs({ ...prefs, planDays: n }))} />
    ))}
    {/* A custom length is checked only while it is the one in use (quarter-view-and-plan-spans D5). */}
    <MenuItem label={t('Custom…')} icon="sliders-horizontal" checked={!PLAN_SPANS.includes(span)} data-plan-span="custom"
      description={!PLAN_SPANS.includes(span) ? t('{n} days', { n: span }) : undefined} onSelect={() => setCustomOpen(true)} />
    <MenuSeparator />
    <MenuItem label={planOpen ? t('Hide the planning list') : t('Plan from a list')} icon="list" description={t('Drag tasks onto a day, or press s on one')} onSelect={() => chrome.plan(planOpen, togglePlan)} />
    {chrome.overflow}
  </>
  const rangeActions = <>
          <CalendarsToggle shown={feeds.eventsShown} subs={feeds.subs} />
          <span className="flex items-center" role="group" aria-label={t('Range')}>
            <Button variant="ghost" size="sm" icon="chevron-left" aria-label={t('Previous week')} onClick={() => goTo(addDaysISO(anchor, -7))} />
            <Button variant="ghost" size="sm" onClick={() => goTo(today)}>{t('Today')}</Button>
            <Button variant="ghost" size="sm" icon="chevron-right" aria-label={t('Next week')} onClick={() => goTo(addDaysISO(anchor, 7))} />
          </span>
          <CalendarCompletedToggle shown={showCompleted} />
          <CalendarRangeSwitch mode="plan" date={date} />
  </>

  return (
    <PageBody width="full" className="flex flex-col" data-calendar-page="plan">
      <CalendarPageHeader chrome={chrome} title={title} meta={meta} actions={rangeActions} overflow={overflow} />
      {/* Inside the content, above the columns; Tab reaches it before the first column (plan-objectives D3). */}
      {objectivesOn && <Suspense fallback={null}><ObjectivesStrip today={today} spanStart={dates[0]} /></Suspense>}
      {/* Until the local database answers: the skeleton, so the days do not jump as their tasks arrive (motion-polish D2). */}
      {loading ? <Skeleton shape="row" count={6} label={t('Loading your tasks')} /> : wide ? (
        <PlanGrid gridRef={gridRef} title={title} days={days} today={today} focused={focused} dayLength={prefs.dayLength} eventHue={eventHue}
          onFocusDay={(d, keepSelection) => { setFocused(d); if (!keepSelection) setSelectedId(null) }} onAdd={setAdding}
          rowProps={{ ...rowProps, onSelect: (id, d) => { setSelectedId(id); setFocused(d) } }} />
      ) : (
        <PlanAgenda days={days} today={today} dayLength={prefs.dayLength} eventHue={eventHue} onAdd={setAdding}
          rowProps={{ ...rowProps, onSelect: (id, d) => { setSelectedId(id); setFocused(d) } }} />
      )}
      <p className="mt-3 hidden text-meta text-faint sm:block" data-kbd-hint>
        {t.rich('Arrows move the focused day, or the selected task. {j} / {k} select, {q} adds on the focused day.', { j: <Kbd k="j" only />, k: <Kbd k="k" only />, q: <Kbd k="q" only /> })}
      </p>
      {chrome.element}
      {customOpen && <CustomSpanDialog span={span}
        onSave={(n) => { act(saveGridPrefs({ ...prefs, planDays: n })); setCustomOpen(false) }}
        onCancel={() => setCustomOpen(false)} />}
    </PageBody>
  )
}

/** One field, one Save: a custom Plan length, refused until it is a whole number in range. */
export function CustomSpanDialog({ span, onSave, onCancel }: { span: number; onSave: (n: number) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(span)
  const [valid, setValid] = useState(true)
  return (
    <Dialog title={t('Plan length')} onClose={onCancel} testId="plan-custom-span-dialog">
      <form className="space-y-3" data-plan-custom-form onSubmit={(e) => { e.preventDefault(); if (valid) onSave(draft) }}>
        <NumberInput label={t('Number of days')} value={draft} min={MIN_PLAN_DAYS} max={MAX_PLAN_DAYS} unit={t('Days')}
          onChange={(n) => { if (n !== null) setDraft(n) }} onValidityChange={setValid} />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="primary" size="md" disabled={!valid} data-plan-custom-save>{t('Save')}</Button>
          <Button variant="ghost" size="md" onClick={onCancel}>{t('Cancel')}</Button>
        </div>
      </form>
    </Dialog>
  )
}

export type PlanRowProps = Omit<React.ComponentProps<typeof PlanDayRows>, 'day' | 'large'>

/** Seven columns per row (design D2): weekday headers once, each cell with its date, capacity and rows. */
function PlanGrid({ gridRef, title, days, today, focused, dayLength, eventHue, onFocusDay, onAdd, rowProps }: {
  gridRef: React.RefObject<HTMLDivElement | null>
  title: string
  days: PlanDayData[]
  today: string
  focused: string
  dayLength: number
  eventHue?: string
  /** A day was chosen; a click on the day clears the selection, focus arriving there (also from selecting one of its tasks) keeps it. */
  onFocusDay: (d: string, keepSelection?: boolean) => void
  onAdd: (d: string) => void
  rowProps: PlanRowProps
}) {
  const weeks = useMemo(() => Array.from({ length: Math.ceil(days.length / 7) }, (_, i) => days.slice(i * 7, i * 7 + 7)), [days])
  const weekday = (d: string) => formatDateParts(d, { weekday: 'short' })
  // The focused day's legend while the keyboard moves through the days (calendar-quarter-and-plan-polish D5): the tooltip a pointer gets on the bar.
  const bars = useRef(new Map<string, HTMLDivElement | null>())
  const [tipDay, setTipDay] = useState<string | null>(null)
  const tipped = tipDay ? days.find((x) => x.date === tipDay) : undefined
  const tipShown = tipped && (tipped.load.total > 0 || tipped.load.unestimated > 0 || !!tipped.hidden) ? tipped : undefined
  const tipPanel = useRef<HTMLDivElement>(null)
  const tipAnchor = useMemo(() => ({ current: tipShown ? bars.current.get(tipShown.date) ?? null : null }), [tipShown])
  const tipPos = useAnchored(!!tipShown, tipAnchor, tipPanel, { placement: 'bottom', gap: 6, padding: 8 })
  // Escape closes it wherever the key lands, as it closes a tooltip.
  useEffect(() => {
    if (!tipShown) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setTipDay(null) }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [tipShown])
  return (
    <>
    <div ref={gridRef} role="grid" aria-label={title} aria-readonly={false} className="w-full min-w-0 select-none" data-plan-grid>
      <div role="row" className="grid grid-cols-7 border-b border-default">
        {weeks[0].map((d) => <div key={d.date} role="columnheader" className="px-2 py-1.5 text-center text-hint font-medium text-muted">{weekday(d.date)}</div>)}
      </div>
      {weeks.map((week) => (
        <div key={week[0].date} role="row" className="grid grid-cols-7">
          {week.map((day) => {
            const d = day.date
            const tasks = day.entries.filter((e) => e.kind === 'task').length
            const isFocused = d === focused
            return (
              <div key={d} role="gridcell" tabIndex={isFocused ? 0 : -1} data-plan-day={d} data-drop-target={`day:${d}`}
                aria-selected={isFocused} aria-current={d === today ? 'date' : undefined} aria-describedby={tipShown?.date === d ? 'plan-day-tip' : undefined}
                onClick={() => onFocusDay(d)}
                onFocus={(e) => { if (e.target !== e.currentTarget) return; onFocusDay(d, true); setTipDay(focusFromKeyboard() ? d : null) }}
                onBlur={(e) => { if (e.target === e.currentTarget) setTipDay(null) }}
                className={`group relative flex min-h-40 min-w-0 flex-col gap-2 border-b border-s border-default p-2 outline-none first:border-s-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-[-2px] focus-visible:outline-focus data-[drop-active]:bg-accent-soft ${d < today ? 'bg-sunken' : ''} ${isFocused ? 'bg-accent-soft/40' : ''}`}>
                {/* Named by its content (WCAG 2.5.3 Label in Name): the date, the counts and the load first, then the rows' own names. */}
                <span className="sr-only">{[formatShort(d), tasks ? t('{n, plural, one {# task} other {# tasks}}', { n: tasks }) : '', day.load.over ? t('over capacity') : ''].filter(Boolean).join(', ')}</span>
                {/* The date and the day's total on one line, the bar under them (calendar-quarter-and-plan-polish D3). */}
                <div className="@container flex min-w-0 items-center justify-between gap-1">
                  <span aria-hidden className={`inline-flex h-6 shrink-0 items-center justify-center rounded-full px-2 text-meta tabular-nums ${d === today ? 'bg-accent font-semibold text-on-accent' : d < today ? 'text-faint' : 'text-default'}`}>{formatShort(d)}</span>
                  <CapacityFigure load={day.load} dayLength={dayLength} eventHue={eventHue} hidden={day.hidden} />
                </div>
                <CapacityBar load={day.load} dayLength={dayLength} eventHue={eventHue} hidden={day.hidden} ref={(el) => { bars.current.set(d, el) }} />
                <PlanDayRows day={day} {...rowProps} />
                <Button variant="ghost" size="sm" icon="plus" tabIndex={-1} data-plan-add={d}
                  className="mt-auto self-start opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100"
                  onClick={(e) => { e.stopPropagation(); onAdd(d) }}>{t('Add')}</Button>
              </div>
            )
          })}
        </div>
      ))}
    </div>
    {tipShown && (
      <div ref={tipPanel} role="tooltip" id="plan-day-tip" data-tooltip data-plan-tip={tipShown.date}
        className={`${tipPos ? 'overlay-fade-in ' : ''}pointer-events-none fixed z-tooltip max-w-64 rounded-chip border border-strong bg-pop px-2 py-1 text-meta text-default shadow-2`}
        style={{ /* physical: viewport coordinates */ top: tipPos?.top ?? 0, left: tipPos?.left ?? 0, opacity: tipPos ? 1 : 0 }}>
        <CapacityLegend load={tipShown.load} dayLength={dayLength} eventHue={eventHue} hidden={tipShown.hidden} />
      </div>
    )}
    </>
  )
}
