// The Day and Week grids as data (OpenSpec `time-blocking`, split out of CalendarView
// by web-component-structure): each day's unscheduled lane, its task blocks and the
// subscribed calendars' events, laid out in lanes; and the keyboard order over them.
// Calendar slots (calendar-slots D4) are one more kind of block in the same layout;
// the tasks they show are not drawn again. Projected occurrences of repeating tasks
// (series-occurrences D3) are read-only blocks in the same layout, never in the order.
import { allDayEvents, blockFor, eventBlocks, MIN_BLOCK_MINUTES, type Block, type EventBlock } from './calendar'
import { layoutDay, MAX_LANES, type DayLayout } from './layout'
import { compareByPosition } from './ordering'
import { isProjectionId, type Projection } from './occurrences'
import { heldTaskIds, type SlotView } from './slots'
import type { CalendarEvent, Task } from './types'
import { daysBetweenISO } from './dates'
import { allBlocks, hasTimeBlocks, timeBlockId } from './timeBlocks'
import { blockSpan } from './timeBlockEdits'
import { spanCovers, spanOf, type Span } from './span'

export interface DayData {
  date: string
  lane: Task[]
  blocks: Map<string, Block>
  /** Timed events of subscribed calendars, keyed `event:<id>` like their layout entries. */
  events: Map<string, EventBlock>
  /** The day's slots, keyed `slot:<id>` like their layout entries (calendar-slots). */
  slots: Map<string, SlotView>
  allDay: CalendarEvent[]
  /** Timed projections, keyed by projection id like their layout entries (series-occurrences D3). */
  projected: Map<string, { block: Block; projection: Projection }>
  /** A task's other time blocks on this day, keyed `tb:<task id>:<index>` (task-time-blocks D4); `nth` of `of` in time order. */
  timeBlocks: Map<string, { task: Task; block: Block; index: number; nth: number; of: number }>
  /** The place of the due block of a task with several blocks, by task id. */
  blockPlace: Map<string, { nth: number; of: number }>
  /** Date-only projections, drawn in the lane after its tasks. */
  laneProjected: Projection[]
  /**
   * Spans covering the day (multi-day-tasks D3): drawn as bars in the all-day strip,
   * never in the lane or on the grid; their capacity stays on the due day.
   */
  spans: DaySpan[]
  layout: DayLayout
}

/** A span task, or a projected occurrence of a span series, on one of its days. */
export type DaySpan = { kind: 'task'; id: string; task: Task; span: Span } | { kind: 'projected'; id: string; projection: Projection; span: Span }

export const isEventId = (id: string): boolean => id.startsWith('event:')

/** The spans of `shown` and of the span projections (multi-day-tasks D3, D6), in no order. */
export function spanEntries(shown: readonly Task[], projections: readonly Projection[]): DaySpan[] {
  const out: DaySpan[] = []
  for (const task of shown) {
    const span = spanOf(task)
    if (span) out.push({ kind: 'task', id: task.id, task, span })
  }
  for (const p of projections) {
    if (p.spanFirst) out.push({ kind: 'projected', id: p.id, projection: p, span: { first: p.spanFirst, last: p.date, length: daysBetweenISO(p.spanFirst, p.date) + 1 } })
  }
  return out
}

const NO_SLOT_VIEWS = new Map<string, SlotView[]>()
const NO_PROJECTIONS: readonly Projection[] = []

/**
 * The days on screen: a task with a due time is a block as long as its estimate,
 * date-only tasks sit in the lane (by priority, then position). Events and slots share the
 * lanes and the overlap marker with task blocks; capacity counts events only when the device counts meetings (meeting-aware-capacity).
 */
export function calendarDays(dates: readonly string[], shown: readonly Task[], events: readonly CalendarEvent[], zone?: string, slots: ReadonlyMap<string, SlotView[]> = NO_SLOT_VIEWS, projections: readonly Projection[] = NO_PROJECTIONS): DayData[] {
  const spans = spanEntries(shown, projections)
  const spanIds = new Set(spans.map((x) => x.id))
  return dates.map((d) => {
    const lane: Task[] = []
    const blocks = new Map<string, Block>()
    const views = slots.get(d) ?? []
    const held = heldTaskIds(views)
    for (const task of shown) {
      if (task.due?.date !== d || held.has(task.id) || spanIds.has(task.id)) continue
      const b = blockFor(task)
      if (b) blocks.set(task.id, b)
      else lane.push(task)
    }
    lane.sort((a, b) => a.priority - b.priority || compareByPosition(a, b))
    // A task's other blocks on this day (task-time-blocks D4): drawn like its block, counted on their day.
    const timeBlocks = new Map<string, { task: Task; block: Block; index: number; nth: number; of: number }>()
    const blockPlace = new Map<string, { nth: number; of: number }>()
    for (const task of shown) {
      if (!hasTimeBlocks(task) || held.has(task.id) || spanIds.has(task.id)) continue
      const all = allBlocks(task)
      all.forEach((b, i) => {
        if (b.date !== d) return
        if (b.index < 0) { blockPlace.set(task.id, { nth: i + 1, of: all.length }); return }
        const id = timeBlockId(task.id, b.index)
        timeBlocks.set(id, { task, block: { id, ...blockSpan(b), estimated: true }, index: b.index, nth: i + 1, of: all.length })
      })
    }
    const evs = new Map(eventBlocks(events, d, zone).map((e) => [e.id, e]))
    const slotMap = new Map(views.map((v) => [v.key, v]))
    const projected = new Map<string, { block: Block; projection: Projection }>()
    const laneProjected: Projection[] = []
    for (const p of projections) {
      if (p.date !== d || spanIds.has(p.id)) continue
      const block = blockFor({ id: p.id, due: { date: p.date, ...(p.time ? { time: p.time } : {}) }, estimate_minutes: p.estimate_minutes })
      if (block) projected.set(p.id, { block, projection: p })
      else laneProjected.push(p)
    }
    laneProjected.sort((a, b) => a.priority - b.priority || a.position - b.position)
    const items = [...blocks.values(), ...[...timeBlocks.values()].map((x) => x.block), ...evs.values(), ...views.map((v) => ({ id: v.key, start: v.start, end: v.end })), ...[...projected.values()].map((x) => x.block)]
    const daySpans = spans.filter((x) => spanCovers(x.span, d))
    return { date: d, lane, blocks, timeBlocks, blockPlace, events: evs, slots: slotMap, allDay: allDayEvents(events, d), projected, laneProjected, spans: daySpans, layout: layoutDay(items, MAX_LANES, MIN_BLOCK_MINUTES) }
  })
}

/** Keyboard order: each day's spans, lane, then its blocks in time order (tasks only: events and projections are read-only, slots have their own rows). */
export function calendarOrder(days: readonly DayData[]): string[] {
  // A span task takes its place once, on its first shown day, before the day's lane (multi-day-tasks D4).
  const seen = new Set<string>()
  const spansOf = (d: DayData) => d.spans.flatMap((x) => (x.kind === 'task' && !seen.has(x.id) ? (seen.add(x.id), [x.id]) : []))
  return days.flatMap((d) => [...spansOf(d), ...d.lane.map((task) => task.id), ...d.layout.blocks.filter((b) => !isEventId(b.id) && !isProjectionId(b.id) && !d.slots.has(b.id) && !d.timeBlocks.has(b.id)).map((b) => b.id)])
}
