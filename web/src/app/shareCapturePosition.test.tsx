// @vitest-environment happy-dom
// GitHub issue #2083: a task shared in (the Android share menu, the extension) follows
// "Add new tasks: At the top of the list", as every other add does.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { parseShare } from '../lib/share'
import { setAddPosition } from '../lib/userPrefs'
import { render, waitFor } from '../ui/test-utils'
import { setPendingShare, ShareCapture } from './ShareCapture'

let n = 0
beforeEach(() => {
  useDatabase(`share-position-${Date.now()}-${n++}`)
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  vi.stubGlobal('close', () => {})
})
afterEach(() => {
  setPendingShare(null)
  vi.unstubAllGlobals()
})

it('a shared task goes to the top of the Inbox with "At the top"', async () => {
  await createTask({ title: 'Already here' })
  await createTask({ title: 'Also here' })
  await setAddPosition('top')
  setPendingShare(parseShare('?title=Read%20later&url=https%3A%2F%2Fexample.com%2Fpost'))
  const r = await render(<ShareCapture />)
  await waitFor(() => !!document.getElementById('share-capture'), 'the capture form')
  await act(async () => { (document.getElementById('share-capture') as HTMLFormElement).requestSubmit() })
  await waitFor(async () => (await db.tasks.count()) === 3, 'the shared task saved')
  await r.unmount()
  const tasks = (await db.tasks.toArray()).sort((a, b) => a.position - b.position)
  expect(tasks[0].title).not.toBe('Already here')
  expect(tasks.map((t) => t.title).indexOf('Already here')).toBeGreaterThan(0)
})
