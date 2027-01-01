// The Habits widget's data (OpenSpec change iphone-habits-widget D1, D2).
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { logicalToday } from './dates'
import { applyWidgetComplete } from './shellActions'
import { shellHabits, widgetHabitDay } from './shellHabits'
import { createTask, getDeviceId, resetDeviceId, updateTask } from './ops'

let n = 0

async function habit(title: string, today: string, over: Record<string, unknown> = {}): Promise<string> {
  const id = await createTask({ title, due: { date: today }, recurrence: 'every day' })
  await updateTask(id, { habit: true, ...over })
  return id
}

beforeEach(async () => {
  useDatabase(`shell-habits-${Date.now()}-${n++}`)
  resetDeviceId()
  await getDeviceId()
})

describe('shellHabits', () => {
  it('lists today’s habits with today’s state, the week and a colour, and counts the kept ones', async () => {
    const today = logicalToday()
    const read = await habit('Read', today)
    const walk = await habit('Walk', today, { habit_color: '#22c55e' })
    await applyWidgetComplete(read)
    const out = shellHabits(await db.tasks.toArray(), [], today, false, undefined, { weekStart: 1 })
    expect(out).toMatchObject({ kept: 1, due: 2 })
    const byId = new Map(out.rows?.map((r) => [r.id, r]))
    expect(byId.get(read)).toMatchObject({ title: 'Read', today: 'done' })
    expect(byId.get(walk)).toMatchObject({ title: 'Walk', today: 'open', color: '#22C55E' })
    expect(byId.get(read)?.color).toMatch(/^#[0-9A-F]{6}$/)
    expect(byId.get(read)?.week).toHaveLength(7)
    expect(out.weekStart! <= today).toBe(true)
  })

  it('publishes the counts only while locked, and leaves avoidance habits out', async () => {
    const today = logicalToday()
    await habit('Read', today)
    await habit('No phone in bed', today, { habit_mode: 'avoid' })
    const tasks = await db.tasks.toArray()
    expect(shellHabits(tasks, [], today, true, undefined, {})).toEqual({ kept: 0, due: 1 })
    expect(shellHabits(tasks, [], today, false, undefined, {}).rows?.map((r) => r.title)).toEqual(['Read'])
  })

  it('never blames: a missed or slipped day reads as nothing done', () => {
    expect(widgetHabitDay('missed')).toBe('none')
    expect(widgetHabitDay('slipped')).toBe('none')
    expect(widgetHabitDay('tiny')).toBe('done')
    expect(widgetHabitDay('skipped')).toBe('rest')
  })
})
