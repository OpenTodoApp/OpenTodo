// @vitest-environment happy-dom
// The capture screen records where a task came from (OpenSpec change task-origin,
// share-capture "Capture screen"): the origin is saved in the same op batch as
// the task, and the URL still ends the notes.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { resetDeviceId } from '../lib/ops'
import { parseShare } from '../lib/share'
import { render, waitFor } from '../ui/test-utils'
import { setPendingShare, ShareCapture } from './ShareCapture'

let n = 0
beforeEach(() => {
  useDatabase(`share-origin-${Date.now()}-${n++}`)
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  vi.stubGlobal('close', () => {})
})
afterEach(() => {
  setPendingShare(null)
  vi.unstubAllGlobals()
})

async function saveShare(search: string) {
  setPendingShare(parseShare(search))
  const r = await render(<ShareCapture />)
  await waitFor(() => !!document.getElementById('share-capture'), 'the capture form')
  await act(async () => { (document.getElementById('share-capture') as HTMLFormElement).requestSubmit() })
  await waitFor(async () => (await db.tasks.count()) > 0, 'the shared task saved')
  await r.unmount()
  const [task] = await db.tasks.toArray()
  return task
}

describe('capture origin', () => {
  it('an issue page shared from the extension is saved with its issue origin, offline, in the task batch', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const task = await saveShare('?title=Login%20times%20out&url=https://github.com/o/r/issues/7')
    expect(task.origin).toEqual({ kind: 'issue', provider: 'github', id: 'o/r#7', url: 'https://github.com/o/r/issues/7', title: 'Login times out' })
    expect(task.description.endsWith('https://github.com/o/r/issues/7')).toBe(true)
    const ops = await db.outbox.toArray()
    const batches = new Set(ops.filter((o) => o.entityId === task.id && (o.field === 'title' || o.field === 'origin')).map((o) => o.ts))
    expect(ops.some((o) => o.entityId === task.id && o.field === 'origin')).toBe(true)
    // Title and origin carry the same timestamp: one mutate, one batch.
    expect(batches.size).toBe(1)
  })

  it('a text-only share has no origin', async () => {
    const task = await saveShare('?text=just%20a%20thought')
    expect(task.origin ?? null).toBeNull()
    expect((await db.outbox.toArray()).some((o) => o.field === 'origin')).toBe(false)
  })
})

describe('capture from the Outlook add-in (outlook-add-in)', () => {
  it('an Outlook message link is saved as the Outlook email origin', async () => {
    const url = 'https://outlook.office.com/mail/deeplink/read/AAMk%2B123%3D'
    const task = await saveShare(`?title=Invoice%2042&text=From%3A%20Anna%20Rossi%20%3Canna%40example.com%3E&url=${encodeURIComponent(url)}&via=outlook`)
    expect(task.title).toBe('Invoice 42')
    expect(task.description.startsWith('From: Anna Rossi <anna@example.com>')).toBe(true)
    expect(task.origin).toEqual({ kind: 'email', provider: 'outlook', id: 'AAMk+123=', url, title: 'Invoice 42' })
  })

  it('another Outlook page stays a plain link', async () => {
    const task = await saveShare('?title=Calendar&url=https://outlook.office.com/calendar/view/week')
    expect(task.origin).toEqual({ kind: 'url', url: 'https://outlook.office.com/calendar/view/week', title: 'Calendar' })
  })
})

describe('leaving a capture opened by the Outlook add-in', () => {
  it('ends on the add-in page that closes the Outlook window', async () => {
    const replace = vi.fn()
    vi.stubGlobal('location', { ...location, replace })
    setPendingShare(parseShare('?title=Invoice%2042'), { via: 'outlook' })
    const r = await render(<ShareCapture />)
    await waitFor(() => !!document.getElementById('share-capture'), 'the capture form')
    await act(async () => { (document.getElementById('share-capture') as HTMLFormElement).requestSubmit() })
    await waitFor(() => replace.mock.calls.length > 0, 'the done page')
    expect(replace).toHaveBeenCalledWith('/outlook/done.html')
    await r.unmount()
  })
})

describe('the email text from the Outlook add-in (outlook-add-in D6)', () => {
  const body = 'Hi,\nthe invoice is attached.'
  async function capture() {
    setPendingShare(parseShare('?title=Invoice%2042&text=From%3A%20Anna'), { via: 'outlook', mailBody: body })
    vi.stubGlobal('location', { ...location, replace: vi.fn() })
    const r = await render(<ShareCapture />)
    await waitFor(() => !!document.getElementById('share-capture'), 'the capture form')
    return r
  }
  async function save(r: Awaited<ReturnType<typeof render>>) {
    await act(async () => { (document.getElementById('share-capture') as HTMLFormElement).requestSubmit() })
    await waitFor(async () => (await db.tasks.count()) > 0, 'the shared task saved')
    await r.unmount()
    return (await db.tasks.toArray())[0]
  }
  afterEach(() => localStorage.clear())

  it('is left out until the switch is turned on, then the device remembers it', async () => {
    let r = await capture()
    const box = () => document.querySelector<HTMLInputElement>('[data-share-mail-body] input, input[data-share-mail-body]')!
    expect(box().checked).toBe(false)
    expect((await save(r)).description).toBe('From: Anna')
    await db.tasks.clear()
    r = await capture()
    await act(async () => { box().click() })
    expect((await save(r)).description).toBe(`From: Anna\n\n${body}`)
    await db.tasks.clear()
    r = await capture()
    expect(box().checked).toBe(true)
    await act(async () => { box().click() })
    expect((await save(r)).description).toBe('From: Anna')
  })

  it('has no switch without a text', async () => {
    setPendingShare(parseShare('?title=Invoice'), { via: 'outlook' })
    const r = await render(<ShareCapture />)
    await waitFor(() => !!document.getElementById('share-capture'), 'the capture form')
    expect(document.querySelector('[data-share-mail-body]')).toBeNull()
    await r.unmount()
  })
})

