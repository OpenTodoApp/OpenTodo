// Day and Week time-blocking views (OpenSpec `time-blocking`). A pure projection of
// local tasks: a task with a due time is a block at that time, as long as its
// estimate; date-only tasks sit in each day's unscheduled lane. Every placement,
// by pointer or keyboard, is one `updateTask` call (an ordinary field op). Since
// web-component-structure the days come from lib/calendarDays, the live reads from
// lib/liveData, and the columns, agenda, planning list and keys live in ./calendar.
import { openQuickAddPanel } from './QuickAddPanel'
import { Button, DESKTOP_HEADER_QUERY, MenuItem, PageBody, useMediaQuery } from '../ui'
import { CalendarLoading } from './calendar/calendarLoading'
import { useHabitTimes } from './calendar/useHabitTimes'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { lazy } from '../lib/lazy'
import { calendarTasks, dayLoad, daysFrom, DEFAULT_BLOCK_MINUTES, formatTime as toHHMM, PHONE_WEEK_DAYS, placementStart, weekDates, type GridPrefs } from '../lib/calendar'
import { fitInFrame, frameTarget, framesByDate, useFrames, type PlacedFrame } from '../lib/frames'
import { clampSlotMinutes, slotAt, slotCapacity, slotKey, slotName, type SlotView } from '../lib/slots'
import { calendarDays, calendarOrder, type DayData } from '../lib/calendarDays'
import { useOnline } from '../lib/online'
import { CalendarsToggle } from './calendar/CalendarsToggle'
import { addDaysISO, dueFromView, formatDate, formatShort, isWeekendDate, viewedTask } from '../lib/dates'
import { formatMinutes } from '../lib/duration'
import { getTask, readGridPrefs, useCalendarShowCompleted, useGridPrefs, useLiveProjects } from '../lib/liveData'
import { formatExtendedEnd, rotateCalendarDays, rotateFramesByDate } from '../lib/dayAxis'
import { saveGridPrefs, useUserPrefsRow } from '../lib/localData'
import { readDayStart } from '../lib/userPrefs'
import type { CalendarSubscription, EventCommand, Task } from '../lib/types'
import { isEventDrag, useCalendarDrag, type DragState, type DropTarget } from './calendarDrag'
import { useCalendarEvents } from './calendar/eventActions'
import { eventGhost, type GridEvent } from './calendar/eventGrid'
import { estimateWithUndo, rescheduleWithUndo, setDueWithUndo, spanWithUndo } from './undoable'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { CalendarRangeMenuItems, useCalendarRangeRow } from './CalendarRange'
import { placement as placementSignal } from './signals'
import { useWide } from '../ui'
import { setPanelTaskId, usePanelTaskId } from './panel'
import { rememberCalendarMode } from '../lib/calendarMode'
import { useToday, useViewerZone } from './useViews'
import { NO_TASKS } from '../lib/liveTasks'
import { useCalendarLiveTasks } from '../lib/allWorkspaces'
import { t } from '../lib/i18n'
import { act } from './actionError'
import { DayColumn, DayHeader, dayLoadProjections, HourGutter } from './calendar/DayColumn'
import { DayAxisStart, formatTime, GridScale, useDayAxisStart, type Placement, type Preview } from './calendar/grid'
import { useGridZoom } from './calendar/useGridZoom'
import { PlanSplit, usePlanActions, usePlanPanel, type PlanActions } from './calendar/PlanPanel'
import { TapPlaceBar, usePlacementReturn, useTapPlace, type PlaceFrom } from './calendar/tapPlace'
import { useCalendarKeys } from './calendar/useCalendarKeys'
import { WeekAgenda } from './calendar/WeekAgenda'
import { useSwipeDays } from './calendar/swipeDays'
import { requestFrames } from './calendar/framesRequest'
import { CalendarPageHeader, useCalendarChrome, useCalendarSidePanel, useDrawn } from './calendar/useCalendarChrome'
import { useCalendarGo } from './calendar/scope'
import type { AddGestures, HueOf } from './calendar/DayColumn'
import { CalendarCompletedToggle } from './calendar/CalendarCompletedToggle'
import { commitSlotDrop, newSlotFor, useSlotIndex, useSlotViews } from './calendar/useCalendarSlots'
import { CalendarStatus } from './calendar/CalendarStatus'
import { useCalendarFeeds } from './calendar/useCalendarFeeds'
import { meetingsByDay, type DayMeetings } from './calendar/meetingCapacity'
import { useNowMinutes } from './calendar/useNowMinutes'
import { useReplanPreview, type ReplanPreviewState } from './calendar/useReplanPreview'
import type { ProjectionHue, ReplanGhosts } from './calendar/DayColumn'
import { commitProjectionDrop, moveHabitOccurrence, projectionAsTask, useCalendarProjections } from './calendar/projections'
import { commitTimeBlockDrop, timeBlockAsTask } from './calendar/timeBlockDrop'
import { blockTaskId } from '../lib/timeBlockEdits'
import { useCalendarTaskMenu } from './calendar/taskMenu'
import { bandLayout, startExtend, uniqueSpans, usePreloadSpanDrag, useSpanEditable } from './calendar/spanModel'
import { ALL_DAY_CAP, useAllDayExpanded } from './calendar/allDayExpanded'
import { LANE_REGION_MAX, useCompactLane } from './calendar/laneFold'

// The re-plan bar and sheet load only when someone re-plans (replan-the-day).
const ReplanPreview = lazy(() => import('./calendar/ReplanPreview'))
// Span bars load when a span is on screen (multi-day-tasks).
const SpanBand = lazy(() => import('./calendar/SpanBand').then((m) => ({ default: m.SpanBand })))

/** Live preferences of this device (Dexie meta, never synced); MonthView and the settings read them too. */
export { useGridPrefs }

/**
 * Plan from this frame (calendar-frames D4): the first free 15-minute start inside the
 * target occurrence that holds the task (30 minutes without an estimate) around the
 * day's other timed tasks and busy events; null without a target on screen or a fit.
 */
function frameFit(task: Task, days: readonly DayData[]): { date: string; start: number } | null {
  const target = frameTarget.get()
  const day = target ? days.find((d) => d.date === target.date) : undefined
  if (!target || !day) return null
  const busy = [...[...day.blocks.values()].filter((b) => b.id !== task.id), ...[...day.events.values()].filter((e) => !e.event.free)]
  const start = fitInFrame(target, busy, task.estimate_minutes || DEFAULT_BLOCK_MINUTES)
  return start === null ? null : { date: target.date, start }
}

/** Placement mode (`s`): a ghost the keys move, placed with Enter. */
function usePlacement(dates: string[], today: string, prefs: GridPrefs, date: string | undefined, setSelectedId: (id: string) => void, inFrame: (task: Task) => { date: string; start: number } | null) {
  const [placing, setPlacing] = useState<Placement | null>(null)
  const startPlacing = useCallback((task: Task, onDate?: string, gridPrefs: GridPrefs = prefs) => {
    if (task.completed_at) return
    // Plan from this frame (calendar-frames D4): the first free start inside the frame that fits.
    const framed = onDate ? null : inFrame(task)
    if (framed) {
      setPlacing({ taskId: task.id, date: framed.date, start: framed.start })
      setSelectedId(task.id)
      return
    }
    const d = onDate ?? (task.due?.date && dates.includes(task.due.date) ? task.due.date : dates.includes(today) ? today : dates[0])
    const now = new Date()
    setPlacing({ taskId: task.id, date: d, start: placementStart(task, d, today, now.getHours() * 60 + now.getMinutes(), gridPrefs) })
    setSelectedId(task.id)
  }, [dates, today, prefs, setSelectedId, inFrame])

  // `s` from a list sends a task here (placement mode). Read the row and the preferences
  // directly: on first render the live queries have not delivered yet.
  const startRef = useRef(startPlacing)
  startRef.current = startPlacing
  useEffect(() => {
    const take = () => {
      const id = placementSignal.take()
      if (!id) return
      void Promise.all([getTask(id), readGridPrefs()]).then(([task, gridPrefs]) => {
        if (task && !task.deleted_at && !task.completed_at) startRef.current(viewedTask(task), date ?? today, gridPrefs)
      })
    }
    take()
    return placementSignal.subscribe(take)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- subscribe once; date/today are read when a placement request arrives
  return { placing, setPlacing, startPlacing }
}

function useRotatedDays(
  dates: string[],
  extendedDates: string[],
  axisStart: number,
  allTasks: Task[],
  drawn: Task[],
  keeps: (task: Task) => boolean,
  taskMap: Map<string, Task>,
  projects: ReturnType<typeof useLiveProjects>,
  showCompleted: boolean,
  events: Parameters<typeof calendarDays>[2],
  zone: string | undefined,
  slotViews: Parameters<typeof calendarDays>[4],
  projections: Parameters<typeof calendarDays>[5],
): DayData[] {
  const extendedDrawn = useMemo(() => (axisStart > 0 ? calendarTasks(allTasks, projects, extendedDates[0], extendedDates[extendedDates.length - 1], showCompleted).filter(keeps) : drawn), [axisStart, allTasks, projects, extendedDates, showCompleted, keeps, drawn])
  const rawDays = useMemo(() => calendarDays(extendedDates, extendedDrawn, events, zone, slotViews, projections), [extendedDates, extendedDrawn, events, zone, slotViews, projections])
  return useMemo(() => (axisStart > 0 ? rotateCalendarDays(rawDays, dates, axisStart, taskMap) : rawDays), [rawDays, dates, axisStart, taskMap])
}

export function CalendarView({ mode, date }: { mode: 'day' | 'week'; date?: string }) {
  const today = useToday()
  const nowMinutes = useNowMinutes()
  const anchor = date ?? today
  // The Week view starts on the preferred first day (date-time-preferences D5).
  const { resolved } = useDateTimeFormat()
  const prefs = useGridPrefs()
  const axisStart = readDayStart(useUserPrefsRow())
  // Below 640 px the Week is an agenda grouped by day, or a three-day grid chosen on this device (#2724).
  const wide = useWide(), phone = mode === 'week' && !wide, phoneGrid = phone && !!prefs.phoneWeekGrid, agenda = phone && !phoneGrid
  const span = mode === 'day' ? 1 : phoneGrid ? PHONE_WEEK_DAYS : 7, dates = useMemo(() => (span < 7 ? daysFrom(anchor, span) : weekDates(anchor, resolved.weekStart)), [span, anchor, resolved.weekStart])
  const showCompleted = useCalendarShowCompleted()

  const projects = useLiveProjects()
  const liveTasks = useCalendarLiveTasks()
  const loaded = liveTasks !== undefined, rawTasks = liveTasks ?? NO_TASKS // Until loaded the grid draws its frame only, never empty days (state-fixes).
  // The grid shows every due in the viewer's zone (absolute-datetimes): zoned dues
  // are converted here and edits are converted back with dueFromView.
  const zone = useViewerZone()
  const allTasks = useMemo(() => rawTasks.map((tk) => viewedTask(tk, zone)), [rawTasks, zone])
  const rawMap = useMemo(() => new Map(rawTasks.map((item) => [item.id, item])), [rawTasks])
  const taskMap = useMemo(() => new Map(allTasks.map((task) => [task.id, task])), [allTasks])
  const chrome = useCalendarChrome(allTasks, projects, { projections: true }) // Colour by, the filter, the project scope, adding with the pointer (calendar-clarity)
  // A habit logged part-way through its day is drawn at its next reminder time (#3903); edits still read taskMap.
  const shown = useHabitTimes(useMemo(() => calendarTasks(allTasks, projects, dates[0], dates[dates.length - 1], showCompleted), [allTasks, projects, dates, showCompleted]))
  const { drawn, hidden, deadlines } = useDrawn(chrome, shown, allTasks, projects, dates[0], dates[dates.length - 1]) // capacity counts `shown`, the grid draws `drawn` (D4)

  const from = dates[0], to = dates[dates.length - 1]
  const extendedDates = useMemo(() => (axisStart > 0 ? [...dates, addDaysISO(to, 1)] : dates), [dates, axisStart, to])
  const extTo = extendedDates[extendedDates.length - 1]
  const feeds = useCalendarFeeds(from, extTo)
  const online = useOnline()
  // Slots (calendar-slots): one block per slot with the tasks it shows, which are not drawn again.
  const { slotViews, obstacles } = useSlotViews(extendedDates, taskMap, today, loaded)
  const { projections, hue: projectionHue } = useCalendarProjections({ raw: rawTasks, viewed: taskMap, projects, keeps: chrome.keeps, hueOf: chrome.color.hueOf, today, from, to: extTo, zone })
  const days = useRotatedDays(dates, extendedDates, axisStart, allTasks, drawn, chrome.keeps, taskMap, projects, showCompleted, feeds.visibleEvents, zone, slotViews, projections)
  const { slotIndex, heldBy } = useSlotIndex(days)
  const taskOrder = useMemo(() => calendarOrder(days), [days])
  // Frames (calendar-frames): background bands of the shown days, never part of the order or capacity.
  const frameRows = useFrames()
  const rawFrames = useMemo(() => framesByDate(frameRows, extendedDates), [frameRows, extendedDates])
  const frames = useMemo(() => rotateFramesByDate(rawFrames, dates, axisStart), [rawFrames, dates, axisStart])
  const inFrame = useCallback((task: Task) => frameFit(task, days), [days])
  // Busy event minutes per day, when this device counts meetings (meeting-aware-capacity).
  const meetings = useMemo(() => meetingsByDay(dates, feeds.visibleEvents, {
    count: prefs.countEvents, eventsShown: feeds.eventsShown, subscriptions: feeds.subs.length, win: feeds.win, online, zone,
  }), [dates, feeds.visibleEvents, prefs.countEvents, feeds.eventsShown, feeds.subs.length, feeds.win, online, zone])

  const [selectedId, setSelectedId] = useState<string | null>(null)
  useCalendarSidePanel(selectedId) // Open tasks: In a side panel (calendar-side-panel)
  // Changeable events of connected calendars join the selection order (calendar-event-edits D7).
  const { events, order, eventCommands, commitEvent } = useCalendarEvents(days, taskOrder, zone, setSelectedId, axisStart)
  const openId = usePanelTaskId()
  const setOpenId = setPanelTaskId
  const { placing, setPlacing, startPlacing } = usePlacement(dates, today, prefs, date, setSelectedId, inFrame)
  const [expanded, setExpanded] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  // The Calendar destination remembers Day or Week on this device (ux-overhaul).
  useEffect(() => rememberCalendarMode(mode), [mode])

  const zoom = useGridZoom(scroller, prefs, !agenda, mode, axisStart)

  /** The planning-list task being placed with the keys, to give focus back to the list after. */
  const placeFrom = useRef<PlaceFrom | null>(null)
  const commit = useCallback((taskId: string, target: DropTarget) => {
    const task = taskMap.get(taskId)
    if (task?.completed_at) return
    const stored = rawMap.get(taskId)?.due
    // Slots (calendar-slots D3, D5): a slot moved or resized, a task dropped on one, a row dragged out.
    if (commitSlotDrop(taskId, target, { slotIndex, heldBy, task, stored, zone })) {
      if (target.type !== 'into-slot') setSelectedId(taskId)
      return
    }
    if (!task) return
    if (placeFrom.current?.id === taskId) placeFrom.current.placed = true
    if (target.type === 'into-slot') return
    if (target.type === 'slot') {
      const time = toHHMM(target.start)
      if ((task.due?.date !== target.date || task.due?.time !== time) && !moveHabitOccurrence(rawMap.get(taskId), target.date, time)) act(setDueWithUndo(taskId, dueFromView(stored, { date: target.date, time })))
    } else if (target.type === 'lane') {
      if ((task.due?.date !== target.date || task.due?.time) && !moveHabitOccurrence(rawMap.get(taskId), target.date, null)) act(setDueWithUndo(taskId, dueFromView(stored, { date: target.date })))
    } else if (target.type === 'resize-start') {
      // The upper edge: a new start and the estimate that keeps the end, one change with Undo (GitHub issue 355).
      const time = toHHMM(target.start)
      if (task.due?.time !== time || target.estimate !== task.estimate_minutes) act(rescheduleWithUndo(taskId, dueFromView(stored, { date: target.date, time })!, target.estimate))
    } else if (target.estimate !== task.estimate_minutes) {
      act(estimateWithUndo(taskId, target.estimate))
    }
    setSelectedId(taskId)
  }, [taskMap, rawMap, slotIndex, heldBy, zone])
  // Where the planning list covers the calendar: tap a list task, then a time (plan-list-tap-to-place D1–D4).
  const tap = useTapPlace(!agenda, !!placing, (id) => {
    planActions.current.onPlace(id)
    return placeFrom.current?.id === id && (placeFrom.current.tap = true)
  }, (d, start) => { if (placing) commit(placing.taskId, { type: 'slot', date: d, start }); setPlacing(null) })

  // After a placement from the list: focus back on it, or for a tap placement the list itself back (D2).
  usePlacementReturn(placing, placeFrom, scroller, tap.end)

  const { drag, start } = useCalendarDrag({ pxPerMinute: zoom.pxPerMin, axisStart, scroller, onDrop: (id, target, copy) => {
    if (isEventDrag(id)) commitEvent(id, target)
    else if (commitTimeBlockDrop(id, target, copy, rawMap)) setSelectedId(blockTaskId(id))
    else if (!commitProjectionDrop(id, target, toHHMM)) commit(id, target)
  } })
  const startDrag = useCallback<typeof start>((event, info) => {
    if (!taskMap.get(info.taskId)?.completed_at) start(event, info)
  }, [taskMap, start])
  // The planning list lives in the shell's panel slot (time-blocking, app-shell): its
  // actions read the latest handlers through this ref.
  const planActions = useRef<PlanActions>({ onPointerDown: () => {}, onPlace: () => {}, onOpen: () => {} })
  usePlanActions(planActions)
  const { planOpen, togglePlan } = usePlanPanel()

  const go = useCalendarGo()
  const goTo = useCallback((d: string) => go(mode, d === today ? undefined : d), [go, mode, today])
  /** Keep a moved task in view: follow it to another day or week. */
  const follow = useCallback((d: string) => {
    if (!dates.includes(d)) goTo(d)
  }, [dates, goTo])

  // Re-plan the rest of the day (replan-the-day): the entry, the live proposal, the preview.
  const rp = useReplanPreview({ today, dates, nowMinutes, tasks: allTasks, rawMap, projects, hueOf: chrome.color.hueOf, prefs, events: feeds.visibleEvents, obstacles,
    eventsUsed: feeds.eventsShown && feeds.subs.length > 0, win: feeds.win, online, zone, axisStart, loaded, goTo })
  // Where the header has its own row the bar sits in its lead line and the grid shows ghosts; below, a bottom sheet (design D8).
  const desktopHead = useMediaQuery(DESKTOP_HEADER_QUERY)
  const previewing = !!rp.proposal
  // While the preview is open dragging and placing wait (design D4).
  const dragStart: typeof startDrag = useCallback((...args) => { if (!previewing) startDrag(...args) }, [previewing, startDrag])

  useCalendarKeys({
    mode, span, anchor, today, nowMinutes, prefs, days, order, taskMap, selectedId, setSelectedId, openId, setOpenId, canEdit: useSpanEditable(),
    placing, setPlacing, expanded, setExpanded, commit, startPlacing, goTo, follow, slots: slotIndex, events, commitEvent,
    replan: previewing ? { apply: rp.apply, cancel: rp.cancel } : null,
    // `q` adds on the focused day without a time (calendar-clarity D2).
    onQuickAdd: (d) => { if (!openQuickAddPanel(d)) chrome.add.add({ date: d }) },
  })

  // Keep the selection (or the placement ghost) on screen.
  useEffect(() => {
    const id = placing ? 'placement-ghost' : selectedId
    if (id) document.querySelector(`[data-cal-id="${id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [selectedId, placing])

  // A selected task hidden behind a "+N" marker opens that marker's list.
  useEffect(() => {
    if (!selectedId) return
    for (const d of days) {
      const o = d.layout.overflow.find((x) => x.ids.includes(selectedId))
      if (o) setExpanded(`${d.date}:${o.start}`)
    }
  }, [selectedId, days])

  const title = mode === 'day'
    ? formatDate(anchor, 'heading', resolved)
    : `${formatShort(dates[0])} – ${formatShort(dates[dates.length - 1])}`
  const dragTask = drag ? taskMap.get(drag.taskId) ?? timeBlockAsTask(drag.taskId, taskMap) ?? projectionAsTask(drag.taskId, projections, taskMap) : undefined
  const dragSlot = drag ? slotIndex.get(drag.taskId) : undefined
  // Placing over a slot: Shift+Enter adds the task to it (calendar-slots D7).
  const placingSlot = placing ? slotAt(slotViews.get(placing.date), placing.start) : null
  /** New slot (calendar-slots "Create slots"): the focused day, the next free quarter hour, 30 minutes. */
  const newSlotHere = () => act(newSlotFor({ selectedDate: selectedId ? (taskMap.get(selectedId)?.due?.date ?? slotIndex.get(selectedId)?.slot.date) : null,
    dates, days, today, nowMinutes, startHour: prefs.startHour, zone }))
  const placingTask = placing ? taskMap.get(placing.taskId) : undefined

  // `s` on a task in the planning list (GitHub issue 352): the grid takes the keys
  // (arrows move the ghost, Enter places, Esc cancels), then focus goes back to the list:
  // to the next task after Enter, to the same one after Esc.
  planActions.current = {
    onPointerDown: (e, id) => dragStart(e, { taskId: id, kind: 'move' }),
    onPlace: (id) => {
      const task = taskMap.get(id)
      if (!task || task.completed_at || previewing) return
      const row = document.querySelector(`[data-tray-task="${id}"]`)?.closest('li')
      const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector<HTMLElement>('[data-tray-task]')?.dataset.trayTask ?? null
      placeFrom.current = { id, next, placed: false }
      startPlacing(task)
      scroller.current?.focus({ preventScroll: true })
    },
    onOpen: (id) => setOpenId(id),
    onTap: tap.onTap,
    onEscape: () => { if (!placing) return false; setPlacing(null); return true },
  }
  const select = (id: string) => setSelectedId(id), open = (id: string) => { setSelectedId(id); setOpenId(id) }
  // A task's right-click menu, as in a list (calendar-task-menu); a lifted drag keeps the right-click.
  const taskMenu = useCalendarTaskMenu(useCallback((id: string) => rawMap.has(blockTaskId(id)), [rawMap]), setOpenId, !!drag)
  const step = (dir: 1 | -1) => goTo(addDaysISO(anchor, span * dir))
  const swipeHandlers = useSwipeDays(phoneGrid, !!drag || !!placing, step)
  const { color: { hueOf } } = chrome, gestures: AddGestures | undefined = previewing ? undefined : chrome.add

  const status = previewing && desktopHead
    ? <Suspense fallback={null}><ReplanPreview variant="bar" {...previewProps(rp, taskMap, today)} /></Suspense>
    : rp.missed > 0 && !placing ? <span className="inline-flex max-w-full flex-wrap items-center gap-x-3">
      <CalendarStatus status={feeds.status} online={online} fetchedAt={feeds.win?.fetchedAt} subs={feeds.subs} />
      <ReplanEntry count={rp.missed} onStart={rp.start} />
    </span>
      : <CalendarStatus placing={tap.tapping ? null : placing /* the tap bar says it (phone-split-planning D3) */} placingTask={placingTask} placingSlot={placingSlot ? slotName(placingSlot.slot) : undefined} status={feeds.status} online={online} fetchedAt={feeds.win?.fetchedAt} subs={feeds.subs} />
  const meta = chrome.chip ? <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-2">{chrome.chip}{status}</span> : status
  const overflow = <>
    <CalendarRangeMenuItems mode={mode} date={date} />
    <CalendarsToggle shown={feeds.eventsShown} subs={feeds.subs} menu />
    <CalendarCompletedToggle shown={showCompleted} />
    <MenuItem label={planOpen ? t('Hide the planning list') : t('Plan from a list')} icon="list" description={t('Drag tasks onto a time, or press s on one')} onSelect={() => chrome.plan(planOpen, togglePlan)} />
    {rp.missed > 0 && !previewing && <MenuItem label={t('Re-plan the rest of the day')} icon="calendar-clock" data-replan-item onSelect={rp.start} />}
    <MenuItem label={t('Frames…')} icon="rows-2" description={t('Shade the hours you keep for one kind of work')} data-frames-item onSelect={() => requestFrames()} />
    <MenuItem label={t('New slot')} icon="layers" description={t('One block for several small tasks')} data-new-slot onSelect={newSlotHere} />
    {!agenda && <ZoomItems zoom={zoom} />}
    {phone && <MenuItem label={t('Time grid')} icon="calendar-clock" checked={phoneGrid} data-phone-week-grid onSelect={() => act(saveGridPrefs({ ...prefs, phoneWeekGrid: !phoneGrid }))} />}
    {chrome.overflow}
  </>
  const range = useCalendarRangeRow({
    mode, date, inProject: !!chrome.scope, calendars: <CalendarsToggle shown={feeds.eventsShown} subs={feeds.subs} />,
    prev: mode === 'day' ? t('Previous day') : phoneGrid ? t('Previous days') : t('Previous week'),
    next: mode === 'day' ? t('Next day') : phoneGrid ? t('Next days') : t('Next week'),
    onPrev: () => step(-1), onNext: () => step(1), onToday: () => goTo(today),
  })

  return (
    <CalendarLoading.Provider value={!loaded}><PageBody width="full" flush className="page-fill flex select-none flex-col" data-calendar-page={mode} aria-busy={!loaded || undefined} onContextMenu={taskMenu.onContextMenu}>
        {taskMenu.element}
        <CalendarPageHeader chrome={chrome} title={title} meta={meta} actions={range.actions} today={range.today} overflow={overflow} />
        {/* Below 900 px the open planning list shares the space under the header with the grid (phone-split-planning D2). */}
        <PlanSplit gridShown={!agenda}>

        {/* Focusable, so the grid scrolls with the keyboard even when no block is in view (axe scrollable-region-focusable). */}
        <div ref={scroller} className="ui-scroller add-room-end relative min-h-0 flex-1 overflow-auto outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
          data-calendar-scroller data-main-scroller data-scroll-x tabIndex={0} role="region" aria-label={mode === 'week' ? t('Week calendar') : t('Day calendar')} {...swipeHandlers}>
          {agenda ? (
            <WeekAgenda days={days} today={today} frames={frames} taskMap={taskMap} hueOf={hueOf} projectionHue={projectionHue} deadlines={deadlines} selectedId={selectedId} subMap={feeds.subMap} zone={zone}
              onSelect={select} onOpen={open} onAdd={(d) => chrome.add.add({ date: d })} dayLength={prefs.dayLength}
              loadOf={(d) => dayLoad(shown, d.date, prefs.dayLength, meetings?.get(d.date)?.minutes ?? 0, slotCapacity([...d.slots.values()]), dayLoadProjections(d))} />
          ) : (
            <DayAxisStart.Provider value={axisStart}><GridScale.Provider value={zoom.pxPerMin}><CalendarGrid mode={mode} days={days} today={today} nowMinutes={nowMinutes} prefs={prefs} shown={shown} meetings={meetings} frames={frames} taskMap={taskMap} rawMap={rawMap} hueOf={hueOf} projectionHue={projectionHue} deadlines={deadlines} hidden={hidden} gestures={gestures} dragSlot={dragSlot}
              subMap={feeds.subMap} zone={zone} selectedId={selectedId} expanded={expanded} setExpanded={setExpanded} drag={drag} dragTask={dragTask}
              placing={placing} placingTask={placingTask} replanFor={previewing && desktopHead ? rp.ghostsFor : undefined} onSelect={select} onOpen={open} onDragStart={dragStart}
              onTapTime={tap.onTapTime} events={events} eventCommands={eventCommands} /></GridScale.Provider></DayAxisStart.Provider>
          )}
        </div>
        {tap.tapping && placingTask && <TapPlaceBar title={placingTask.title} onCancel={() => setPlacing(null)} />}
        </PlanSplit>

      {previewing && !desktopHead && <Suspense fallback={null}><ReplanPreview variant="sheet" {...previewProps(rp, taskMap, today)} /></Suspense>}

      {chrome.element}
      {drag && (dragTask || dragSlot) && (
        <DragLabel x={drag.x} y={drag.y} title={dragSlot ? slotName(dragSlot.slot) : dragTask!.title || t('Untitled')}
          detail={drag.target?.type === 'into-slot' ? slotName(slotIndex.get(slotKey(drag.target.slotId))?.slot ?? { title: '' }) : dragDetail(drag.target, axisStart)} />
      )}
    </PageBody></CalendarLoading.Provider>
  )
}

/**
 * The time a drag lands on, first: "11:00", "unscheduled", or a resize's end and length
 * ("12:30 · 1h 30m"), so a long title never hides it (GitHub issue #3009).
 */
function dragDetail(target: DropTarget | null, axisStart: number): string {
  switch (target?.type) {
    case 'slot': return formatTime(target.start)
    case 'lane': return t('unscheduled')
    case 'resize': return `${formatExtendedEnd(target.start + target.estimate, axisStart, formatTime)} · ${formatMinutes(target.estimate)}`
    case 'resize-start': return `${formatTime(target.start)} · ${formatMinutes(target.estimate)}`
    default: return ''
  }
}

/** The label that follows the pointer during a drag: the detail stays whole, the title truncates. */
function DragLabel({ x, y, title, detail }: { x: number; y: number; title: string; detail: string }) {
  return (
    <div className="pointer-events-none fixed z-overlay flex max-w-64 gap-1 whitespace-nowrap rounded-control bg-accent px-2 py-1 text-meta text-on-accent shadow-2" style={{ /* physical: follows the pointer */ left: x + 12, top: y + 12 }} data-drag-label>
      {detail && <span className="max-w-[75%] shrink-0 truncate tabular-nums" data-drag-detail>{detail} ·</span>}
      <span className="min-w-0 truncate">{title}</span>
    </div>
  )
}

/** Zoom in and out in the ⋯ menu, the way to zoom without a gesture (grid-zoom D4); they stay open to press again. */
function ZoomItems({ zoom }: { zoom: ReturnType<typeof useGridZoom> }) {
  return <>
    <MenuItem label={t('Zoom in')} icon="plus" keepOpen disabled={!zoom.zoomIn} data-grid-zoom="in" onSelect={() => zoom.zoomIn?.()} />
    <MenuItem label={t('Zoom out')} icon="minus" keepOpen disabled={!zoom.zoomOut} data-grid-zoom="out" onSelect={() => zoom.zoomOut?.()} />
  </>
}

/**
 * "3 blocks behind · Re-plan" in the header's lead line (replan-the-day D4). It wraps
 * rather than scroll the page sideways at 320 px in German (GitHub issue #2326).
 */
function ReplanEntry({ count, onStart }: { count: number; onStart: () => void }) {
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-1" data-replan-entry>
      <span>{t('{n, plural, one {# block behind} other {# blocks behind}}', { n: count })}</span>
      <span aria-hidden>·</span>
      <Button variant="ghost" size="sm" className="px-1 py-0 text-accent" onClick={onStart} data-replan-start>{t('Re-plan')}</Button>
    </span>
  )
}

function previewProps(rp: ReplanPreviewState, taskMap: Map<string, Task>, today: string) {
  return {
    proposal: rp.proposal!, taskMap, today, choice: rp.choice, onChoice: rp.setChoice,
    calendarsUnavailable: rp.calendarsUnavailable, onApply: rp.apply, onCancel: rp.cancel,
  }
}

function CalendarGrid({ mode, days, today, nowMinutes, prefs, shown, meetings, frames, taskMap, rawMap, hueOf, projectionHue, deadlines, hidden, gestures, subMap, zone, selectedId, expanded, setExpanded, drag, dragTask, dragSlot, placing, placingTask, replanFor, onTapTime, onSelect, onOpen, onDragStart, events, eventCommands }: {
  /** Changeable events by block id, and their queued changes by event id (calendar-event-edits). */
  events: Map<string, GridEvent>
  eventCommands: Map<string, EventCommand>
  /** The stored rows by id: span writes keep the due's time and zone (multi-day-tasks). */
  rawMap: Map<string, Task>
  /** The slot being dragged or resized (calendar-slots D5). */
  dragSlot?: SlotView
  mode: 'day' | 'week'
  days: DayData[]
  today: string
  nowMinutes: number
  prefs: GridPrefs
  shown: Task[]
  meetings: Map<string, DayMeetings> | null
  frames: Map<string, PlacedFrame[]>
  taskMap: Map<string, Task>
  hueOf: HueOf
  projectionHue: ProjectionHue
  /** Deadline markers per date (calendar-clarity D1). */
  deadlines: Map<string, Task[]>
  /** Tasks the filter hides per date. */
  hidden: Map<string, number>
  gestures?: AddGestures
  subMap: Map<string, CalendarSubscription>
  zone?: string
  selectedId: string | null
  expanded: string | null
  setExpanded: (key: string | null) => void
  drag: DragState | null
  dragTask?: Task
  placing: Placement | null
  placingTask?: Task
  /** The re-plan preview's ghosts of a day, while it is open on the grid. */
  replanFor?: (date: string) => ReplanGhosts | null
  /** During a tap placement: a tap on a day's time places the task there (plan-list-tap-to-place D3). */
  onTapTime?: (date: string, start: number) => void
  onSelect: (id: string) => void
  onOpen: (id: string) => void
  onDragStart: ReturnType<typeof useCalendarDrag>['start']
}) {
  const axisStart = useDayAxisStart()
  const previewFor = (d: DayData): Preview | null => {
    const colOf = (date: string, wallStart: number) => (axisStart > 0 && wallStart < axisStart ? addDaysISO(date, -1) : date)
    if (drag && isEventDrag(drag.taskId)) return eventGhost(drag, events, d.date, axisStart)
    if (drag && dragSlot) {
      const title = slotName(dragSlot.slot)
      if (drag.target?.type === 'slot' && colOf(drag.target.date, drag.target.start) === d.date) return { id: 'drag-ghost', start: drag.target.start, length: dragSlot.end - dragSlot.start, title }
      if (drag.target?.type === 'resize' && dragSlot.slot.date && colOf(dragSlot.slot.date, dragSlot.start) === d.date) return { id: 'drag-ghost', start: dragSlot.start, length: clampSlotMinutes(drag.target.estimate), title, resize: true }
      return null
    }
    if (drag && dragTask && drag.target?.type === 'slot' && colOf(drag.target.date, drag.target.start) === d.date) {
      return { id: 'drag-ghost', start: drag.target.start, length: dragTask.estimate_minutes ?? 30, title: dragTask.title }
    }
    const resized = drag && dragTask && drag.target?.type === 'resize' && dragTask.due?.date && colOf(dragTask.due.date, drag.target.start) === d.date ? d.blocks.get(dragTask.id) ?? d.timeBlocks.get(dragTask.id)?.block : undefined
    if (drag?.target?.type === 'resize' && dragTask && resized) return { id: 'drag-ghost', start: resized.start, length: drag.target.estimate, title: dragTask.title, resize: true }
    if (drag?.target?.type === 'resize-start' && dragTask && colOf(drag.target.date, drag.target.start) === d.date) return { id: 'drag-ghost', start: drag.target.start, length: drag.target.estimate, title: dragTask.title, resize: true }
    if (placing && placingTask && colOf(placing.date, placing.start) === d.date) return { id: 'placement-ghost', start: placing.start, length: placingTask.estimate_minutes ?? 30, title: placingTask.title }
    return null
  }
  // Spans (multi-day-tasks D3): one band across the columns, between the day names and the all-day strip.
  const dates = days.map((d) => d.date)
  const spans = uniqueSpans(days.map((d) => d.spans))
  const allDayOpen = useAllDayExpanded()
  // On a touch screen or a narrow window the lanes fold and scroll inside a capped region (GitHub issue 775).
  const compact = useCompactLane()
  const { pieces: cappedPieces, hiddenOn } = bandLayout(dates, spans, ALL_DAY_CAP)
  const spanRowsOn = (date: string) => cappedPieces.filter((p) => p.first <= date && date <= p.last).length
  const editable = useSpanEditable()
  usePreloadSpanDrag(true)
  const extend = (e: React.PointerEvent, task: Task) => {
    if (editable(task)) startExtend(e, rawMap.get(task.id) ?? task, (patch) => { act(spanWithUndo(task.id, patch)); onSelect(task.id) })
  }
  const header = (d: DayData, part: 'all' | 'head' | 'body') => (
    <DayHeader key={d.date} part={part} day={d} today={today} tasks={shown} meetings={meetings?.get(d.date) ?? null} prefs={prefs} showName={mode === 'week'} selectedId={selectedId} subMap={subMap} zone={zone}
      laneTarget={drag?.target?.type === 'lane' && drag.target.date === d.date} onSelect={onSelect} onOpen={onOpen}
      onPointerDown={(e, id) => onDragStart(e, { taskId: id, kind: 'move' })} hueOf={hueOf} projectionHue={projectionHue}
      deadlines={deadlines.get(d.date)} hidden={hidden.get(d.date) ?? 0} gestures={gestures}
      spanRows={spanRowsOn(d.date)} spanHidden={hiddenOn.get(d.date) ?? 0} onExtend={extend} compact={compact} dropping={!!drag} />
  )
  // The all-day row is drawn only while some day of the range uses it, or as the drop target of a drag (calm-calendar D2).
  const rowShown = !!drag || spans.length > 0 || days.some((d) => d.lane.length + d.laneProjected.length + d.allDay.length + (deadlines.get(d.date)?.length ?? 0) > 0)
  const gutter = (label: boolean) => (
    <div className={`shrink-0 pt-1 text-end text-hint text-faint ${axisStart > 0 ? 'w-16' : 'w-12'}`} aria-hidden>
      {label && <span className={axisStart > 0 ? 'pe-1.5' : 'pe-1'}>{t('all day')}</span>}
    </div>
  )
  return (
    <div className="min-w-full" style={{ width: mode === 'week' && days.length === 7 ? 'max(100%, 56rem)' : undefined }}>
      {/* Sticky header: day name, capacity, the span band, the all-day strip and the unscheduled lane of each column. */}
      {spans.length === 0 && !compact ? (
        <div className="sticky top-0 z-sticky flex border-b border-default bg-surface">
          {gutter(rowShown)}
          {days.map((d) => header(d, 'all'))}
        </div>
      ) : (
        <div className="sticky top-0 z-sticky border-b border-default bg-surface" data-span-header={spans.length > 0 ? '' : undefined}>
          <div className="flex">{gutter(rowShown)}{days.map((d) => header(d, 'head'))}</div>
          {spans.length > 0 && (
            <div className="flex">
              {gutter(false)}
              <Suspense fallback={null}><SpanBand days={dates} spans={spans} today={today} variant={mode === 'day' ? 'day' : 'week'} maxLanes={dates.some((d) => allDayOpen.has(d)) ? Infinity : ALL_DAY_CAP}
                selectedId={selectedId} hueOf={hueOf} projectionHue={projectionHue} drags onSelect={onSelect} onOpen={onOpen} stored={(id) => rawMap.get(id)}
                columnLines className="min-w-0 flex-1 pt-1" /></Suspense>
            </div>
          )}
          {compact ? (
            // The all-day strips and lanes scroll inside a capped region, so the hour grid keeps most of the screen.
            <div className="flex overflow-y-auto overscroll-contain" data-lane-region style={{ maxHeight: LANE_REGION_MAX }}>{gutter(false)}{days.map((d) => header(d, 'body'))}</div>
          ) : <div className="flex">{gutter(false)}{days.map((d) => header(d, 'body'))}</div>}
        </div>
      )}

      {/* Its own stacking layer, below the sticky header: the now line and ghosts never paint over the lanes (GitHub issue 775). */}
      <div className="isolate flex" data-calendar-grid>
        <HourGutter />
        {days.map((d) => (
          <DayColumn key={d.date} day={d} prefs={prefs} isToday={d.date === today} isPast={d.date < today} isWeekend={mode === 'week' && isWeekendDate(d.date)} canComplete={editable} nowMinutes={nowMinutes} taskMap={taskMap} hueOf={hueOf} projectionHue={projectionHue} gestures={gestures}
            subMap={subMap} zone={zone} selectedId={selectedId} draggingId={drag?.taskId ?? null} slotDrop={drag?.target?.type === 'into-slot' ? drag.target.slotId : null} expanded={expanded} setExpanded={setExpanded}
            preview={previewFor(d)} replan={replanFor?.(d.date)} frames={frames.get(d.date)} onTapTime={onTapTime} onSelect={onSelect} onOpen={onOpen} onDragStart={onDragStart}
            eventCommands={eventCommands} />
        ))}
      </div>
    </div>
  )
}
