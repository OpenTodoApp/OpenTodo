// A repeating task's completions (OpenSpec change completion-history).
import { beforeEach, describe, expect, it } from 'vitest'
import { completionTimes, hasCompletionHistory } from './completionHistory'
import { db, useDatabase } from './db'
import { lineageRows } from './lineageRows'
import { completeTask, createTask, getDeviceId, resetDeviceId } from './ops'
import { skipOccurrence } from './undoActions'
import type { Task } from './types'

let n = 0
beforeEach(async () => {
  useDatabase(`completion-history-${Date.now()}-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await db.meta.put({ key: 'userId', value: 'u-ana' })
})

const at = (iso: string) => Date.parse(`${iso}T10:00:00Z`)

describe('completion history', () => {
  it('lists when each occurrence was completed, newest first, without skipped ones', async () => {
    const id = await createTask({ title: 'Back up the laptop', due: { date: '2026-11-01' }, recurrence: 'every week' })
    await completeTask(id, { now: at('2026-11-02'), today: '2026-11-02' })
    await skipOccurrence(id, { now: at('2026-11-08'), today: '2026-11-08' })
    await completeTask(id, { now: at('2026-11-16'), today: '2026-11-16' })
    expect(completionTimes(await lineageRows(id))).toEqual([at('2026-11-16'), at('2026-11-02')])
  })

  it('counts completions of a rule that repeats after completion', async () => {
    const id = await createTask({ title: 'Replace the toothbrush', due: { date: '2026-09-01' }, recurrence: 'every 3 months after completion' })
    await completeTask(id, { now: at('2026-09-04'), today: '2026-09-04' })
    await completeTask(id, { now: at('2026-12-10'), today: '2026-12-10' })
    expect(completionTimes(await lineageRows(id))).toEqual([at('2026-12-10'), at('2026-09-04')])
  })

  it('is shown on a series only, never on a habit or a record', () => {
    const base = { recurrence: 'every day', series_id: null, habit: false, deleted_at: null } as Pick<Task, 'recurrence' | 'series_id' | 'habit' | 'deleted_at'>
    expect(hasCompletionHistory(base)).toBe(true)
    expect(hasCompletionHistory({ ...base, habit: true })).toBe(false)
    expect(hasCompletionHistory({ ...base, series_id: 's1' })).toBe(false)
    expect(hasCompletionHistory({ ...base, recurrence: null })).toBe(false)
  })
})
