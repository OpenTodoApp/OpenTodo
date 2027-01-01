// @vitest-environment happy-dom
// "Count from the day it's completed" under an interval rule (#4148).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { click, render, waitFor } from '../ui/test-utils'
import { RepeatFromCompletion } from './RecurrenceField'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})

const box = (c: HTMLElement) => c.querySelector<HTMLInputElement>('[data-repeat-after-completion] input, input[data-repeat-after-completion]')

describe('RepeatFromCompletion', () => {
  it('turns an interval rule into one counted from the completion, and back', async () => {
    const id = await createTask({ title: 'Water plants', due: { date: '2026-10-27' }, recurrence: 'every 2 weeks' })
    const r = await render(<RepeatFromCompletion task={(await db.tasks.get(id))!} />)
    expect(box(r.container)!.checked).toBe(false)
    await click(box(r.container)!)
    await waitFor(async () => (await db.tasks.get(id))!.recurrence === 'every 2 weeks after completion', 'the rule after completion')
    await r.unmount()
    const r2 = await render(<RepeatFromCompletion task={(await db.tasks.get(id))!} />)
    expect(box(r2.container)!.checked).toBe(true)
    await click(box(r2.container)!)
    await waitFor(async () => (await db.tasks.get(id))!.recurrence === 'every 2 weeks', 'the calendar rule again')
    await r2.unmount()
  })

  it('is not offered for a weekday pattern', async () => {
    const id = await createTask({ title: 'Gym', due: { date: '2026-10-27' }, recurrence: 'every tuesday' })
    const r = await render(<RepeatFromCompletion task={(await db.tasks.get(id))!} />)
    expect(box(r.container)).toBeNull()
    await r.unmount()
  })
})
