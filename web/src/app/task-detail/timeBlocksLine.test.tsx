// @vitest-environment happy-dom
// The task panel's time blocks (OpenSpec change task-time-blocks, design D6): the list
// with its total, Add a block on the next day, a block's day, start and length changed
// from the keyboard, and remove.
import 'fake-indexeddb/auto'
import { useLiveQuery } from 'dexie-react-hooks'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { getTask } from '../../lib/localData'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { click, render, waitFor } from '../../ui/test-utils'
import { TimeBlocksLine } from './TimeBlocksLine'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 11, 8, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function Line({ id }: { id: string }) {
  const task = useLiveQuery(() => db.tasks.get(id), [id])
  return task ? <TimeBlocksLine task={task} /> : null
}

const type = async (el: HTMLInputElement, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('time blocks in the task panel', () => {
  it('shows nothing for a task with one block', async () => {
    const id = await createTask({ title: 'Write', due: { date: '2027-01-11', time: '09:00' }, estimate_minutes: 60 })
    const r = await render(<Line id={id} />)
    expect(r.container.querySelector('[data-time-blocks]')).toBeNull()
    await r.unmount()
  })

  it('lists the blocks with the total, adds, edits and removes', async () => {
    const id = await createTask({ title: 'Proofread', due: { date: '2027-01-13', time: '09:00' }, estimate_minutes: 180 })
    await updateTask(id, { time_blocks: [{ date: '2027-01-11', time: '09:00', minutes: 180 }] })
    const r = await render(<Line id={id} />)
    await waitFor(() => r.container.querySelectorAll('[data-time-block]').length === 2, 'two blocks')
    expect(r.container.querySelector('[data-time-blocks-total]')?.textContent).toBe('6h')

    await click(r.container.querySelector('[data-time-block-add]')!)
    await waitFor(async () => (await getTask(id))?.due?.date === '2027-01-14', 'a block on Thursday')
    expect((await getTask(id))?.time_blocks?.length).toBe(2)

    // Thursday's block (now the due, index -1) starts at 10:00 and lasts 1h.
    await waitFor(() => r.container.querySelectorAll('[data-time-block]').length === 3)
    await click(r.container.querySelector('[data-time-block="-1"] button')!)
    await type(r.container.querySelector<HTMLInputElement>('[data-time-block-start]')!, '10:00')
    await type(r.container.querySelector<HTMLInputElement>('[data-time-block-length]')!, '1h')
    await act(async () => { r.container.querySelector('[data-time-block-editor]')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(async () => (await getTask(id))?.due?.time === '10:00', 'the new start')
    expect((await getTask(id))?.estimate_minutes).toBe(60)

    await click(r.container.querySelector('[data-time-block="0"] [data-time-block-remove]')!)
    await waitFor(async () => (await getTask(id))?.time_blocks?.length === 1, 'Monday removed')
    expect((await getTask(id))?.time_blocks).toEqual([{ date: '2027-01-13', time: '09:00', minutes: 180 }])
    await r.unmount()
  })
})
