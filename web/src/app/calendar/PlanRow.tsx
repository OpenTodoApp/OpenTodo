// The rows and the capacity bar of the Plan (OpenSpec change planner-view, design
// D3 and D5), shared by the columns and the phone agenda. A task is the one row in its
// compact shape (rows-v2 D8: time, title, estimate and priority ring; the column says
// the day). Projected rows are dimmed, read-only and never selected; event rows are
// read-only buttons that open their details.
import { use } from 'react'
import type { EventBlock } from '../../lib/calendar'
import { formatDate, formatTime } from '../../lib/dates'
import { formatMinutes } from '../../lib/duration'
import { t } from '../../lib/i18n'
import { formatPlanLoad, planLoadLegend, planLoadParts, type PlanEntry, type PlanLoad, type Projection } from '../../lib/plan'
import type { CalendarEvent, CalendarSubscription, Project, Task } from '../../lib/types'
import { Icon, Tooltip, type HueName } from '../../ui'
import { hiddenByFilter } from './CapacityLine'
import { cappedNote, dayDrag, openProjection, useProjectionMenu } from './projections'
import { DeadlineMarker } from './DeadlineMarker'
import { EventChip, EventRow } from '../CalendarEvents'
import { TaskRow } from '../TaskRow'
import { CalendarRowDrawContext } from '../task-list/rowDraw'
import { clickOpens } from './doubleTap'

/** One day of the Plan: its rows, its events and its load. */
export interface PlanDayData {
  date: string
  entries: PlanEntry[]
  events: EventBlock[]
  allDay: CalendarEvent[]
  load: PlanLoad
  /** Deadlines of tasks planned on other days (calendar-clarity D1), after the day's rows. */
  deadlines?: Task[]
  /** Tasks of the day the calendar's filter hides; the load still counts them. */
  hidden?: number
}

/** A task in the Plan: the one row in its compact shape (rows-v2 D8), placed on the column's day. */
export function PlanTaskRow({ task, date, time, today, selected, canEdit, project, hue, large, position, onPointerDown, onSelect, onOpen }: {
  task: Task
  /** The column's place in a span the row belongs to (multi-day-tasks D3). */
  position?: { n: number; of: number }
  date: string
  time?: string
  today: string
  selected: boolean
  canEdit: boolean
  project?: Project
  /** The row's hue under Colour by (calendar-clarity D3). */
  hue?: HueName
  /** The phone agenda's 44 px rows. */
  large?: boolean
  onPointerDown?: (e: React.PointerEvent) => void
  onSelect: () => void
  onOpen: () => void
}) {
  return (
    <TaskRow shape="compact" task={task} date={date} time={time} today={today} selected={selected} readOnly={!canEdit} project={project} hue={hue} large={large} position={position}
      onPointerDown={task.completed_at ? undefined : onPointerDown} onOpen={onOpen} attrs={{ 'data-plan-task': task.id }}
      onSelect={(e) => { onSelect(); if (clickOpens(e)) onOpen() }} />
  )
}

/**
 * A projected occurrence: dimmed, never selected. Tab reaches it; click, tap or Enter
 * opens the occurrence panel (series-occurrences D6); its menu and a drag to another
 * day act on this occurrence alone (series-exceptions D4).
 */
export function ProjectedRow({ projection, large, position }: { projection: Projection; large?: boolean; position?: { n: number; of: number } }) {
  const note = cappedNote(projection)
  const { handlers, menu } = useProjectionMenu(projection, dayDrag(projection))
  const row = (
    <button type="button" data-plan-projected={projection.id} data-projection-movable={projection.actionable ? '' : undefined} onClick={() => openProjection(projection)} aria-haspopup="menu" aria-keyshortcuts="Shift+F10" {...handlers}
      className={`flex w-full min-w-0 items-center gap-x-1 rounded-chip border border-dashed border-default px-1 text-start text-faint pointer-fine:hover:bg-hover ${large ? 'title-phone-row min-h-11 py-1 text-body' : 'min-h-6 flex-wrap py-0.5 text-meta'}`}>
      <span className="sr-only">{[projection.title || t('Untitled'), t('projected'), formatDate(projection.date, 'full'), projection.time ? formatTime(projection.time) : '', projection.estimate_minutes ? formatMinutes(projection.estimate_minutes) : '', note].filter(Boolean).join(', ')}</span>
      <span aria-hidden className="inline-flex shrink-0"><Icon name="repeat" size="xs" /></span>
      {projection.time && !position && <span aria-hidden className="shrink-0 tabular-nums">{formatTime(projection.time)}</span>}
      {position && <span aria-hidden data-span-position className="shrink-0 text-hint tabular-nums">{t('Day {n} of {m}', { n: position.n, m: position.of })}</span>}
      <span aria-hidden className={`min-w-0 flex-1 ${large ? 'title-phone' : 'order-first basis-full truncate'}`}>{projection.title || t('Untitled')}</span>
      {projection.estimate_minutes ? <span aria-hidden className="shrink-0 text-hint tabular-nums">{formatMinutes(projection.estimate_minutes)}</span> : null}
    </button>
  )
  return <>{note ? <Tooltip label={note}>{row}</Tooltip> : row}{menu}</>
}

/**
 * The capacity bar's legend (calendar-quarter-and-plan-polish D5): one line per segment
 * with its swatch, then what the bar cannot show. The tooltip of the bar and the figure,
 * and the focused day's tip in the columns.
 */
export function CapacityLegend({ load, dayLength, hidden = 0, date }: { load: PlanLoad; dayLength: number; hidden?: number; date?: string }) {
  const parts = planLoadParts(load)
  const lines = planLoadLegend(load, dayLength)
  const notes = [...lines.slice((load.over ? 1 : 0) + Math.max(1, parts.length)), hiddenByFilter(hidden)].filter(Boolean)
  return (
    <span className="flex flex-col gap-0.5" data-capacity-legend data-plan-tip={date}>
      {load.over && <span className="font-semibold text-danger">{lines[0]}</span>}
      {parts.length ? parts.map((p) => (
        <span key={p.kind} className="flex items-center gap-1.5" data-legend={p.kind}>
          <span aria-hidden className={`ui-load-swatch ui-load--${p.kind}`} />
          {p.label}
        </span>
      )) : <span>{lines[load.over ? 1 : 0]}</span>}
      {notes.map((n) => <span key={n} className="text-muted">{n}</span>)}
    </span>
  )
}

/** The day's planned total against its length, `4h 15m / 8h` (the `/ 8h` wherever the line has room for it); danger when over. Nothing on a day with nothing estimated: the empty bar says it. */
export function CapacityFigure({ load, dayLength, hidden = 0 }: { load: PlanLoad; dayLength: number; hidden?: number }) {
  if (load.total === 0) return null
  const [planned, of] = formatPlanLoad(load, dayLength).split(' / ')
  return (
    <Tooltip label={<CapacityLegend load={load} dayLength={dayLength} hidden={hidden} />}>
      {/* The hours never shrink (min-w-min: the box is at least as wide as they are; basis-0: the row wraps the date and the total apart only when the hours alone do not fit); only the `/ 8h` wraps onto the clipped second line where it has no room. */}
      <span data-capacity data-over={load.over || undefined}
        className={`inline-flex h-4 min-w-min flex-1 basis-0 flex-wrap justify-end overflow-hidden whitespace-nowrap text-hint tabular-nums ${load.over ? 'font-semibold text-danger' : 'text-muted'}`}>
        <span data-capacity-planned className="shrink-0">{planned}</span><span data-capacity-of className={`whitespace-pre ${load.over ? '' : 'text-faint'}`}> / {of}</span>
        {load.over && <span className="sr-only">{' '}{t('over capacity')}</span>}
      </span>
    </Tooltip>
  )
}

/**
 * The day's capacity (calendar-quarter-and-plan-polish D4): the track is the day length,
 * ended by a faint tick; each segment is drawn like the rows it counts. Past the day
 * length the bar rescales to the total and the tick, now in the danger tone, stays where
 * the day ends. Hovering it opens the legend.
 */
export function CapacityBar({ load, dayLength, hidden = 0 }: { load: PlanLoad; dayLength: number; hidden?: number }) {
  const scale = Math.max(1, dayLength, load.total)
  const pct = (m: number) => `${(m / scale) * 100}%`
  return (
    <Tooltip label={<CapacityLegend load={load} dayLength={dayLength} hidden={hidden} />}>
      <div className="relative min-w-0 py-0.5" data-plan-capacity data-over={load.over || undefined}>
        <div aria-hidden className="ui-load-track flex h-2 w-full gap-px overflow-hidden rounded-full">
          {planLoadParts(load).map((p) => (
            <span key={p.kind} className={`h-full shrink-0 ui-load--${p.kind}`} data-segment={p.kind} style={{ width: pct(p.minutes) }} />
          ))}
        </div>
        {/* Where the day ends: the track's end, or inside the bar once the day is over. */}
        <span aria-hidden data-capacity-limit={load.over ? 'over' : 'end'}
          className={`absolute inset-y-0 w-0.5 rounded-full ${load.over ? 'bg-danger' : 'bg-faint'}`}
          style={load.over ? { insetInlineStart: pct(dayLength) } : { insetInlineEnd: 0 }} />
      </div>
    </Tooltip>
  )
}

/** The rows of one day: all-day chips, timed events, then tasks and projections in the column's order. */
export function PlanDayRows({ day, today, selectedId, large, canEdit, projectMap, hueOf, subMap, zone, onPointerDown, onSelect, onOpen }: {
  day: PlanDayData
  today: string
  selectedId: string | null
  large?: boolean
  canEdit: (task: Task) => boolean
  projectMap: Map<string, Project>
  /** The hue of a task under Colour by (calendar-clarity D3); the project's when absent. */
  hueOf?: (task: Task) => HueName
  subMap: Map<string, CalendarSubscription>
  zone?: string
  /** A press on a task row; `date` is the column's day (a span moves by the column distance, multi-day-tasks D3). */
  onPointerDown: (task: Task, e: React.PointerEvent, date: string) => void
  onSelect: (id: string, date: string) => void
  onOpen: (id: string) => void
}) {
  // The phone's agenda with the phone screens (phone-calendar): the day's tasks are phone rows in one card, the rest as it is.
  const draw = use(CalendarRowDrawContext)
  if (large && draw) return (
    <div className="space-y-0.5">
      {day.allDay.map((ev) => <EventChip key={ev.id} ev={ev} sub={subMap.get(ev.subscriptionId)} zone={zone} />)}
      {day.events.map((b) => <EventRow key={b.id} ev={b.event} start={b.start} end={b.end} sub={subMap.get(b.event.subscriptionId)} zone={zone} />)}
      <ul data-phone-rows>
        {day.entries.map((entry) => entry.kind === 'projected'
          ? <li key={entry.projection.id}><ProjectedRow projection={entry.projection} large position={entry.spanDay} /></li>
          : draw({ task: entry.task, date: day.date, today, time: entry.time ? formatTime(entry.time) : null, readOnly: !canEdit(entry.task),
            note: entry.spanDay ? t('Day {n} of {m}', { n: entry.spanDay.n, m: entry.spanDay.of }) : undefined }))}
      </ul>
      {day.deadlines?.map((task) => (
        <div key={`deadline:${task.id}`} className="flex min-h-11 items-center"><DeadlineMarker task={task} date={day.date} today={today} variant="row" onOpen={onOpen} /></div>
      ))}
    </div>
  )
  return (
    <div className={large ? 'space-y-0.5' : 'space-y-1'}>
      {day.allDay.map((ev) => <EventChip key={ev.id} ev={ev} sub={subMap.get(ev.subscriptionId)} zone={zone} />)}
      {day.events.map((b) => <EventRow key={b.id} ev={b.event} start={b.start} end={b.end} sub={subMap.get(b.event.subscriptionId)} zone={zone} />)}
      {day.entries.map((entry) => entry.kind === 'projected'
        ? <ProjectedRow key={entry.projection.id} projection={entry.projection} large={large} position={entry.spanDay} />
        : (
          <PlanTaskRow key={entry.task.id} task={entry.task} date={day.date} time={entry.time} today={today} large={large}
            selected={selectedId === entry.task.id} canEdit={canEdit(entry.task)} project={entry.task.project_id ? projectMap.get(entry.task.project_id) : undefined} hue={hueOf?.(entry.task)}
            position={entry.spanDay} onPointerDown={(e) => onPointerDown(entry.task, e, day.date)} onSelect={() => onSelect(entry.task.id, day.date)} onOpen={() => onOpen(entry.task.id)} />
        ))}
      {day.deadlines?.map((task) => (
        <div key={`deadline:${task.id}`} className={large ? 'flex min-h-11 items-center' : undefined}>
          <DeadlineMarker task={task} date={day.date} today={today} variant="row" onOpen={onOpen} />
        </div>
      ))}
    </div>
  )
}
