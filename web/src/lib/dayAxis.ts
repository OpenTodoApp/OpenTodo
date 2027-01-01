import { DAY_MINUTES, DEFAULT_BLOCK_MINUTES, MIN_BLOCK_MINUTES } from './calendar'
import type { DayData } from './calendarDays'
import { addDaysISO } from './dates'
import type { PlacedFrame } from './frames'
import { layoutDay, MAX_LANES, type BlockInput } from './layout'
import { timeBlocks as readTimeBlocks } from './timeBlocks'
import type { Task } from './types'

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

/** Real calendar date owning a block drawn at `visualStart` inside `colDate`'s column. */
export function itemDateForVisual(colDate: string, visualStart: number, axisStart: number): string {
  return axisStart > 0 && visualStart >= DAY_MINUTES - axisStart ? addDaysISO(colDate, 1) : colDate
}

/** Clock label and `+1` marker for row `0..23` of the vertical hour gutter. */
export function axisHourInfo(visualHour: number, axisStart: number): { hour: number; minutes: number; nextDay: boolean } {
  const total = visualHour * 60 + axisStart
  const mod = ((total % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES
  return { hour: Math.floor(mod / 60), minutes: mod % 60, nextDay: total >= DAY_MINUTES }
}

/** Format an end minute past midnight with its day offset (`(+1)`, `(+2)`, …). */
export function formatExtendedEnd(endMinutes: number, axisStart: number, fmt: (m: number) => string): string {
  if (endMinutes > DAY_MINUTES) {
    const days = Math.floor(endMinutes / DAY_MINUTES)
    const mod = endMinutes % DAY_MINUTES
    return `${fmt(mod)} (+${days})`
  }
  if (endMinutes === DAY_MINUTES) return fmt(axisStart > 0 ? 0 : DAY_MINUTES - 1)
  return fmt(endMinutes)
}

/** Clip and shift a frame occurrence's wall interval into visual row coordinates `[0, 1440]`. */
export function frameVisualSpan(occ: Pick<PlacedFrame, 'start' | 'end'>, axisStart: number, nextDay = false): { start: number; end: number } | null {
  if (axisStart <= 0) return occ.end > occ.start ? { start: occ.start, end: occ.end } : null
  if (nextDay) {
    if (occ.start >= axisStart) return null
    const split = DAY_MINUTES - axisStart
    const start = split + Math.max(0, occ.start)
    const end = split + Math.min(axisStart, occ.end)
    return end > start ? { start, end } : null
  }
  if (occ.end <= axisStart) return null
  const start = Math.max(0, occ.start - axisStart)
  const end = Math.min(DAY_MINUTES, occ.end) - axisStart
  return end > start ? { start, end } : null
}

/**
 * Rotate frame occurrences (covering `[...dates, nextDay]`) into logical day columns,
 * keeping each occurrence's real wall `start`, `end`, and `date` intact.
 */
export function rotateFramesByDate(
  rawFrames: ReadonlyMap<string, PlacedFrame[]>,
  dates: readonly string[],
  axisStart: number,
): Map<string, PlacedFrame[]> {
  if (axisStart <= 0) return new Map(rawFrames)
  const out = new Map<string, PlacedFrame[]>()
  for (const d of dates) {
    const list: PlacedFrame[] = []
    for (const occ of rawFrames.get(d) ?? []) {
      if (frameVisualSpan(occ, axisStart, false)) list.push(occ)
    }
    for (const occ of rawFrames.get(addDaysISO(d, 1)) ?? []) {
      if (frameVisualSpan(occ, axisStart, true)) list.push(occ)
    }
    if (list.length > 0) out.set(d, list)
  }
  return out
}

/**
 * Transform raw calendar-day slices (covering `[...dates, nextDay]`) into rotated logical
 * day columns starting at `axisStart` minutes after midnight. Metadata maps keep real wall
 * times while `layout.blocks` stores visual row coordinates `[0, 1440]`.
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
        date: d, lane: [], blocks: new Map(), timeBlocks: new Map(), blockPlace: new Map(),
        events: new Map(), slots: new Map(), allDay: [], projected: new Map(), laneProjected: [],
        spans: [], layout: layoutDay([], MAX_LANES, MIN_BLOCK_MINUTES),
      }
    }

    const blocks = new Map(cur.blocks)
    const timeBlocks = new Map(cur.timeBlocks)
    const blockPlace = new Map(cur.blockPlace)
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
      const prev = vStart === split ? items.find((x) => x.id === id && x.end === split) : undefined
      if (prev) prev.end = vEnd
      else items.push({ id, start: vStart, end: vEnd })
    }

    const extendTaskEnd = (start: number, end: number, estimate: number | null | undefined) => {
      const length = estimate !== null && estimate !== undefined && estimate > 0 ? estimate : DEFAULT_BLOCK_MINUTES
      return Math.min(maxVisualEnd, Math.max(end, start + length))
    }

    for (const [id, b] of cur.blocks) {
      const realEnd = extendTaskEnd(b.start, b.end, taskMap?.get(id)?.estimate_minutes)
      if (realEnd !== b.end) blocks.set(id, { ...b, end: realEnd })
      pushCurrent(id, b.start, realEnd)
    }
    for (const [id, tb] of cur.timeBlocks) {
      const realMinutes = readTimeBlocks(tb.task)[tb.index]?.minutes
      const realEnd = extendTaskEnd(tb.block.start, tb.block.end, realMinutes)
      if (realEnd !== tb.block.end) timeBlocks.set(id, { ...tb, block: { ...tb.block, end: realEnd } })
      pushCurrent(id, tb.block.start, realEnd)
    }
    for (const [id, e] of cur.events) pushCurrent(id, e.start, e.end)
    for (const [id, s] of cur.slots) pushCurrent(id, s.start, s.end)
    for (const [id, p] of cur.projected) pushCurrent(id, p.block.start, p.block.end)

    if (next) {
      for (const [id, b] of next.blocks) {
        if (b.start >= axisStart) continue
        if (!blocks.has(id)) blocks.set(id, b)
        const place = next.blockPlace.get(id)
        if (place && !blockPlace.has(id)) blockPlace.set(id, place)
        pushNext(id, b.start, b.end)
      }
      for (const [id, tb] of next.timeBlocks) {
        if (tb.block.start >= axisStart) continue
        if (!timeBlocks.has(id)) timeBlocks.set(id, tb)
        pushNext(id, tb.block.start, tb.block.end)
      }
      for (const [id, e] of next.events) {
        if (e.start >= axisStart) continue
        if (!events.has(id)) events.set(id, e)
        pushNext(id, e.start, e.end)
      }
      for (const [id, s] of next.slots) {
        if (s.start >= axisStart) continue
        if (!slots.has(id)) slots.set(id, s)
        pushNext(id, s.start, s.end)
      }
      for (const [id, p] of next.projected) {
        if (p.block.start >= axisStart) continue
        if (!projected.has(id)) projected.set(id, p)
        pushNext(id, p.block.start, p.block.end)
      }
    }

    const kept = new Set(items.map((x) => x.id))
    for (const [id, b] of cur.blocks) if (b.end <= axisStart && !kept.has(id)) { blocks.delete(id); blockPlace.delete(id) }
    for (const [id, tb] of cur.timeBlocks) if (tb.block.end <= axisStart && !kept.has(id)) timeBlocks.delete(id)
    for (const [id, e] of cur.events) if (e.end <= axisStart && !kept.has(id)) events.delete(id)
    for (const [id, s] of cur.slots) if (s.end <= axisStart && !kept.has(id)) slots.delete(id)
    for (const [id, p] of cur.projected) if (p.block.end <= axisStart && !kept.has(id)) projected.delete(id)

    return { ...cur, blocks, timeBlocks, blockPlace, events, slots, projected, layout: layoutDay(items, MAX_LANES, MIN_BLOCK_MINUTES) }
  })
}
