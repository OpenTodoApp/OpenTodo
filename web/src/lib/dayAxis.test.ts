import { describe, expect, it } from 'vitest'
import { axisHourInfo, formatExtendedEnd, frameVisualSpan, itemDateForVisual, rotateCalendarDays, rotateFramesByDate, visualToWall, wallToVisual } from './dayAxis'
import { calendarDays } from './calendarDays'
import { formatTime } from './calendar'
import type { PlacedFrame } from './frames'
import { resizeBlockPatch } from './timeBlockEdits'
import { eventGhost, gridEvents } from '../app/calendar/eventGrid'
import type { CalendarEvent, Task } from './types'

const task = (id: string, date: string, time: string, estimate_minutes = 60, extra: Partial<Task> = {}): Task => ({
  id, title: id, description: '', project_id: null, parent_id: null, section_id: null,
  due: { date, time }, priority: 4, labels: [], position: 0, estimate_minutes,
  completed_at: null, created_at: 0, deleted_at: null, ...extra,
}) as unknown as Task

describe('dayAxis coordinate transforms', () => {
  it('is identity when axisStart is 0', () => {
    expect(wallToVisual(90, 0)).toBe(90)
    expect(visualToWall('2026-12-20', 90, 0)).toEqual({ date: '2026-12-20', minutes: 90 })
    expect(itemDateForVisual('2026-12-20', 90, 0)).toBe('2026-12-20')
  })

  it('rotates 06:00 → 02:00 (+1) cleanly when axisStart is 360 (06:00)', () => {
    expect(wallToVisual(360, 360)).toBe(0)
    expect(wallToVisual(1380, 360)).toBe(1020)
    expect(wallToVisual(60, 360)).toBe(1140)

    expect(visualToWall('2026-12-20', 0, 360)).toEqual({ date: '2026-12-20', minutes: 360 })
    expect(visualToWall('2026-12-20', 1080, 360)).toEqual({ date: '2026-12-21', minutes: 0 })
    expect(visualToWall('2026-12-20', 1140, 360)).toEqual({ date: '2026-12-21', minutes: 60 })

    expect(axisHourInfo(0, 360)).toEqual({ hour: 6, minutes: 0, nextDay: false })
    expect(axisHourInfo(18, 360)).toEqual({ hour: 0, minutes: 0, nextDay: true })
    expect(axisHourInfo(20, 360)).toEqual({ hour: 2, minutes: 0, nextDay: true })
  })

  it('uses visual position for itemDateForVisual so blocks straddling day_start keep the right day', () => {
    expect(itemDateForVisual('2026-12-21', 0, 300)).toBe('2026-12-21')
    expect(itemDateForVisual('2026-12-20', 1380, 300)).toBe('2026-12-21')
  })

  it('formats extended end labels with the exact day offset', () => {
    expect(formatExtendedEnd(1440, 0, formatTime)).toBe('23:59')
    expect(formatExtendedEnd(1440, 300, formatTime)).toBe('00:00')
    expect(formatExtendedEnd(1500, 0, formatTime)).toBe('01:00 (+1)')
    expect(formatExtendedEnd(2880, 300, formatTime)).toBe('00:00 (+2)')
  })

  it('moves next-day early-morning blocks into the previous logical day column', () => {
    const tasks = [
      task('morning', '2026-12-20', '06:30', 60),
      task('late', '2026-12-21', '01:00', 60),
      task('early-prev', '2026-12-20', '02:00', 60),
    ]
    const raw = calendarDays(['2026-12-20', '2026-12-21', '2026-12-22'], tasks, [])
    const rotated = rotateCalendarDays(raw, ['2026-12-20', '2026-12-21'], 360)

    expect(rotated[0].layout.blocks.map((b) => [b.id, b.start, b.end])).toEqual([
      ['morning', 30, 90],
      ['late', 1140, 1200],
    ])
    expect(rotated[0].blocks.has('early-prev')).toBe(false)
    expect(rotated[1].layout.blocks).toEqual([])
  })

  it('rotates extra task time blocks and extends late-night ones past 24:00', () => {
    const multi = task('multi', '2026-12-20', '10:00', 60, {
      time_blocks: [
        { date: '2026-12-21', time: '01:30', minutes: 45 },
        { date: '2026-12-20', time: '22:00', minutes: 180 },
      ],
    })
    const raw = calendarDays(['2026-12-20', '2026-12-21', '2026-12-22'], [multi], [])
    const rotated = rotateCalendarDays(raw, ['2026-12-20', '2026-12-21'], 300)

    expect(rotated[0].timeBlocks.get('tb:multi:1')?.block.end).toBe(1500)
    expect(rotated[0].layout.blocks.map((b) => [b.id, b.start, b.end])).toEqual([
      ['multi', 300, 360],
      ['tb:multi:1', 1020, 1200],
      ['tb:multi:0', 1230, 1275],
    ])
    expect(rotated[1].layout.blocks).toEqual([])
    expect(rotated[1].timeBlocks.has('tb:multi:0')).toBe(false)
  })

  it('preserves a cross-midnight date when resizing a time block upper edge', () => {
    const multi = task('multi', '2026-12-21', '10:00', 60, {
      time_blocks: [{ date: '2026-12-21', time: '00:30', minutes: 30 }],
    })
    const patch = resizeBlockPatch(multi, 0, 23 * 60 + 30, 90, '2026-12-20')
    expect(patch?.time_blocks?.[0]).toEqual({ date: '2026-12-20', time: '23:30', minutes: 90 })
  })

  it('keeps real owning date for rotated editable events and draws ghosts on the visual column', () => {
    const ev: CalendarEvent = {
      id: 'night-edit',
      subscriptionId: 'sub-1',
      uid: 'night-edit',
      summary: 'Late sync',
      location: '',
      allDay: false,
      free: false,
      access: { update: true, delete: true },
      start: { date: '2026-12-21', time: '01:30' },
      end: { date: '2026-12-21', time: '02:30' },
    }
    const raw = calendarDays(['2026-12-20', '2026-12-21', '2026-12-22'], [], [ev])
    const rotated = rotateCalendarDays(raw, ['2026-12-20', '2026-12-21'], 300)
    const map = gridEvents(rotated, 300)

    expect(map.get('event:night-edit')?.place.date).toBe('2026-12-21')
    const drag = { taskId: 'event:night-edit', kind: 'resize-start' as const, x: 0, y: 0, target: { type: 'resize-start' as const, date: '2026-12-21', start: 60, estimate: 90 } }
    expect(eventGhost(drag, map, '2026-12-20', 300)).toMatchObject({ start: 60, length: 90 })
    expect(eventGhost(drag, map, '2026-12-21', 300)).toBeNull()
  })

  it('rotates frames starting before day_start into the previous logical day column', () => {
    const monEarly = {
      frame: { id: 'f1', title: 'Night', color: 'blue', weekdays: [1], start: '01:00', end: '03:00', source: '', position: 0, created_at: 0, updated_at: 0, deleted_at: null },
      date: '2026-12-21',
      start: 60,
      end: 180,
      lane: 0,
      lanes: 1,
    } as unknown as PlacedFrame
    const out = rotateFramesByDate(new Map([['2026-12-21', [monEarly]]]), ['2026-12-20', '2026-12-21'], 300)
    expect(out.get('2026-12-20')).toEqual([monEarly])
    expect(out.get('2026-12-21')).toBeUndefined()
    expect(frameVisualSpan(monEarly, 300, true)).toEqual({ start: 1200, end: 1320 })
  })

  it('splits a block crossing day_start cleanly between the two logical days', () => {
    const ev: CalendarEvent = {
      id: 'split-ev',
      subscriptionId: 'sub-1',
      uid: 'split-ev',
      summary: 'Early shift',
      location: '',
      allDay: false,
      free: false,
      start: { date: '2026-12-21', time: '04:00' },
      end: { date: '2026-12-21', time: '07:00' },
    }
    const raw = calendarDays(['2026-12-20', '2026-12-21', '2026-12-22'], [], [ev])
    const rotated = rotateCalendarDays(raw, ['2026-12-20', '2026-12-21'], 300)

    expect(rotated[0].layout.blocks.map((b) => [b.id, b.start, b.end])).toEqual([['event:split-ev', 1380, 1440]])
    expect(rotated[1].layout.blocks.map((b) => [b.id, b.start, b.end])).toEqual([['event:split-ev', 0, 120]])
  })

  it('merges a cross-midnight event into one contiguous visual block with a unique id', () => {
    const ev: CalendarEvent = {
      id: 'night-ev',
      subscriptionId: 'sub-1',
      uid: 'night-ev',
      summary: 'Late shift',
      location: '',
      allDay: false,
      free: false,
      start: { date: '2026-12-20', time: '23:00' },
      end: { date: '2026-12-21', time: '02:00' },
    }
    const raw = calendarDays(['2026-12-20', '2026-12-21', '2026-12-22'], [], [ev])
    const rotated = rotateCalendarDays(raw, ['2026-12-20', '2026-12-21'], 360)

    expect(rotated[0].layout.blocks).toHaveLength(1)
    expect(rotated[0].layout.blocks[0]).toMatchObject({ id: 'event:night-ev', start: 1020, end: 1200 })
    expect(rotated[1].layout.blocks).toEqual([])
  })

  it('extends a late-night task block past 24:00 up to axisStart (+1)', () => {
    const tasks = [task('late-span', '2026-12-20', '22:15', 180)]
    const raw = calendarDays(['2026-12-20', '2026-12-21'], tasks, [])
    const map = new Map(tasks.map((tk) => [tk.id, tk]))
    const rotated = rotateCalendarDays(raw, ['2026-12-20'], 300, map)

    expect(rotated[0].blocks.get('late-span')?.end).toBe(1515)
    expect(rotated[0].layout.blocks).toMatchObject([{ id: 'late-span', start: 1035, end: 1215 }])
  })
})
