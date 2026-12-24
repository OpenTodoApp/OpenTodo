// @vitest-environment happy-dom
// Lines added with Siri become tasks (OpenSpec change apple-shortcuts, D1–D3): filed once
// under the capture's id, offline into the outbox, never while the account is locked.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, setMeta } from './db'
import { publishEncryption } from './e2ee'
import { resetDeviceId } from './ops'
import { forgetShellData, readCaptures, type OpenTodoShell, type ShellCapture } from './shell'
import { startBackgroundRun } from './shellBackground'
import { fileCaptures, startCaptures } from './shellCaptures'
import { setCurrentUserId } from './sharing'
import { waitFor } from '../ui/test-utils'

const A = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b'
const B = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
let queue: ShellCapture[] = []
let acks: string[][] = []

const shellWith = (capabilities: string[], over: Partial<OpenTodoShell> = {}): OpenTodoShell => (window.opentodoShell = {
  bridge: 1, platform: 'ios', app: '1.27.0', capabilities,
  readCaptures: () => JSON.stringify(queue),
  ackCaptures: (json: string) => { const ids = JSON.parse(json) as string[]; acks.push(ids); queue = queue.filter((c) => !ids.includes(c.id)) },
  forgetCaptures: () => { queue = [] },
  ...over,
})
const capture = (id: string, text: string, createdAt = Date.now()): ShellCapture => ({ id, text, createdAt, source: 'siri' })
const live = async () => (await db.tasks.toArray()).filter((t) => !t.deleted_at)
const day = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  await setCurrentUserId('u1')
  await setMeta('firstCopy', false)
  queue = []
  acks = []
})
afterEach(() => {
  delete window.opentodoShell
  publishEncryption({ enabled: false, unlocked: false })
})

describe('captures from the shell', () => {
  it('files a line as quick add reads it, under the capture\'s id, into the outbox', async () => {
    shellWith(['capture'])
    queue = [capture(A, 'Remind me to buy stamps tomorrow priority two'), capture(B, 'Call Anna')]
    await fileCaptures()
    const [stamps, anna] = [await db.tasks.get(A), await db.tasks.get(B)]
    expect(stamps).toMatchObject({ title: 'buy stamps', priority: 2, project_id: null })
    expect(stamps?.due?.date).toBeTruthy()
    expect(anna).toMatchObject({ title: 'Call Anna' })
    expect(await db.outbox.count()).toBeGreaterThan(0)
    expect(acks).toEqual([[A], [B]])
    expect(queue).toEqual([])
  })

  it('counts tomorrow from the day it was said, and keeps a reminder', async () => {
    shellWith(['capture'])
    const said = new Date()
    said.setDate(said.getDate() - 3)
    said.setHours(12, 0, 0, 0)
    queue = [capture(A, 'Buy stamps tomorrow at 10 remind me 30 minutes before', said.getTime())]
    await fileCaptures()
    expect((await db.tasks.get(A))?.due).toMatchObject({ date: day(said.getTime() + 86_400_000), time: '10:00' })
    expect((await db.reminders.toArray()).map((r) => [r.task_id, r.offset_minutes])).toEqual([[A, -30]])
  })

  it('a run stopped before the acknowledgement creates one task', async () => {
    shellWith(['capture'], { ackCaptures: () => undefined })
    queue = [capture(A, 'Buy milk')]
    await fileCaptures()
    shellWith(['capture'])
    await fileCaptures()
    expect((await live()).map((t) => [t.id, t.title])).toEqual([[A, 'Buy milk']])
    expect(acks).toEqual([[A]])
  })

  it('files nothing while locked, signed out or before the first copy, and everything after', async () => {
    shellWith(['capture'])
    queue = [capture(A, 'Secret')]
    await setMeta('e2ee.enabled', true)
    await fileCaptures()
    await setMeta('e2ee.enabled', false)
    await setCurrentUserId(null as unknown as string)
    await fileCaptures()
    await setCurrentUserId('u1')
    await setMeta('firstCopy', true)
    await fileCaptures()
    expect(await live()).toEqual([])
    expect(await db.outbox.count()).toBe(0)
    expect(acks).toEqual([])
    // Unlocked again: the change of the encryption state reads the queue.
    await setMeta('firstCopy', false)
    const stop = startCaptures()
    await waitFor(() => acks.length === 1, 'the capture filed')
    stop()
    expect((await live()).map((t) => t.title)).toEqual(['Secret'])
  })

  it('reads at most 50, drops what is no capture, and never calls a shell without the capability', async () => {
    shellWith(['capture'])
    queue = Array.from({ length: 60 }, (_, i) => capture(`${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`, `T${i}`))
    expect(await readCaptures()).toHaveLength(50)
    shellWith(['capture'], { readCaptures: () => 'not json' })
    expect(await readCaptures()).toEqual([])
    shellWith(['capture'], { readCaptures: () => JSON.stringify([null, { id: 1 }, { id: A, text: 'x'.repeat(501), createdAt: 1 }]) })
    expect(await readCaptures()).toEqual([])
    let asked = 0
    shellWith(['reminders'], { readCaptures: () => { asked++; return '[]' }, forgetCaptures: () => void asked++ })
    expect(await readCaptures()).toEqual([])
    forgetShellData()
    expect(asked).toBe(0)
  })

  it('sign-out forgets the captures', () => {
    shellWith(['capture'])
    queue = [capture(A, 'Buy milk')]
    forgetShellData()
    expect(queue).toEqual([])
  })

  it('a background run files before it says it is done', async () => {
    let tasksAtEnd = -1
    let done = false
    shellWith(['background', 'capture'], { backgroundDone: () => { done = true; tasksAtEnd = acks.length } })
    queue = [capture(A, 'Buy milk')]
    let clock = 0
    // The filing's own limit never wins here: the fake clock moves only on the loop's polls.
    await startBackgroundRun({ now: () => clock, sleep: (ms) => (ms === 10_000 ? new Promise(() => undefined) : ((clock += ms), Promise.resolve())), search: '' })
    expect(done).toBe(true)
    expect(tasksAtEnd).toBe(1)
  })
})
