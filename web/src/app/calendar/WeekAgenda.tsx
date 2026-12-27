import { tapTask } from './doubleTap'
import { use, useState } from 'react'
import type { DayData } from '../../lib/calendarDays'
import { formatDateParts } from '../../lib/dates'
import { formatMinutes } from '../../lib/duration'
import { t } from '../../lib/i18n'
import type { PlacedFrame } from '../../lib/frames'
import { slotCount, slotName, type SlotView } from '../../lib/slots'
import type { CalendarSubscription, Task } from '../../lib/types'
import { Button, hueFor, Icon, type HueName } from '../../ui'
import { act } from '../actionError'
import { completeWithUndo } from '../undoable'
import { DeadlineDiamond, deadlineMark, DeadlineMarker } from './DeadlineMarker'
import { FrameHeading } from './FrameBand'
import type { DayLoad } from '../../lib/calendar'
import { CapacityLine } from './CapacityLine'
import { formatTime } from './grid'
import { dayProjections, type ProjectionHue } from './DayColumn'
import { spanDay } from '../../lib/span'
import { ProjectedItem } from './projections'
import { EventRow } from '../CalendarEvents'
import { CalendarRowDrawContext } from '../task-list/rowDraw'
import { useCalendarLoading } from './calendarLoading'

/**
 * The Week below 640 px: the days listed vertically, each with its unscheduled tasks and its timed blocks in time order; no seven-column grid. The
 * same selection, keyboard order and panel as the grid. The subscribed calendars'
 * events (calendar-events-all-views) are read-only rows: all-day ones after the
 * spans, timed ones among the timed tasks at their start; never in the keyboard order.
 */
export function WeekAgenda({ days, today, frames, taskMap, hueOf, projectionHue, deadlines, selectedId, subMap, zone, onSelect, onOpen, onAdd, loadOf, dayLength }: {
  /** The day's load as the grid's heads count it (week-day-totals). */
  loadOf: (day: DayData) => DayLoad
  dayLength: number
  days: DayData[]
  /** The subscriptions by id, for an event's colour and calendar name. */
  subMap?: ReadonlyMap<string, CalendarSubscription>
  zone?: string
  /** Frame occurrences per date (calendar-frames D6): headings among the day's timed tasks. */
  frames?: Map<string, PlacedFrame[]>
  today: string
  taskMap: Map<string, Task>
  /** The hue of a task under Colour by (calendar-clarity D3). */
  hueOf: (task: Task) => HueName
  /** The hue of a projection's series (series-occurrences D3). */
  projectionHue?: ProjectionHue
  /** Deadline markers per date (calendar-clarity D1), after the day's tasks. */
  deadlines?: Map<string, Task[]>
  selectedId: string | null
  onSelect: (id: string) => void
  onOpen: (id: string) => void
  /** An empty day's "Add a task": quick add with that day as the date. */
  onAdd: (date: string) => void
}) {
  // On a phone with the phone screens the task is the phone row (phone-calendar): the list keeps its own otherwise.
  const draw = use(CalendarRowDrawContext)
  const loading = useCalendarLoading()
  const row = (task: Task, time: string | null, past: boolean, date: string, position?: string) => draw ? draw({ task, date, today, time, note: position }) : (
    <li key={task.id}>
      <button type="button" data-cal-id={task.id} data-agenda-task={task.id} onClick={(e) => tapTask(e, task.id, onSelect, onOpen)} onDoubleClick={() => onOpen(task.id)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onOpen(task.id) } }}
        className={`ui-block title-phone-row flex min-h-11 w-full items-center gap-2 px-2 py-1 text-start text-body ${past || task.completed_at ? 'ui-block--past' : ''} ${selectedId === task.id ? 'ring-1 ring-accent' : ''}`}
        data-hue={hueOf(task)}>
        <span className="w-14 shrink-0 text-meta tabular-nums">{time ?? t('all day')}</span>
        <span className={`title-phone min-w-0 flex-1 ${task.completed_at && !task.skipped ? 'line-through' : ''}`}>{task.title || t('Untitled')}</span>
        {position && <span data-span-position className="shrink-0 text-meta tabular-nums text-muted">{position}</span>}
        {task.completed_at ? <span className="sr-only">{task.skipped ? t('Skipped') : t('(completed)')}</span> : null}
        {task.deadline === date && !task.completed_at && <><DeadlineDiamond past={past} /><span className="sr-only">, {deadlineMark(task, date)}</span></>}
        {task.estimate_minutes ? <span className="shrink-0 text-hint tabular-nums">{formatMinutes(task.estimate_minutes)}</span> : null}
      </button>
    </li>
  )
  // Days with nothing to show fold into one quiet line per run (calm-calendar, Empty days on the phone's Week).
  const isEmpty = (d: DayData) => d.lane.length === 0 && d.layout.blocks.length === 0 && d.slots.size === 0 && !(deadlines?.get(d.date)?.length)
    && !dayProjections(d).length && !d.spans.length && d.events.size === 0 && d.allDay.length === 0 && !(frames?.get(d.date)?.length)
  const runs: DayData[][] = []
  for (const d of days) {
    const last = runs.at(-1)
    if (isEmpty(d) && last && isEmpty(last[0])) last.push(d)
    else runs.push([d])
  }
  const day = (d: DayData) => {
    const dd = Number(d.date.slice(8))
    const name = formatDateParts(d.date, { weekday: 'long' })
    // Projected occurrences are listed after the day's tasks, timed ones first (series-occurrences D3).
    // Spans are listed on each day they cover, with their place (multi-day-tasks D8).
    const spanRows = d.spans.map((x) => {
      const position = t('Day {n} of {m}', { n: spanDay(x.span, d.date), m: x.span.length })
      return x.kind === 'task'
        ? row(taskMap.get(x.id) ?? x.task, null, d.date < today, d.date, position)
        : <li key={x.id}><ProjectedItem p={x.projection} hue={projectionHue?.(x.projection)} variant="large" /></li>
    })
    const projected = dayProjections(d).sort((a, b) => (a.time ?? '99') < (b.time ?? '99') ? -1 : (a.time ?? '99') > (b.time ?? '99') ? 1 : 0)
    const blocks = d.layout.blocks.map((b) => ({ b, t: taskMap.get(b.id) })).filter((x): x is { b: typeof x.b; t: Task } => !!x.t)
    const dayFrames = [...(frames?.get(d.date) ?? [])].sort((a, b) => a.start - b.start)
    const dayDeadlines = deadlines?.get(d.date) ?? []
    // Each frame heading goes before the first timed task that starts at or after its start.
    const timed = [...dayFrames.map((f) => ({ at: f.start, order: 0, node: <FrameHeading key={`frame:${f.frame.id}`} occ={f} /> })),
      ...blocks.map(({ b, t: item }) => ({ at: b.start, order: 1, node: row(item, formatTime(b.start), d.date < today, d.date) })),
      ...[...d.slots.values()].map((v) => ({ at: v.start, order: 1, node: <AgendaSlot key={v.key} view={v} past={d.date < today} onOpen={onOpen} /> })),
      ...[...d.events.values()].map((b) => ({ at: b.start, order: 2, node: <li key={b.id}><EventRow ev={b.event} start={b.start} end={b.end} sub={subMap?.get(b.event.subscriptionId)} zone={zone} variant="agenda" /></li> }))]
      .sort((a, b) => a.at - b.at || a.order - b.order)
    return (
      <section key={d.date} data-agenda-day={d.date} aria-labelledby={`agenda-${d.date}`}>
        <div className="flex items-baseline justify-between gap-2 border-b border-default px-2 pb-1">
          <h2 id={`agenda-${d.date}`} className={`text-body font-semibold ${d.date === today ? 'text-accent' : 'text-strong'}`}>{name} {dd}</h2>
          {d.date === today && <span className="text-meta text-accent">{t('Today')}</span>}
        </div>
        {d.lane.length === 0 && blocks.length === 0 && d.slots.size === 0 && !dayDeadlines.length && !projected.length && !spanRows.length && d.events.size === 0 && d.allDay.length === 0
          // A day with only frames keeps its heading, its frames and the way to add (precision-polish D5).
          ? (
            <>
              {dayFrames.length > 0 && <ul className="mt-1 space-y-0.5">{dayFrames.map((f) => <FrameHeading key={f.frame.id} occ={f} />)}</ul>}
              <div className="mt-1 flex items-center justify-between gap-2 px-1" data-agenda-empty={d.date}>
                <span className={`text-meta text-faint${loading ? ' invisible' : ''}`}>{t('Nothing planned.')}</span>
                <Button variant="ghost" size="sm" icon="plus" onClick={() => onAdd(d.date)}>{t('Add a task')}</Button>
              </div>
            </>
          )
          : (
            <ul className={draw ? 'mt-1' : 'mt-1 space-y-0.5'} data-phone-rows={draw ? '' : undefined}>
              {spanRows}
              {d.allDay.map((ev) => <li key={`event:${ev.id}`}><EventRow ev={ev} sub={subMap?.get(ev.subscriptionId)} zone={zone} variant="agenda" /></li>)}
              {d.lane.map((tk) => row(tk, null, d.date < today, d.date))}
              {timed.map((x) => x.node)}
              {dayDeadlines.map((tk) => <li key={`deadline:${tk.id}`} className="min-h-11 flex items-center"><DeadlineMarker task={tk} date={d.date} today={today} variant="row" onOpen={onOpen} /></li>)}
              {projected.map((p) => <li key={p.id}><ProjectedItem p={p} hue={projectionHue?.(p)} variant="large" /></li>)}
            </ul>
          )}
      </section>
    )
  }
  return (
    <div className="space-y-3 px-1 py-2" data-week-agenda>
      {days.map((d) => {
        const dd = Number(d.date.slice(8))
        const name = formatDateParts(d.date, { weekday: 'long' })
        // Projected occurrences are listed after the day's tasks, timed ones first (series-occurrences D3).
        // Spans are listed on each day they cover, with their place (multi-day-tasks D8).
        const spanRows = d.spans.map((x) => {
          const position = t('Day {n} of {m}', { n: spanDay(x.span, d.date), m: x.span.length })
          return x.kind === 'task'
            ? row(taskMap.get(x.id) ?? x.task, null, d.date < today, d.date, position)
            : <li key={x.id}><ProjectedItem p={x.projection} hue={projectionHue?.(x.projection)} variant="large" /></li>
        })
        const projected = dayProjections(d).sort((a, b) => (a.time ?? '99') < (b.time ?? '99') ? -1 : (a.time ?? '99') > (b.time ?? '99') ? 1 : 0)
        const blocks = d.layout.blocks.map((b) => ({ b, t: taskMap.get(b.id) })).filter((x): x is { b: typeof x.b; t: Task } => !!x.t)
        const dayFrames = [...(frames?.get(d.date) ?? [])].sort((a, b) => a.start - b.start)
        const dayDeadlines = deadlines?.get(d.date) ?? []
        // Each frame heading goes before the first timed task that starts at or after its start.
        const timed = [...dayFrames.map((f) => ({ at: f.start, order: 0, node: <FrameHeading key={`frame:${f.frame.id}`} occ={f} /> })),
          ...blocks.map(({ b, t: item }) => ({ at: b.start, order: 1, node: row(item, formatTime(b.start), d.date < today, d.date) })),
          ...[...d.slots.values()].map((v) => ({ at: v.start, order: 1, node: <AgendaSlot key={v.key} view={v} past={d.date < today} onOpen={onOpen} /> })),
          ...[...d.events.values()].map((b) => ({ at: b.start, order: 2, node: <li key={b.id}><EventRow ev={b.event} start={b.start} end={b.end} sub={subMap?.get(b.event.subscriptionId)} zone={zone} variant="agenda" /></li> }))]
          .sort((a, b) => a.at - b.at || a.order - b.order)
        const load = loadOf(d)
        return (
          <section key={d.date} data-agenda-day={d.date} aria-labelledby={`agenda-${d.date}`}>
            <div className="flex items-baseline justify-between gap-2 border-b border-default px-2 pb-1">
              <h2 id={`agenda-${d.date}`} className={`text-body font-semibold ${d.date === today ? 'text-accent' : 'text-strong'}`}>{name} {dd}</h2>
              {!loading && load.planned > 0 && <CapacityLine load={load} dayLength={dayLength} />}
            </div>
            {d.lane.length === 0 && blocks.length === 0 && d.slots.size === 0 && !dayDeadlines.length && !projected.length && !spanRows.length && d.events.size === 0 && d.allDay.length === 0
              // One quiet line per empty day, as on Plan (precision-polish D5): seven filled buttons outweighed the days that have tasks.
              ? (
                <>
                  {dayFrames.length > 0 && <ul className="mt-1 space-y-0.5">{dayFrames.map((f) => <FrameHeading key={f.frame.id} occ={f} />)}</ul>}
                  <div className="mt-1 flex items-center justify-between gap-2 px-1" data-agenda-empty>
                    <span className={`text-meta text-faint${loading ? ' invisible' : ''}`}>{t('Nothing planned.')}</span>
                    <Button variant="ghost" size="sm" icon="plus" onClick={() => onAdd(d.date)}>{t('Add a task')}</Button>
                  </div>
                </>
              )
              : (
                <ul className={draw ? 'mt-1' : 'mt-1 space-y-0.5'} data-phone-rows={draw ? '' : undefined}>
                  {spanRows}
                  {d.allDay.map((ev) => <li key={`event:${ev.id}`}><EventRow ev={ev} sub={subMap?.get(ev.subscriptionId)} zone={zone} variant="agenda" /></li>)}
                  {d.lane.map((tk) => row(tk, null, d.date < today, d.date))}
                  {timed.map((x) => x.node)}
                  {dayDeadlines.map((tk) => <li key={`deadline:${tk.id}`} className="min-h-11 flex items-center"><DeadlineMarker task={tk} date={d.date} today={today} variant="row" onOpen={onOpen} /></li>)}
                  {projected.map((p) => <li key={p.id}><ProjectedItem p={p} hue={projectionHue?.(p)} variant="large" /></li>)}
                </ul>
              )}
          </section>
        )
      })}
      {runs.map((run) => run.length > 1 || isEmpty(run[0])
        ? <EmptyRun key={run[0].date} dates={run.map((d) => d.date)} today={today} loading={loading} onAdd={onAdd} />
        : day(run[0]))}
    </div>
  )
}

/**
 * Empty days in a row as one quiet line: "Mon 21 – Tue 22 · Nothing planned." (one day alone: its full name).
 * Activating it opens quick add on its first day; it is announced with every date it covers.
 */
function EmptyRun({ dates, today, loading, onAdd }: { dates: string[]; today: string; loading: boolean; onAdd: (date: string) => void }) {
  const short = (d: string) => `${formatDateParts(d, { weekday: 'short' })} ${Number(d.slice(8))}`
  const long = (d: string) => `${formatDateParts(d, { weekday: 'long' })} ${Number(d.slice(8))}`
  const label = dates.length === 1 ? long(dates[0]) : `${short(dates[0])} – ${short(dates[dates.length - 1])}`
  const nothing = t('Nothing planned.')
  return (
    <section data-agenda-empty={dates.join(' ')} {...(dates.length === 1 ? { 'data-agenda-day': dates[0] } : {})}>
      {/* Named by its visible text first (WCAG 2.5.3 Label in Name), then every date it covers and what it does. */}
      <button type="button" onClick={() => onAdd(dates[0])}
        className="flex min-h-11 w-full items-center gap-2 rounded-control px-2 text-start text-meta hover:bg-sunken">
        <span className={dates.includes(today) ? 'text-accent' : 'text-muted'}>{label}</span>
        <span className={`text-faint${loading ? ' invisible' : ''}`}>· {nothing}</span>
        <span className="sr-only">{dates.length > 1 ? `${dates.map(long).join(', ')}. ` : ''}{t('Add a task')}</span>
        <Icon name="plus" size="xs" className="ms-auto text-faint" />
      </button>
    </section>
  )
}

/**
 * A slot on the phone's week agenda (calendar-slots D10): one row "Admin · 16:00–16:45 ·
 * 2 of 5" that expands in place to its checklist.
 */
function AgendaSlot({ view, past, onOpen }: { view: SlotView; past: boolean; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const rows = [...view.open, ...view.done]
  const name = slotName(view.slot)
  return (
    <li data-agenda-slot={view.slot.id}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className={`ui-block flex min-h-11 w-full items-center gap-2 px-2 py-1 text-start text-body ${past ? 'ui-block--past' : ''}`} data-hue={hueFor(view.slot.color)}>
        <span className="w-14 shrink-0 text-meta tabular-nums">{formatTime(view.start)}</span>
        <Icon name="layers" size="xs" className="shrink-0" />
        <span className="min-w-0 flex-1 truncate">{name} · <span className="tabular-nums">{formatTime(view.start)}–{formatTime(view.end)}</span> · <span className={view.overfull ? 'text-warning' : ''}>{view.overfull ? slotCount(view) : t('{done} of {total}', { done: view.done.length, total: rows.length })}</span></span>
        <Icon name="chevron-down" size="xs" className={`shrink-0 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul className="ms-16 mt-0.5 space-y-0.5" aria-label={t('Tasks in {title}', { title: name })}>
          {rows.length === 0 && <li className="px-1 text-meta text-faint">{t('No tasks yet.')}</li>}
          {rows.map((task) => (
            <li key={task.id} data-agenda-slot-task={task.id} className="flex min-h-11 items-center gap-2 text-body max-md:items-start">
              <button type="button" role="checkbox" aria-checked={!!task.completed_at} aria-label={task.title || t('Untitled')}
                className="touch-target inline-flex shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus"
                onClick={() => act(completeWithUndo(task.id, !task.completed_at))}>
                <Icon name={task.completed_at ? 'check' : 'circle'} size="sm" />
              </button>
              <button type="button" className={`min-h-11 min-w-0 flex-1 text-start ${task.completed_at ? (task.skipped ? 'text-faint' : 'text-faint line-through') : ''}`} onClick={() => onOpen(task.id)}><span className="title-phone">{task.title || t('Untitled')}</span></button>
              {task.estimate_minutes ? <span className="shrink-0 text-hint tabular-nums text-muted max-md:mt-3.5">{formatMinutes(task.estimate_minutes)}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}
