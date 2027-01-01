// The Day and Week grid columns (OpenSpec `time-blocking`): the hour gutter, each
// day's header with capacity and unscheduled lane, and the day column with its
// task blocks, calendar events, "+N" overflow lists, ghosts and the now line.
import { tapTask } from './doubleTap'
import { act } from '../actionError'
import { completeWithUndo } from '../undoable'
import { useLayoutEffect, useRef, useState } from 'react'
import { DAY_MINUTES, dayLoad, DEFAULT_BLOCK_MINUTES, MIN_BLOCK_MINUTES, SLOT_MINUTES, slotFromOffset, type GridPrefs } from '../../lib/calendar'
import { axisHourInfo, formatExtendedEnd, itemDateForVisual, visualToWall, wallToVisual } from '../../lib/dayAxis'
import { timeBlocks } from '../../lib/timeBlocks'
import type { DayData } from '../../lib/calendarDays'
import { formatHour, formatDateParts } from '../../lib/dates'
import { formatMinutes } from '../../lib/duration'
import { t } from '../../lib/i18n'
import type { PlacedFrame } from '../../lib/frames'
import { slotCapacity, slotCount, slotName } from '../../lib/slots'
import type { PlacedBlock, Overflow } from '../../lib/layout'
import type { CalendarEvent, CalendarSubscription, EventCommand, Task } from '../../lib/types'
import { Button, Tooltip, TruncatedText, type HueName } from '../../ui'
import { EventChip } from '../CalendarEvents'
import { EventBlockView } from './EventBlock'
import type { useCalendarDrag } from '../calendarDrag'
import { ALL_DAY_CAP, toggleAllDay, useAllDayExpanded } from './allDayExpanded'
import { laneShape, setLaneFold, useLaneFold } from './laneFold'
import { CapacityLine, capacityState, capacityTooltip, hiddenByFilter } from './CapacityLine'
import { useCalendarLoading } from './calendarLoading'
import { tapTarget } from './tapPlace'
import { isEmptyPlace, startAddHold, type AddHere } from './addHere'
import { DeadlineDiamond, deadlineMark, DeadlineMarker } from './DeadlineMarker'
import { FrameBands } from './FrameBand'
import { SlotBlock } from './SlotBlock'
import { ProjectedItem } from './projections'
import type { Projection } from '../../lib/occurrences'
import type { DayMeetings } from './meetingCapacity'
import { formatTime, resizeZone, useDayAxisStart, useGridScale, type Preview } from './grid'

type DragStart = ReturnType<typeof useCalendarDrag>['start']
/** The hue of a task under the device's Colour by (calendar-clarity D3). */
export type HueOf = (task: Task) => HueName
/** The hue of a projection: its series' under Colour by (series-occurrences D3). */
export type ProjectionHue = (p: Projection) => HueName | undefined

/** A day's drawn projections, timed and date-only: the capacity counts these (series-occurrences D5). */
export const dayProjections = (day: DayData): Projection[] => [...[...day.projected.values()].map((x) => x.projection), ...day.laneProjected]
/** The projections a day's capacity counts: its drawn ones and the span projections due that day (multi-day-tasks D3). */
export const dayLoadProjections = (day: DayData): Projection[] => [...dayProjections(day), ...day.spans.flatMap((x) => (x.kind === 'projected' && x.projection.date === day.date ? [x.projection] : []))]
/** Adding with the pointer (calendar-clarity D2): the dialog and the menu of the view. */
export type AddGestures = Pick<AddHere, 'add' | 'menuAt'>

/** Double-click, right-click and long press on an empty part of an element add at the place `at` reads from the pointer. */
export function addHandlers(gestures: AddGestures | undefined, at: (e: React.MouseEvent | React.PointerEvent, el: HTMLElement) => { date: string; start?: number }) {
  if (!gestures) return {}
  return {
    onDoubleClick: (e: React.MouseEvent<HTMLElement>) => { if (isEmptyPlace(e.target, e.currentTarget)) gestures.add(at(e, e.currentTarget)) },
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
      if (!isEmptyPlace(e.target, e.currentTarget)) return
      e.preventDefault()
      gestures.menuAt(at(e, e.currentTarget), e.clientX, e.clientY)
    },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (!isEmptyPlace(e.target, e.currentTarget)) return
      const place = at(e, e.currentTarget)
      startAddHold(e, (x, y) => gestures.menuAt(place, x, y))
    },
  }
}

export function HourGutter() {
  const pxPerMin = useGridScale()
  const axisStart = useDayAxisStart()
  return (
    <div className={`relative shrink-0 ${axisStart > 0 ? 'w-16' : 'w-12'}`} style={{ height: DAY_MINUTES * pxPerMin }} aria-hidden data-hour-gutter>
      {Array.from({ length: 24 }, (_, h) => {
        const info = axisHourInfo(h, axisStart)
        const label = h === 0 && axisStart === 0 ? '' : info.minutes === 0 ? formatHour(info.hour) : `${String(info.hour).padStart(2, '0')}:${String(info.minutes).padStart(2, '0')}`
        return (
          <div key={h} className={`absolute text-hint tabular-nums text-faint ${axisStart > 0 ? 'inset-e-1.5 whitespace-nowrap' : 'inset-e-1'} ${h === 0 && axisStart > 0 ? 'translate-y-0 pt-0.5' : '-translate-y-1/2'}`} data-hour-label style={{ top: h * 60 * pxPerMin }}>
            {label}{info.nextDay && label ? <span className="ms-0.5 text-hint text-faint">+1</span> : null}
          </div>
        )
      })}
    </div>
  )
}

export function DayHeader({ day, today, tasks, meetings, prefs, showName, selectedId, subMap, zone, laneTarget, onSelect, onOpen, onPointerDown, hueOf, projectionHue, deadlines = NO_TASKS, hidden = 0, gestures, part = 'all', spanRows = 0, spanHidden = 0, onExtend, compact = false, dropping = false }: {
  day: DayData
  /** Something is being dragged: every day shows the row as the drop target that removes the time. */
  dropping?: boolean
  /**
   * A touch screen or a narrow window (GitHub issue 775): the day's date-only tasks
   * fold into one line of chips and "+N", the choice kept on this device.
   */
  compact?: boolean
  /**
   * With spans on screen (multi-day-tasks D3) the header is drawn in two parts around
   * the span band: the name and capacity, then the all-day strip and the lane.
   */
  part?: 'all' | 'head' | 'body'
  /** Span bars the band draws on this day, and spans it leaves out: both count toward the strip's cap. */
  spanRows?: number
  spanHidden?: number
  /** The trailing end of a date-only lane task (multi-day-tasks D2): dragging it makes the task a span. */
  onExtend?: (e: React.PointerEvent, task: Task) => void
  projectionHue?: ProjectionHue
  today: string
  /** Every task of the shown days, filtered or not: capacity counts the day (calendar-clarity D4). */
  tasks: Task[]
  /** Deadline markers of the day (calendar-clarity D1). */
  deadlines?: readonly Task[]
  /** Tasks of the day the calendar's filter hides. */
  hidden?: number
  gestures?: AddGestures
  /** Counted meetings of the day, or null when this device does not count them. */
  meetings: DayMeetings | null
  prefs: GridPrefs
  showName: boolean
  selectedId: string | null
  subMap: Map<string, CalendarSubscription>
  zone?: string
  laneTarget: boolean
  onSelect: (id: string) => void
  onOpen: (id: string) => void
  onPointerDown: (e: React.PointerEvent, id: string) => void
  hueOf: HueOf
}) {
  const load = dayLoad(tasks, day.date, prefs.dayLength, meetings?.minutes ?? 0, slotCapacity([...day.slots.values()]), dayLoadProjections(day))
  const d = Number(day.date.slice(8))
  const weekdayName = formatDateParts(day.date, { weekday: 'short' })
  const choice = useLaneFold()
  const count = day.lane.length + day.laneProjected.length
  const shape = compact ? laneShape(count, choice) : { toggle: false, open: true }
  const dayExpanded = useAllDayExpanded().has(day.date)
  const loading = useCalendarLoading()
  // A folded lane opens while the keyboard selection is one of its tasks, so the selection stays visible.
  const open = shape.open || (selectedId !== null && day.lane.some((tk) => tk.id === selectedId))
  // A Week day over capacity is also a quiet tint of its head, said to a screen reader (rows-one-system D7).
  const over = showName ? (load.overTasks ? 'tasks' : load.overWithEvents ? 'meetings' : null) : null
  // The day's name takes the add gestures of a date-only task, as the all-day row did when it was always drawn (calm-calendar D2).
  const head = (
    <div className="@container/dayhead" data-day-head={day.date} {...addHandlers(gestures, () => ({ date: day.date }))}>
      <div data-day-over={over ?? undefined} className={`flex flex-col items-start px-1 @min-[9.25rem]/dayhead:flex-row @min-[9.25rem]/dayhead:items-baseline @min-[9.25rem]/dayhead:justify-between @min-[9.25rem]/dayhead:gap-1 ${over ? `rounded-chip ${over === 'tasks' ? 'bg-danger-soft' : 'bg-warning-soft'}` : ''}`}>
        {showName ? (
          <span className="min-w-0 max-w-full">
            <TruncatedText data-day-name="" className={`max-w-full text-meta font-medium ${day.date === today ? 'text-accent' : 'text-muted'}`} text={`${weekdayName} ${d}`} />
            {over && <span className="sr-only">{capacityState(load)}</span>}
          </span>
        ) : <span />}
        {/* The Week shows the hours beside the name where the column is wide enough for both (week-day-totals). */}
        {(!showName || load.planned > 0) && (
          <Tooltip label={[capacityTooltip(load, prefs.dayLength, meetings), hiddenByFilter(hidden)].filter(Boolean).join(' ')}>
            <CapacityLine load={load} dayLength={prefs.dayLength} unestimated={!showName} focusable={!showName} sayOver={!showName}
              className={`${showName ? 'hidden @min-[9.25rem]/dayhead:inline' : ''} ${loading ? 'invisible' : ''}`} />
          </Tooltip>
        )}
      </div>
    </div>
  )
  // The day's date-only tasks and repeats, as rows (calm-calendar D2).
  const rows = [
    ...day.lane.map((task) => (
      <button data-drag-id="calendar-lane-task"
        key={task.id}
        type="button"
        data-cal-id={task.id}
        data-lane-task={task.id}
        onPointerDown={task.completed_at ? undefined : (e) => onPointerDown(e, task.id)}
        onClick={(e) => tapTask(e, task.id, onSelect, onOpen)}
        onDoubleClick={() => onOpen(task.id)}
        className={`ui-block ui-block--row ui-block--task relative flex w-full touch-manipulation items-center gap-1 truncate px-1.5 py-0.5 text-start text-meta ${task.completed_at || day.date < today ? 'ui-block--past' : ''} ${selectedId === task.id ? 'ring-1 ring-accent' : ''}`}
        data-hue={hueOf(task)}
      >
        <span dir="auto" className={`truncate ${task.completed_at && !task.skipped ? 'line-through' : ''}`}>{task.title || t('Untitled')}</span>
        {task.completed_at ? <span className="sr-only">{task.skipped ? t('Skipped') : t('(completed)')}</span> : null}
        {task.deadline === day.date && !task.completed_at && <><DeadlineDiamond past={day.date < today} /><span className="sr-only">, {deadlineMark(task, day.date)}</span></>}
        {task.estimate_minutes ? <span className="ms-auto shrink-0 text-hint tabular-nums">{formatMinutes(task.estimate_minutes)}</span> : null}
        {/* The trailing end: drag it onto a later day to make the task a span (multi-day-tasks D2). */}
        {onExtend && !task.completed_at && !task.due?.time && <span data-drag-id="calendar-lane-extend" aria-hidden data-span-handle="extend" onPointerDown={(e) => onExtend(e, task)} className="absolute inset-y-0 end-0 w-2 cursor-ew-resize touch-none" />}
      </button>
    )),
    ...day.laneProjected.map((p) => <ProjectedItem key={p.id} p={p} hue={projectionHue?.(p)} variant="row" className="truncate" onDrag={(e) => onPointerDown(e, p.id)} />),
  ]
  // With a mouse, at most three rows in all (span bars, deadlines and events, then tasks), and one "+N more" that shows
  // the rest on this device. A keyboard selection among the hidden tasks shows them, as Month's cell does (calm-calendar D2).
  const stripItems = deadlines.length + day.allDay.length
  const stripRoom = Math.max(0, ALL_DAY_CAP - spanRows)
  const laneRoom = Math.max(0, stripRoom - stripItems)
  const selectedAt = selectedId === null ? -1 : [...day.lane.map((tk) => tk.id), ...day.laneProjected.map((p) => p.id)].indexOf(selectedId)
  const hiddenAll = compact ? 0 : Math.max(0, stripItems - stripRoom) + spanHidden + Math.max(0, count - laneRoom)
  const showAll = dayExpanded || selectedAt >= laneRoom
  const shownRows = compact || showAll ? rows : rows.slice(0, laneRoom)
  const stillHidden = showAll ? hiddenAll - Math.max(0, count - laneRoom) : hiddenAll
  const body = <>
      {stripItems + spanHidden > 0 && <AllDayStrip day={day} deadlines={deadlines} today={today} subMap={subMap} zone={zone} onOpen={onOpen} spanRows={spanRows} spanHidden={spanHidden} more={compact} />}
      {((shownRows.length > 0 || (compact && count > 0)) || dropping) && <div
        data-drop-lane={day.date}
        {...addHandlers(gestures, () => ({ date: day.date }))}
        role="group"
        aria-label={t('Unscheduled on {date}', { date: day.date })}
        data-lane-open={shape.toggle ? String(open) : undefined}
        // Nothing is drawn for a day without date-only tasks; while something is dragged every day shows its drop target (calm-calendar D2).
        className={`space-y-0.5 rounded-control mt-1 ${dropping ? `min-h-8 border border-dashed p-0.5 ${laneTarget ? 'border-accent bg-accent-soft' : 'border-default'}` : ''}`}
      >
        {shape.toggle && !open && (
          // One line: the chips that fit and "+N". Still the lane's drop target while folded.
          <button type="button" data-lane-toggle={day.date} aria-expanded={false} onClick={() => setLaneFold('open')}
            className="flex min-h-8 w-full touch-manipulation items-center gap-1 rounded-chip text-start text-meta hover:bg-hover">
            <span className="sr-only">{t('Unscheduled')}</span>
            <LaneLine day={day} hueOf={hueOf} count={count} />
          </button>
        )}
        {open && shownRows}
        {shape.toggle && open && (
          <Button variant="ghost" size="sm" className="w-full justify-start" data-lane-toggle={day.date} aria-expanded onClick={() => setLaneFold('closed')}>{t('Show less')}</Button>
        )}
      </div>}
      {(dayExpanded ? hiddenAll > 0 : stillHidden > 0) && (
        <Button variant="ghost" size="sm" className="mt-0.5 w-full justify-start" aria-expanded={dayExpanded} data-lane-more={day.date}
          onClick={() => toggleAllDay(day.date)}>
          {dayExpanded ? t('Show less') : t('+{hidden} more', { hidden: stillHidden })}
        </Button>
      )}
  </>
  if (part === 'head') return <div className="min-w-0 flex-1 border-s border-default px-1 pt-1" data-day-header={day.date}>{head}</div>
  if (part === 'body') return <div className="min-w-0 flex-1 border-s border-default px-1 pb-1" data-day-strip={day.date}>{body}</div>
  return (
    <div className="min-w-0 flex-1 border-s border-default px-1 pb-1 pt-1" data-day-header={day.date}>
      {head}
      {body}
    </div>
  )
}

/**
 * A folded day's date-only tasks as one line (calm-calendar D2): the chips that fit,
 * then "+N" for the rest. The chips past the line's end are measured out after layout.
 */
function LaneLine({ day, hueOf, count }: { day: DayData; hueOf: HueOf; count: number }) {
  const line = useRef<HTMLSpanElement>(null)
  const [fit, setFit] = useState(count)
  useLayoutEffect(() => {
    const el = line.current
    if (!el) return
    const measure = () => {
      const box = el.getBoundingClientRect()
      const chips = [...el.children] as HTMLElement[]
      // Either direction: a chip fits when it lies inside the line. At least one shows, truncated.
      const n = chips.filter((c) => { const r = c.getBoundingClientRect(); return r.left >= box.left - 1 && r.right <= box.right + 1 }).length
      setFit(Math.max(1, Math.min(n, count)))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [count, day])
  const items = [
    ...day.lane.map((task) => ({ id: task.id, title: task.title, hue: hueOf(task) as string | undefined })),
    ...day.laneProjected.map((p) => ({ id: p.id, title: p.title, hue: undefined })),
  ]
  return (
    <>
      <span ref={line} className="flex min-w-0 flex-1 gap-1 overflow-hidden">
        {items.map((it, i) => (
          <span key={it.id} data-lane-chip={it.id} data-hue={it.hue} aria-hidden={i >= fit || undefined}
            className={`ui-block ui-block--row ui-block--task max-w-full shrink-0 truncate px-1.5 py-0.5 ${i >= fit ? 'invisible' : ''}`}>
            <span dir="auto">{it.title || t('Untitled')}</span>
          </span>
        ))}
      </span>
      {count > fit && <span data-lane-count className="shrink-0 px-1 text-hint tabular-nums text-muted">{t('+{n}', { n: count - fit })}</span>}
    </>
  )
}

/** From this height a task block shows its time line under the title. */
export const BLOCK_TIME_LINE_FROM = 30

/**
 * Title lines a task block of `height` px holds: after its 4 px of padding and the
 * time line when it has one, at the title's line height (text-meta, 18 px). Counted
 * at 16 px a long title took more room than it was given and pushed the time line
 * out of the block while it was extended (GitHub issue 2753).
 */
export function blockTitleLines(height: number, timeLine = height >= BLOCK_TIME_LINE_FROM): number {
  return Math.max(1, Math.floor((height - 4 - (timeLine ? 16 : 0)) / 18))
}

/** From this length (minutes) a block shows its time range on a second line; a shorter one is one line (calm-calendar). */
export const BLOCK_RANGE_FROM_MINUTES = 60

/** Height a drag ghost needs for its time line: the 16 px line, its 2 px dashed edges and 2 px padding. */
export const GHOST_TIME_LINE_FROM = 24

/**
 * The dashed ghost of a drag, a resize or a placement: its time line first (start–end,
 * and a resize's length), then as many title lines as fit under it, so a long title
 * never hides the times while a block is resized (GitHub issue 2938). Too short for
 * that, one line reads the start and the title.
 */
export function DragGhost({ preview }: { preview: Preview }) {
  const pxPerMin = useGridScale()
  const axisStart = useDayAxisStart()
  const vStart = wallToVisual(preview.start, axisStart)
  const height = Math.max(SLOT_MINUTES, Math.min(preview.length, DAY_MINUTES - vStart)) * pxPerMin
  const end = preview.start + preview.length
  const endLabel = formatExtendedEnd(end, axisStart, formatTime)
  const title = preview.title || t('Untitled')
  const lines = Math.floor((height - GHOST_TIME_LINE_FROM) / 18)
  return (
    <div
      data-cal-id={preview.id}
      data-ghost
      className={`pointer-events-none absolute inset-x-0.5 z-panel overflow-hidden rounded-control border-2 border-dashed border-accent bg-accent/15 px-1.5 text-strong ${height < 20 ? 'py-0 text-hint leading-[10px]' : 'py-0.5 text-meta'}`}
      style={{ top: vStart * pxPerMin, height }}
    >
      {height >= GHOST_TIME_LINE_FROM ? (
        <>
          <div dir="ltr" data-ghost-time className="truncate text-hint tabular-nums rtl:text-end">
            {formatTime(preview.start)}–{endLabel}
            {preview.resize && <span className="ms-1">{formatMinutes(preview.length)}</span>}
          </div>
          {lines > 0 && (
            <span dir="auto" data-ghost-title className={`block font-medium ${lines > 1 ? 'break-words' : 'truncate'}`}
              style={lines > 1 ? { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden' } : undefined}>{title}</span>
          )}
        </>
      ) : (
        <div className="truncate"><span className="text-hint tabular-nums">{formatTime(preview.start)}</span> <span dir="auto">{title}</span></div>
      )}
    </div>
  )
}

/** The re-plan preview on a day (replan-the-day D4): ghosts at the new places, the originals faint. */
export interface ReplanGhosts {
  ghosts: (Preview & { hue?: string })[]
  /** Task id → its proposed start. */
  movesTo: Map<string, number>
}

/** One Re-plan proposal ghost: short blocks stay on one truncated line so long titles never wrap out of sight. */
export function ReplanGhost({ ghost: g }: { ghost: ReplanGhosts['ghosts'][number] }) {
  const pxPerMin = useGridScale()
  const axisStart = useDayAxisStart()
  const height = Math.max(MIN_BLOCK_MINUTES, Math.min(g.length, DAY_MINUTES - g.start)) * pxPerMin
  const short = height < 36
  return (
    <div data-replan-ghost={g.id} data-hue={g.hue} aria-hidden
      className={`ui-block ui-block--ghost pointer-events-none absolute inset-x-0.5 z-panel overflow-hidden px-1.5 py-0.5 text-meta ${short ? 'flex items-center gap-1' : ''}`}
      style={{ top: g.start * pxPerMin, height }}>
      <span className="shrink-0 text-hint tabular-nums">{formatTime((g.start + axisStart) % DAY_MINUTES)}</span> <span dir="auto" className={short ? 'min-w-0 flex-1 truncate font-medium' : 'truncate font-medium'}>{g.title || t('Untitled')}</span>
    </div>
  )
}

export function DayColumn({ day, prefs, isToday, isPast = false, isWeekend = false, nowMinutes, taskMap, hueOf, projectionHue, subMap, zone, selectedId, draggingId, slotDrop = null, expanded, setExpanded, preview, replan, frames, gestures, onTapTime, onSelect, onOpen, onDragStart, eventCommands, canComplete = NEVER }: {
  day: DayData
  /** Whether the viewer may complete a task from its block's circle. */
  canComplete?: (task: Task) => boolean
  /** A Saturday or Sunday: the column sits on a faint tint (calm-calendar D2). */
  isWeekend?: boolean
  /** Queued changes of events by event id (calendar-event-edits D6): a block draws its own as saving. */
  eventCommands?: Map<string, EventCommand>
  /** The day's frame occurrences (calendar-frames D3): background bands below every block. */
  frames?: readonly PlacedFrame[]
  prefs: GridPrefs
  isToday: boolean
  /** The day is before the logical today: its blocks are dimmed (surfaces-v2 D3). */
  isPast?: boolean
  nowMinutes: number
  taskMap: Map<string, Task>
  hueOf: HueOf
  projectionHue?: ProjectionHue
  subMap: Map<string, CalendarSubscription>
  zone?: string
  selectedId: string | null
  draggingId: string | null
  /** Adding with the pointer (calendar-clarity D2). */
  gestures?: AddGestures
  /** During a tap placement: a tap on this day places the task at that quarter hour (plan-list-tap-to-place D3). */
  onTapTime?: (date: string, start: number) => void
  /** The slot a dragged task would be added to (calendar-slots D3). */
  slotDrop?: string | null
  expanded: string | null
  setExpanded: (key: string | null) => void
  preview: Preview | null
  replan?: ReplanGhosts | null
  onSelect: (id: string) => void
  onOpen: (id: string) => void
  onDragStart: DragStart
}) {
  const pxPerMin = useGridScale()
  const axisStart = useDayAxisStart()
  const visualStartMin = Math.max(0, prefs.startHour * 60 - axisStart)
  const visualEndMin = Math.min(DAY_MINUTES, Math.max(0, prefs.endHour * 60 - axisStart))
  const startPx = visualStartMin * pxPerMin
  const endPx = visualEndMin * pxPerMin
  const hover = useRef<HTMLDivElement>(null)
  const visualSlotOf = (e: React.MouseEvent | React.PointerEvent, el: HTMLElement) => slotFromOffset(e.clientY - el.getBoundingClientRect().top, pxPerMin)
  const wallPlace = (e: React.MouseEvent | React.PointerEvent, el: HTMLElement) => {
    const w = visualToWall(day.date, visualSlotOf(e, el), axisStart)
    return { date: w.date, start: w.minutes }
  }
  // A faint highlight of the quarter hour under a fine pointer (calendar-clarity D2), moved without a re-render.
  const track = (e: React.PointerEvent<HTMLDivElement>) => {
    const h = hover.current
    if (!h) return
    const show = e.pointerType === 'mouse' && isEmptyPlace(e.target, e.currentTarget)
    h.hidden = !show
    if (show) h.style.top = `${visualSlotOf(e, e.currentTarget) * pxPerMin}px`
  }
  return (
    <div
      data-drop-day={day.date}
      {...addHandlers(gestures, wallPlace)}
      onPointerMove={gestures ? track : undefined}
      onPointerLeave={() => { if (hover.current) hover.current.hidden = true }}
      onClick={onTapTime ? (e) => {
        const at = tapTarget(e.target, e.currentTarget, () => visualSlotOf(e, e.currentTarget), preview?.id === 'placement-ghost' ? wallToVisual(preview.start, axisStart) : null)
        if (at !== null) {
          const w = visualToWall(day.date, at, axisStart)
          onTapTime(w.date, w.minutes)
        }
      } : undefined}
      data-weekend={isWeekend || undefined}
      className={`relative min-w-0 flex-1 border-s border-default ${isWeekend ? 'ui-weekend' : ''}`}
      style={{
        height: DAY_MINUTES * pxPerMin,
        // Hour lines only, in the theme's border colour (calm-calendar D2).
        backgroundImage: 'linear-gradient(to bottom, var(--ot-border) 1px, transparent 1px)',
        backgroundSize: `100% ${60 * pxPerMin}px`,
      }}
    >
      {/* Outside the configured hours: shaded but still usable. */}
      {visualStartMin > 0 && <div className="pointer-events-none absolute inset-x-0 top-0 bg-sunken" style={{ height: startPx }} />}
      {visualEndMin < DAY_MINUTES && <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-sunken" style={{ top: endPx }} />}
      {frames && frames.length > 0 && <FrameBands frames={frames} date={day.date} past={isPast} />}
      {gestures && <div ref={hover} hidden aria-hidden data-slot-hover className="pointer-events-none absolute inset-x-0 bg-hover" style={{ height: SLOT_MINUTES * pxPerMin }} />}

      {day.layout.blocks.filter((b) => !b.hidden).map((b) => {
        const ev = day.events.get(b.id)
        if (ev) {
          const evDate = itemDateForVisual(day.date, b.start, axisStart)
          return <EventBlockView key={b.id} block={ev} visualStart={b.start} visualEnd={b.end} date={evDate} lane={b.lane} lanes={b.lanes} overlap={b.overlap} pxPerMinute={pxPerMin}
            minHeight={MIN_BLOCK_MINUTES * pxPerMin} sub={subMap.get(ev.event.subscriptionId)} zone={zone} selected={selectedId === b.id}
            dragging={draggingId === b.id} command={eventCommands?.get(ev.event.id)} onDragStart={onDragStart} onSelect={onSelect} />
        }
        const pj = day.projected.get(b.id)
        if (pj) {
          // A projected occurrence (series-occurrences D3): read-only, in the overlap layout like an event.
          // Dragged by an editor, it moves this occurrence alone (series-exceptions D4).
          return <ProjectedItem key={b.id} p={pj.projection} hue={projectionHue?.(pj.projection)} variant="block"
            onDrag={(e) => onDragStart(e, { taskId: pj.projection.id, kind: 'move', grabOffset: e.clientY - e.currentTarget.getBoundingClientRect().top })} style={{
            top: b.start * pxPerMin, height: Math.max(MIN_BLOCK_MINUTES * pxPerMin, (b.end - b.start) * pxPerMin),
            insetInlineStart: `calc(${(b.lane / b.lanes) * 100}% + 2px)`, width: `calc(${100 / b.lanes}% - 4px)`,
          }} />
        }
        const sv = day.slots.get(b.id)
        if (sv) {
          return <SlotBlock key={b.id} view={sv} b={b} past={isPast} selected={selectedId === b.id} dragging={draggingId === b.id}
            dropTarget={slotDrop === sv.slot.id} onSelect={onSelect} onOpen={onOpen} onDragStart={onDragStart} />
        }
        const tb = day.timeBlocks.get(b.id)
        if (tb) {
          const tbDate = itemDateForVisual(day.date, b.start, axisStart)
          const tbMinutes = timeBlocks(tb.task)[tb.index]?.minutes ?? (tb.block.end - tb.block.start)
          // One of the task's other time blocks (task-time-blocks D4): drawn like its block, selected and opened as the task.
          return <TaskBlock key={b.id} b={b} block={tb.block} task={tb.task} date={tbDate} past={isPast} hue={hueOf(tb.task)} selected={selectedId === tb.task.id}
            dragging={draggingId === b.id} place={tb} minutes={tbMinutes} canComplete={canComplete(tb.task)} onSelect={onSelect} onOpen={onOpen} onDragStart={onDragStart} />
        }
        const task = taskMap.get(b.id)
        const block = day.blocks.get(b.id)
        if (!task || !block) return null
        const taskDate = itemDateForVisual(day.date, b.start, axisStart)
        return <TaskBlock key={b.id} b={b} block={block} task={task} date={taskDate} past={isPast} hue={hueOf(task)} selected={selectedId === b.id}
          dragging={draggingId === b.id} movesTo={replan?.movesTo.get(b.id)} place={day.blockPlace.get(b.id)} canComplete={canComplete(task)} onSelect={onSelect} onOpen={onOpen} onDragStart={onDragStart} />
      })}

      {replan?.ghosts.map((g) => (
        <ReplanGhost key={g.id} ghost={g} />
      ))}

      {day.layout.overflow.map((o) => (
        <OverflowStack key={`${day.date}:${o.start}`} o={o} day={day} taskMap={taskMap} selectedId={selectedId} expanded={expanded} setExpanded={setExpanded}
          onSelect={onSelect} onOpen={onOpen} onDragStart={onDragStart} />
      ))}

      {preview && <DragGhost preview={preview} />}

      {isToday && (() => {
        const visualNow = nowMinutes - axisStart
        if (visualNow < 0 || visualNow >= DAY_MINUTES) return null
        return (
          <div data-now-line className="pointer-events-none absolute inset-x-0 z-sticky border-t-2 border-accent" style={{ top: visualNow * pxPerMin }}>
            <span className="absolute -inset-s-1 -top-1.5 h-3 w-3 rounded-full bg-accent" />
          </div>
        )
      })()}
    </div>
  )
}

/** One task block: drag to move, drag its upper edge to change the start or its lower edge the end, double-click to open. */
function TaskBlock({ b, block, task, date, past, hue, selected, dragging, movesTo, place, minutes, canComplete, onSelect, onOpen, onDragStart }: {
  b: PlacedBlock
  /** The viewer may complete the task: the circle is drawn (calm-calendar D3). */
  canComplete: boolean
  /** Its place among the task's blocks when it has several (task-time-blocks D4): "2 of 3". */
  place?: { nth: number; of: number }
  /** A listed block's own length; the due block reads the task's estimate. */
  minutes?: number
  block: NonNullable<ReturnType<DayData['blocks']['get']>>
  task: Task
  date: string
  past: boolean
  /** The block's hue under Colour by (calendar-clarity D3): the fill and edge rules apply to any palette hue. */
  hue: HueName
  selected: boolean
  dragging: boolean
  /** The start a re-plan preview proposes: the block is drawn in the faint past tone. */
  movesTo?: number
  onSelect: (id: string) => void
  onOpen: (id: string) => void
  onDragStart: DragStart
}) {
  const pxPerMin = useGridScale()
  const axisStart = useDayAxisStart()
  const top = b.start * pxPerMin
  // At least one title line tall; the layout gives such blocks their own lane (issue 526).
  const height = Math.max(MIN_BLOCK_MINUTES * pxPerMin, (b.end - b.start) * pxPerMin)
  const ghost = dragging ? 'opacity-40' : '' // tone-lint-allow: the dragged block's ghost
  // An hour or longer: the time range on a second line; shorter, one line with the start after the title (calm-calendar).
  const rangeLine = b.end - b.start >= BLOCK_RANGE_FROM_MINUTES && height >= BLOCK_TIME_LINE_FROM
  const lines = rangeLine ? blockTitleLines(height, true) : 1
  const title = task.title || t('Untitled')
  const inlineStart = `calc(${(b.lane / b.lanes) * 100}% + 2px)`
  const length = minutes ?? task.estimate_minutes
  const rawEnd = block.estimated && (length ?? 0) > 0 ? block.start + length! : block.end
  const endLabel = formatExtendedEnd(rawEnd, axisStart, formatTime)
  // The task's id for selection and opening; a listed block's own id (b.id) for dragging it.
  const taskId = task.id
  const nth = place ? t('{n} of {count}', { n: place.nth, count: place.of }) : ''
  const movesLabel = movesTo === undefined ? undefined : formatExtendedEnd(movesTo, axisStart, formatTime)
  return (<>
    <div data-drag-id="calendar-block"
      data-cal-id={b.id}
      data-block={b.id}
      data-overlap={b.overlap || undefined}
      data-estimated={block.estimated || undefined}
      data-hue={hue}
      data-replan-from={movesLabel}
      role="button"
      tabIndex={-1}
      onPointerDown={(e) => {
        if (task.completed_at) return
        // The lowest few pixels resize the end, the highest few the start (GitHub issue 355); the rest moves the block.
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
        const zone = resizeZone(rect.height, e.pointerType)
        if (e.clientY >= rect.bottom - zone) onDragStart(e, { taskId: b.id, kind: 'resize', blockStart: block.start, blockDate: date })
        else if (e.clientY <= rect.top + zone) onDragStart(e, { taskId: b.id, kind: 'resize-start', blockEnd: block.start + (length || DEFAULT_BLOCK_MINUTES), blockDate: date })
        // Alt (Option) drags a copy: a new block of the task where it is dropped (task-time-blocks D6).
        else onDragStart(e, { taskId: b.id, kind: 'move', grabOffset: e.clientY - rect.top, copy: e.altKey })
      }}
      onClick={(e) => tapTask(e, taskId, onSelect, onOpen)}
      onDoubleClick={() => onOpen(taskId)}
      // Filled, not outlined (surfaces-v2 D1): the project's soft fill, a hue edge, strong text; dashed edge without an estimate.
      // A soft fill in the hue, led by the completion circle (calm-calendar D2, D3); dashed outline without an estimate.
      className={`ui-block ui-block--task absolute z-raised ${task.completed_at ? '' : 'cursor-grab'} touch-manipulation overflow-hidden pe-1.5 ${height < 20 ? 'py-0 text-hint leading-[10px]' : 'py-0.5 text-meta'} ${block.estimated ? '' : 'ui-block--dashed'} ${past || task.completed_at || movesTo !== undefined ? 'ui-block--past' : ''} ${selected ? 'ring-2 ring-accent' : ''} ${ghost}`}
      style={{
        top, height,
        insetInlineStart: inlineStart,
        width: `calc(${100 / b.lanes}% - 4px)`,
      }}
    >
      {/* Named by its content (WCAG 2.5.3 Label in Name): the spoken text is visually hidden, the visible one is not read twice. */}
      <span className="sr-only">{[task.title || t('Untitled'), task.completed_at ? (task.skipped ? t('Skipped') : t('(completed)')) : '', block.estimated ? t('{time} for {duration}', { time: formatTime(block.start), duration: formatMinutes(length!) }) : t('{time}, no estimate', { time: formatTime(block.start) }), nth, b.overlap ? t('overlaps another item') : '', movesLabel !== undefined ? t('moves to {time}', { time: movesLabel }) : '', task.completed_at ? '' : deadlineMark(task, date)].filter(Boolean).join(', ')}</span>
      <div aria-hidden className="flex items-start gap-1">
        {/* The room the completion circle sits in: it is drawn beside the block, not inside its button. */}
        <span className="ui-block-check-room shrink-0" />
        {/* As much of the title as the block's height holds, then an ellipsis (rows-one-system D7). */}
        <span dir="auto" className={`min-w-0 flex-1 font-medium ${lines > 1 ? 'break-words' : 'truncate'} ${task.completed_at && !task.skipped ? 'line-through' : ''}`}
          style={lines > 1 ? { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden' } : undefined}>{title}</span>
        {!rangeLine && <span data-block-start className="shrink-0 text-hint tabular-nums text-muted">{formatTime(block.start)}</span>}
        {task.deadline === date && !task.completed_at && <DeadlineDiamond past={past} className="mt-1" />}
        {b.overlap && <span data-overlap-marker className="shrink-0 text-warning" aria-hidden>⧉</span>}
      </div>
      {rangeLine && (
        <div aria-hidden dir="ltr" data-block-range className="ui-block-check-indent truncate text-hint tabular-nums text-muted rtl:text-end">
          <span className="tabular-nums">{formatTime(block.start)}–{endLabel}</span>
        </div>
      )}
      {place && height >= BLOCK_TIME_LINE_FROM + 16 && <div aria-hidden data-block-place className="truncate text-hint text-muted">{nth}</div>}
      {!task.completed_at && <div
        data-resize-start-handle
        aria-hidden
        className="absolute inset-x-0 top-0 h-1.5 cursor-ns-resize touch-none hover:bg-accent/30"
      />}
      {!task.completed_at && <div
        data-resize-handle
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize touch-none hover:bg-accent/30"
      />}
    </div>
    {/* The completion circle (calm-calendar D3): a list row's checkbox, a sibling laid over the block's start so it is
        not nested in the block's button; absent on a read-only task, filled on a completed one. */}
    {task.completed_at
      ? canComplete
        ? <button type="button" tabIndex={-1} data-block-check="done" data-hue={hue} aria-label={t('Reopen {title}', { title })}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); act(completeWithUndo(taskId, false)) }}
            className={`ui-block-check ui-block-check--done absolute z-raised ${past ? 'ui-block-check--past' : ''}`} style={{ top: top + (height < 20 ? -3 : 0), insetInlineStart: inlineStart }} />
        : <span aria-hidden data-block-check="done" data-hue={hue} className={`ui-block-check ui-block-check--done pointer-events-none absolute z-raised ${past ? 'ui-block-check--past' : ''}`} style={{ top: top + (height < 20 ? -3 : 0), insetInlineStart: inlineStart }} />
      : canComplete && <button type="button" tabIndex={-1} data-block-check={taskId} data-hue={hue} aria-label={t('Complete {title}', { title })}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); act(completeWithUndo(taskId, true)) }}
          className={`ui-block-check absolute z-raised ${past || movesTo !== undefined ? 'ui-block-check--past' : ''} ${ghost}`} style={{ top: top + (height < 20 ? -3 : 0), insetInlineStart: inlineStart }} />}
  </>)
}

/** A "+N" marker of overlapping items and, while open, the list of them. */
function OverflowStack({ o, day, taskMap, selectedId, expanded, setExpanded, onSelect, onOpen, onDragStart }: {
  o: Overflow
  day: DayData
  taskMap: Map<string, Task>
  selectedId: string | null
  expanded: string | null
  setExpanded: (key: string | null) => void
  onSelect: (id: string) => void
  onOpen: (id: string) => void
  onDragStart: DragStart
}) {
  const pxPerMin = useGridScale()
  const key = `${day.date}:${o.start}`
  const open = expanded === key
  return (
    <div className="absolute z-sticky" style={{ top: o.start * pxPerMin, insetInlineStart: `calc(${(o.lane / o.lanes) * 100}% + 2px)`, width: `calc(${100 / o.lanes}% - 4px)` }}>
      <Tooltip label={t('{count} more overlapping items', { count: o.ids.length })}>
        <button
          type="button"
          data-overflow={o.ids.length}
          className="w-full rounded-control border border-input bg-canvas px-1 dark:bg-raised py-0.5 text-meta font-medium text-muted hover:bg-sunken"
          onClick={() => setExpanded(open ? null : key)}
          aria-expanded={open}
        >
          +{o.ids.length}
        </button>
      </Tooltip>
      {open && (
        <ul className="surface-overlay mt-1 w-48 space-y-0.5 p-1">
          {o.ids.map((id) => {
            const ev = day.events.get(id)
            if (ev) {
              return (
                <li key={id} data-overflow-event={ev.event.id} className="flex gap-1 truncate px-1 py-0.5 text-meta text-muted">
                  <span className="text-hint tabular-nums">{formatTime(ev.start)}</span>
                  <span className="truncate">{ev.event.summary || t('Busy')}</span>
                </li>
              )
            }
            const pj = day.projected.get(id)
            if (pj) return <li key={id}><ProjectedItem p={pj.projection} variant="row" /></li>
            const sv = day.slots.get(id)
            if (sv) {
              return (
                <li key={id} data-overflow-slot={sv.slot.id} className="flex gap-1 truncate px-1 py-0.5 text-meta">
                  <span className="text-hint tabular-nums text-muted">{formatTime(sv.start)}</span>
                  <span className="truncate">{slotName(sv.slot)} · {slotCount(sv)}</span>
                </li>
              )
            }
            // One of a task's other time blocks (task-time-blocks D4) is dragged by its own id, selected and opened as the task.
            const tb = day.timeBlocks.get(id)
            const tk = tb?.task ?? taskMap.get(id)
            const blk = tb?.block ?? day.blocks.get(id)
            const taskId = tb?.task.id ?? id
            return (
              <li key={id}>
                <button data-drag-id="calendar-overflow-task"
                  type="button"
                  data-cal-id={taskId}
                  onPointerDown={tk?.completed_at ? undefined : (e) => onDragStart(e, { taskId: id, kind: 'move' })}
                  onClick={(e) => tapTask(e, taskId, onSelect, onOpen)}
                  onDoubleClick={() => onOpen(taskId)}
                  className={`flex w-full gap-1 truncate rounded-control px-1 py-0.5 text-start text-meta ${selectedId === taskId ? 'bg-selected-row' : 'hover:bg-hover'}`}
                >
                  <span className="text-hint tabular-nums text-muted">{blk ? formatTime(blk.start) : ''}</span>
                  <span dir="auto" className={`truncate ${tk?.completed_at && !tk?.skipped ? 'line-through' : ''}`}>{tk?.title || t('Untitled')}</span>
                  {tk?.completed_at ? <span className="sr-only">{tk?.skipped ? t('Skipped') : t('(completed)')}</span> : null}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/**
 * The all-day strip: deadline markers first (calendar-clarity D1), then all-day events;
 * at most three items together, then "+N" to show the rest on this device (surfaces-v2 D4).
 */
function AllDayStrip({ day, deadlines, today, subMap, zone, onOpen, spanRows = 0, spanHidden = 0, more = true }: { day: DayData; deadlines: readonly Task[]; today: string; subMap: Map<string, CalendarSubscription>; zone?: string; onOpen: (id: string) => void; spanRows?: number; spanHidden?: number; more?: boolean }) {
  const expanded = useAllDayExpanded().has(day.date)
  const items: ({ kind: 'deadline'; task: Task } | { kind: 'event'; ev: CalendarEvent })[] = [
    ...deadlines.map((task) => ({ kind: 'deadline' as const, task })), ...day.allDay.map((ev) => ({ kind: 'event' as const, ev })),
  ]
  // Span bars above take rows of the cap; the spans the band leaves out count in "+N" (multi-day-tasks D3).
  const room = Math.max(0, ALL_DAY_CAP - spanRows)
  const capped = items.length > room || spanHidden > 0
  const shown = capped && !expanded ? items.slice(0, room) : items
  return (
    <div className="mt-1" data-all-day={day.date}>
      <ul className="space-y-0.5" aria-label={t('All-day events on {date}', { date: day.date })}>
        {shown.map((it) => it.kind === 'deadline'
          ? <li key={`deadline:${it.task.id}`}><DeadlineMarker task={it.task} date={day.date} today={today} variant="chip" onOpen={onOpen} /></li>
          : <li key={it.ev.id}><EventChip ev={it.ev} sub={subMap.get(it.ev.subscriptionId)} zone={zone} /></li>)}
      </ul>
      {/* With a mouse the day's one "+N more" comes after its tasks (DayHeader). */}
      {more && capped && (
        <Button variant="ghost" size="sm" className="mt-0.5 w-full justify-start" aria-expanded={expanded} data-all-day-more={day.date}
          onClick={() => toggleAllDay(day.date)}>
          {expanded ? t('Show less') : t('+{hidden} more', { hidden: items.length - shown.length + spanHidden })}
        </Button>
      )}
    </div>
  )
}

const NO_TASKS: readonly Task[] = []
const NEVER = () => false
