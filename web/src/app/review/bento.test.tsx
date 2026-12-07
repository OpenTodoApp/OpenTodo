// @vitest-environment happy-dom
// Bento and today's focus on Today (OpenSpec changes bento-daily-check and fewer-destinations D5):
// `f` places by estimate, the order of the focus group, and the Daily focus rows of How you work.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setBentoOrder, setFocusStyle } from '../../lib/bento'
import { db } from '../../lib/db'
import { applyOps, createTask, mutate, resetDeviceId } from '../../lib/ops'
import type { User } from '../../lib/types'
import { key, render, waitFor } from '../../ui/test-utils'
import { bulkToast } from '../bulk/toastStore'
import { undoToast } from '../bulk/UndoToast'
import { DailyFocusRows } from '../method/HowYouWorkSection'
import { resetPanel } from '../panel'
import { navigate } from '../router'
import { Shell } from '../Shell'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', createdAt: 0 } as User
const NOW = new Date(2026, 9, 14, 9, 0)
const TODAY = '2026-10-14'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

const review = () => db.review.get('me')
const focusTitles = () => [...document.querySelectorAll('[data-group="focus"] [data-task-id]')].map((x) => (x.textContent ?? '').split(' ')[0])

/** Moves the cursor to the row of `title`. */
async function select(title: string) {
  for (let i = 0; i < 30; i++) {
    const current = document.querySelector('[data-task-id][aria-current="true"]')
    if (current?.textContent?.includes(title)) return
    await key(document.body, 'j')
  }
  throw new Error(`no row ${title}`)
}

async function openToday() {
  navigate({ view: 'today' })
  const r = await render(<Shell user={user} onLogout={() => {}} />)
  await waitFor(() => !!document.querySelector('[data-task-id]'))
  return r
}

const task = (title: string, estimate: number | null) => createTask({ title, due: { date: TODAY }, estimate_minutes: estimate })

// Today's focus on Today (OpenSpec change fewer-destinations D5): the Daily check's pin, with its rules.
describe('Bento on Today', () => {
  it('f places by estimate: Large, Medium and Small lead Today in Frog order; Undo takes one back', async () => {
    await setFocusStyle('bento')
    const big = await task('Large one', 120)
    const mid = await task('Medium one', 45)
    const small = await task('Small one', 20)
    const r = await openToday()
    for (const title of ['Large one', 'Medium one', 'Small one']) {
      await select(title)
      await key(document.body, 'f')
      const n = ['Large one', 'Medium one', 'Small one'].indexOf(title) + 1
      await waitFor(async () => ((await review())?.focus ?? '').split(',').filter(Boolean).length === n, `${title} in focus`)
    }
    await waitFor(() => focusTitles().length === 3, 'the focus group')
    expect(focusTitles()).toEqual(['Large', 'Medium', 'Small'])
    const row = await review()
    expect([row?.focus, row?.focus_slots, row?.focus_date]).toEqual([`${big},${mid},${small}`, `L:${big},M:${mid},S:${small}`, TODAY])
    // A task in the focus is not listed again below it.
    expect(document.querySelectorAll(`[data-group="today"] [data-task-id="${big}"]`)).toHaveLength(0)
    await waitFor(() => (bulkToast()?.label ?? '').includes('Small one') && !!bulkToast()?.undoId, 'the toast of the last press')
    await act(async () => { await undoToast(bulkToast()!.undoId!) })
    await waitFor(async () => (await review())?.focus === `${big},${mid}`, 'Undo takes Small out')
    await waitFor(() => focusTitles().length === 2, `Small back in Today: ${focusTitles()}`)
    await r.unmount()
  })

  it('Summit lists Medium, Large, Small; the Focus screen opens on the Medium task', async () => {
    await setFocusStyle('bento')
    const ids = [await task('Small one', 15), await task('Large one', 100), await task('Medium one', 50)]
    await applyOps([
      { id: 'a', entity: 'review', entityId: 'me', field: 'focus_date', value: TODAY, ts: 10, device: 'phone' },
      { id: 'b', entity: 'review', entityId: 'me', field: 'focus', value: ids.join(','), ts: 10, device: 'phone' },
    ])
    const r = await openToday()
    await waitFor(() => focusTitles().length === 3, 'the focus on Today')
    expect(focusTitles()).toEqual(['Large', 'Medium', 'Small'])
    await act(async () => { await setBentoOrder('summit') })
    await waitFor(() => focusTitles()[0] === 'Medium', 'Summit order')
    expect(focusTitles()).toEqual(['Medium', 'Large', 'Small'])
    await act(async () => navigate({ view: 'focus' }))
    await waitFor(() => (document.querySelector('[data-focus]')?.textContent ?? '').includes('Medium one'), 'the Focus screen on the Medium task')
    await r.unmount()
  })

  it('Three tasks: f adds the selected task and f again takes it out', async () => {
    const id = await task('Water the plants', null)
    await mutate('user_prefs', 'me', { focus_style: 'three' })
    const r = await openToday()
    await select('Water the plants')
    await key(document.body, 'f')
    await waitFor(async () => (await review())?.focus === id, 'in focus')
    await waitFor(() => focusTitles().length === 1, 'listed first')
    await select('Water the plants')
    await key(document.body, 'f')
    await waitFor(async () => (await review())?.focus === '', 'out of focus')
    await r.unmount()
  })
})

describe('How you work: Daily focus', () => {
  it('shows the Order row only with Bento and reports each choice', async () => {
    const onStyle = vi.fn()
    const onOrder = vi.fn()
    const r = await render(<DailyFocusRows style="three" order="frog" onStyle={onStyle} onOrder={onOrder} />)
    expect(r.container.querySelector('[data-bento-order-select]')).toBeNull()
    const style = r.container.querySelector<HTMLSelectElement>('[data-focus-style-select]')!
    await act(async () => { style.value = 'bento'; style.dispatchEvent(new Event('change', { bubbles: true })) })
    expect(onStyle).toHaveBeenCalledWith('bento')
    await r.unmount()
    const r2 = await render(<DailyFocusRows style="bento" order="frog" onStyle={onStyle} onOrder={onOrder} />)
    const order = r2.container.querySelector<HTMLSelectElement>('[data-bento-order-select]')!
    await act(async () => { order.value = 'summit'; order.dispatchEvent(new Event('change', { bubbles: true })) })
    expect(onOrder).toHaveBeenCalledWith('summit')
    await r2.unmount()
  })
})
