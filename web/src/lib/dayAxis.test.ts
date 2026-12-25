import { describe, expect, it } from 'vitest'
import { axisHourInfo, itemDateForVisual, rotateCalendarDays, visualToWall, wallToVisual } from './dayAxis'
import { calendarDays } from './calendarDays'
import type { CalendarEvent, Task } from './types'

const task = (id: string, date: string, time: string, estimate_minutes = 60): Task => ({
  id, title: id, description: '', project_id: null, parent_id: null, section_id: null,
  due: { date, time }, priority: 4, labels: [], position: 0, estimate_minutes,
  completed_at: null, created_at: 0, deleted_at: null,
}) as unknown as Task

describe('dayAxis coordinate transforms', () => {
  it('is identity when axisStart is 0', () => {
    expect(wallToVisual(90, 0)).toBe(90)
    expect(visualToWall('2026-12-20', 90, 0)).toEqual({ date: '2026-12-20', minutes: 90 })
    expect(itemDateForVisual('2026-12-20', 90, 0)).toBe('2026-12-20')
  })

  it('rotates 06:00 → 02:00 (+1) cleanly when axisStart is 360 (06:00)', () => {
    expect(wallToVisual(360, 360)).toBe(0)      // 06:00 → top
    expect(wallToVisual(1380, 360)).toBe(1020)  // 23:00 → row 17h
    expect(wallToVisual(60, 360)).toBe(1140)    // 01:00 (+1) → row 19h

    expect(visualToWall('2026-12-20', 0, 360)).toEqual({ date: '2026-12-20', minutes: 360 })
    expect(visualToWall('2026-12-20', 1080, 360)).toEqual({ date: '2026-12-21', minutes: 0 })
    expect(visualToWall('2026-12-20', 1140, 360)).toEqual({ date: '2026-12-21', minutes: 60 })

    expect(axisHourInfo(0, 360)).toEqual({ hour: 6, minutes: 0, nextDay: false })
    expect(axisHourInfo(18, 360)).toEqual({ hour: 0, minutes: 0, nextDay: true })
    expect(axisHourInfo(20, 360)).toEqual({ hour: 2, minutes: 0, nextDay: true })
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
      ['morning', 30, 90],     // 06:30–07:30 on Dec 20
      ['late', 1140, 1200],    // 01:00–02:00 (+1) on Dec 21 shown at bottom of Dec 20
    ])
    expect(rotated[0].blocks.has('early-prev')).toBe(false)
    expect(rotated[1].layout.blocks).toEqual([])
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

    const blocks = rotated[0].layout.blocks
    expect(blocks).toHaveLength(1)
    expect(blocks[0].id).toBe('event:night-ev')
    expect([blocks[0].start, blocks[0].end]).toEqual([1020, 1200]) // 23:00..02:00 (+1) on rotated 06:00 axis
    expect(rotated[1].layout.blocks).toEqual([])
  })

  it('extends a late-night task block past 24:00 up to axisStart (+1)', () => {
    const tasks = [task('late-span', '2026-12-20', '22:15', 180)] // 22:15 → 01:15 (+1)
    const raw = calendarDays(['2026-12-20', '2026-12-21'], tasks, [])
    const map = new Map(tasks.map((tk) => [tk.id, tk]))
    const rotated = rotateCalendarDays(raw, ['2026-12-20'], 300, map) // 05:00 day_start

    expect(rotated[0].blocks.get('late-span')?.end).toBe(1515) // 25:15 = 01:15 (+1)
    expect(rotated[0].layout.blocks).toMatchObject([{ id: 'late-span', start: 1035, end: 1215 }]) // 180 min tall
  })
})
