// Rotated vertical time-grid axis tied to `user_prefs.day_start` ("My day starts at").
// Stored dates and times are NEVER modified: this is purely a coordinate transform
// between real wall clock time (00:00..23:59 on a calendar date) and the visual row
// (0..1440 minutes from the top of a logical day column).
//
// When `axisStart === 0` (midnight, the default), every helper is an identity pass-through.
// When `axisStart === 360` (06:00), a logical day column for 2026-12-20 displays:
//   - visual [0, 1080)     → 2026-12-20 06:00..23:59
//   - visual [1080, 1440)  → 2026-12-21 00:00..05:59 (+1)
import { DAY_MINUTES, DEFAULT_BLOCK_MINUTES, MIN_BLOCK_MINUTES } from './calendar'
import type { DayData } from './calendarDays'
import { addDaysISO } from './dates'
import { layoutDay, MAX_LANES, type BlockInput } from './layout'
import type { Task } from './types'

/** Minutes from the top of a logical day column for a real wall minute on `itemDate`. */
export function wallToVisual(wallMin: number, axisStart: number): number {
  if (axisStart <= 0) return wallMin
  return wallMin >= axisStart ? wallMin - axisStart : wallMin + (DAY_MINUTES - axisStart)
}

/** Real `{ date, minutes }` for a visual row offset inside `colDate`'s logical column. */
export function visualToWall(colDate: string, visualMin: number, axisStart: number): { date: string; minutes: number } {
  const clamped = Math.max(0, Math.min(DAY_MINUTES - 1, Math.round(visualMin)))
  if (axisStart <= 0) return { date: colDate, minutes: clamped }
  const total = clamped + axisStart
  if (total < DAY_MINUTES) return { date: colDate, minutes: total }
  return { date: addDaysISO(colDate, 1), minutes: total - DAY_MINUTES }
}

/** The real calendar date of an item rendered in `colDate` whose real wall start is `wallStart`. */
export function itemDateForVisual(colDate: string, wallStart: number, axisStart: number): string {
  return axisStart > 0 && wallStart < axisStart ? addDaysISO(colDate, 1) : colDate
}

/** Label and next-day marker for an hour row (`0..23`) of the vertical gutter. */
export function axisHourInfo(visualHour: number, axisStart: number): { hour: number; minutes: number; nextDay: boolean } {
  const total = visualHour * 60 + axisStart
  const nextDay = total >= DAY_MINUTES
  const mod = ((total % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES
  return { hour: Math.floor(mod / 60), minutes: mod % 60, nextDay }
}

/**
 * Transform raw calendar-day slices (covering `[...dates, nextDay]`) into rotated logical
 * day columns starting at `axisStart` minutes after midnight.
 *
 * All maps keep their real wall-time metadata (`Block.start`, `EventBlock.start`, etc.)
 * so time labels, drags, resizes, and summary cards remain exact; only `layout.blocks`
 * holds visual row coordinates `[0, 1440)`.
 */
export function rotateCalendarDays(
  rawDays: readonly DayData[],
  dates: readonly string[],
  axisStart: number,
  taskMap?: ReadonlyMap<string, Pick<Task, 'estimate_minutes'>>,
): DayData[] {
  if (axisStart <= 0) return rawDays.slice(0, dates.length)
  const byDate = new Map(rawDays.map((d) => [d.date, d]))
  const split = DAY_MINUTES - axisStart
  const maxVisualEnd = DAY_MINUTES + axisStart

  return dates.map((d) => {
    const cur = byDate.get(d)
    const next = byDate.get(addDaysISO(d, 1))
    if (!cur) {
      return {
        date: d, lane: [], blocks: new Map(), events: new Map(), slots: new Map(),
        allDay: [], projected: new Map(), laneProjected: [], spans: [],
        layout: layoutDay([], MAX_LANES, MIN_BLOCK_MINUTES),
      }
    }

    const blocks = new Map(cur.blocks)
    const events = new Map(cur.events)
    const slots = new Map(cur.slots)
    const projected = new Map(cur.projected)
    const items: BlockInput[] = []

    const pushCurrent = (id: string, start: number, end: number) => {
      if (end <= axisStart) return
      const vStart = Math.max(0, start - axisStart)
      const vEnd = Math.min(maxVisualEnd, end) - axisStart
      if (vEnd > vStart) items.push({ id, start: vStart, end: vEnd })
    }

    const pushNext = (id: string, start: number, end: number) => {
      if (start >= axisStart) return
      const vStart = split + Math.max(0, start)
      const vEnd = split + Math.min(axisStart, end)
      if (vEnd <= vStart) return
      // Merge a cross-midnight event/item that ended at midnight (visual `split`) with its continuation.
      const prev = vStart === split ? items.find((x) => x.id === id && x.end === split) : undefined
      if (prev) prev.end = vEnd
      else items.push({ id, start: vStart, end: vEnd })
    }

    for (const [id, b] of cur.blocks) {
      // `blockFor` clamps task end times to 24:00; on a rotated axis extend them up to `day_start (+1)`.
      const tk = taskMap?.get(id)
      const rawLength = tk && tk.estimate_minutes !== null && tk.estimate_minutes > 0 ? tk.estimate_minutes : DEFAULT_BLOCK_MINUTES
      const realEnd = Math.min(maxVisualEnd, Math.max(b.end, b.start + rawLength))
      if (realEnd !== b.end) blocks.set(id, { ...b, end: realEnd })
      pushCurrent(id, b.start, realEnd)
    }
    for (const [id, e] of cur.events) pushCurrent(id, e.start, e.end)
    for (const [id, s] of cur.slots) pushCurrent(id, s.start, s.end)
    for (const [id, p] of cur.projected) pushCurrent(id, p.block.start, p.block.end)

    if (next) {
      for (const [id, b] of next.blocks) {
        if (b.start < axisStart) {
          if (!blocks.has(id)) blocks.set(id, b)
          pushNext(id, b.start, b.end)
        }
      }
      for (const [id, e] of next.events) {
        if (e.start < axisStart) {
          if (!events.has(id)) events.set(id, e)
          pushNext(id, e.start, e.end)
        }
      }
      for (const [id, s] of next.slots) {
        if (s.start < axisStart) {
          if (!slots.has(id)) slots.set(id, s)
          pushNext(id, s.start, s.end)
        }
      }
      for (const [id, p] of next.projected) {
        if (p.block.start < axisStart) {
          if (!projected.has(id)) projected.set(id, p)
          pushNext(id, p.block.start, p.block.end)
        }
      }
    }

    // Remove items from `cur` that ended strictly before `axisStart` (they sit on yesterday's column).
    for (const [id, b] of cur.blocks) if (b.end <= axisStart && !items.some((x) => x.id === id)) blocks.delete(id)
    for (const [id, e] of cur.events) if (e.end <= axisStart && !items.some((x) => x.id === id)) events.delete(id)
    for (const [id, s] of cur.slots) if (s.end <= axisStart && !items.some((x) => x.id === id)) slots.delete(id)
    for (const [id, p] of cur.projected) if (p.block.end <= axisStart && !items.some((x) => x.id === id)) projected.delete(id)

    return {
      ...cur,
      blocks,
      events,
      slots,
      projected,
      layout: layoutDay(items, MAX_LANES, MIN_BLOCK_MINUTES),
    }
  })
}
