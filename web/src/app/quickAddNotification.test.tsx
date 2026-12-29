// @vitest-environment happy-dom
// The Android quick-add notification (OpenSpec change android-quick-add-notification):
// the switch through the bridge (D2), no inline field for an encrypted account (D3),
// a reply saved as a task only in a background run (D4). Its Settings row is in fastestCapture.test.tsx.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, setMeta } from '../lib/db'
import { publishEncryption } from '../lib/e2ee'
import { resetDeviceId } from '../lib/ops'
import { forgetShellData, type OpenTodoShell } from '../lib/shell'
import { handleShellUrl, notificationAddsSaved, reminderActionsApplied } from '../lib/shellActions'
import { startBackgroundRun } from '../lib/shellBackground'
import { applyNotificationAdd, quickAddNotificationState, setQuickAddNotification, syncQuickAddReply } from '../lib/shellQuickAdd'
import { setCurrentUserId } from '../lib/sharing'
import { waitFor } from '../ui/test-utils'

const calls: string[] = []
let answer = 'on'
const shellWith = (capabilities: string[]): OpenTodoShell => (window.opentodoShell = {
  bridge: 1, platform: 'android', app: '1.8.0', capabilities,
  quickAddNotification: (json: string) => { calls.push(json); return answer },
})
const hist = { state: null, replaceState: () => undefined } as unknown as History
const at = (search: string) => ({ pathname: '/', search, hash: '' }) as Location
const live = async () => (await db.tasks.toArray()).filter((t) => !t.deleted_at)

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  await setCurrentUserId('u1')
  calls.length = 0
  answer = 'on'
})
afterEach(() => {
  delete window.opentodoShell
  publishEncryption({ enabled: false })
})

describe('the switch through the bridge', () => {
  it('reads and sets the state with reply, and turns it off on sign-out', async () => {
    shellWith(['quick-add-notification', 'links'])
    expect(await quickAddNotificationState()).toBe('on')
    answer = 'denied'
    expect(await setQuickAddNotification(true)).toBe('denied')
    answer = 'something else'
    expect(await setQuickAddNotification(false)).toBe('off')
    forgetShellData()
    expect(calls).toEqual(['{"reply":true}', '{"on":true,"reply":true}', '{"on":false,"reply":true}', '{"on":false,"reply":false}'])
  })

  it('offers no inline field for an encrypted account, and hands the change over once', async () => {
    shellWith(['quick-add-notification'])
    await quickAddNotificationState()
    syncQuickAddReply()
    publishEncryption({ enabled: true })
    syncQuickAddReply()
    syncQuickAddReply()
    expect(calls).toEqual(['{"reply":true}', '{"reply":false}'])
  })

  it('does nothing in a shell without the capability', async () => {
    shellWith(['reminders'])
    expect(await setQuickAddNotification(true)).toBeNull()
    syncQuickAddReply()
    forgetShellData()
    expect(calls).toEqual([])
  })
})

describe('a reply in a background run', () => {
  it('saves the line as a task read with quick-add syntax, in the Inbox', async () => {
    shellWith(['reminders', 'background'])
    const before = reminderActionsApplied()
    expect(await handleShellUrl(() => false, at('?add=Buy+milk+p1'), hist)).toEqual({ kind: 'add', text: 'Buy milk p1' })
    const [task] = await live()
    expect(task).toMatchObject({ title: 'Buy milk', priority: 1, project_id: null })
    expect(await db.outbox.count()).toBeGreaterThan(0)
    expect(reminderActionsApplied()).toBe(before + 1)
  })

  it('saves a reply once under the shell\'s id, even when the run is repeated', async () => {
    shellWith(['reminders', 'background'])
    const id = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b'
    expect(await handleShellUrl(() => false, at(`?add=Buy+milk&id=${id}`), hist)).toEqual({ kind: 'add', text: 'Buy milk', id })
    // WorkManager runs the same request again after the process died before it finished.
    await handleShellUrl(() => false, at(`?add=Buy+milk&id=${id}`), hist)
    expect((await live()).map((t) => [t.id, t.title])).toEqual([[id, 'Buy milk']])
    expect(notificationAddsSaved()).toEqual([id, id])
    // Anything but a UUID is not an id: the task gets its own.
    expect(await applyNotificationAdd('Bread', 'not-an-id')).not.toBe('not-an-id')
  })

  it('keeps a reminder typed in the line', async () => {
    expect(await applyNotificationAdd('Buy milk tomorrow at 10 remind me 30 minutes before')).not.toBeNull()
    expect((await live())[0]).toMatchObject({ title: 'Buy milk' })
    expect((await db.reminders.toArray()).map((r) => r.offset_minutes)).toEqual([-30])
  })

  it('goes to a typed project', async () => {
    const { createProject } = await import('../lib/ops')
    const home = await createProject({ name: 'Home' })
    expect(await applyNotificationAdd('Call the plumber #Home')).not.toBeNull()
    expect((await live())[0]).toMatchObject({ title: 'Call the plumber', project_id: home })
  })

  it('saves nothing for an empty line, signed out, or an encrypted account', async () => {
    expect(await applyNotificationAdd('   ')).toBeNull()
    await setMeta('e2ee.enabled', true)
    expect(await applyNotificationAdd('Secret')).toBeNull()
    await setMeta('e2ee.enabled', false)
    await setMeta('userId', null)
    expect(await applyNotificationAdd('Nobody')).toBeNull()
    expect(await live()).toEqual([])
  })

  it('the visible app only prefills', async () => {
    shellWith(['reminders', 'links'])
    let opened = 0
    await handleShellUrl(() => { opened++; return true }, at('?add=Buy+milk'), hist)
    expect(opened).toBe(1)
    expect(await live()).toEqual([])
  })

  it('the run waits for the reply to be saved, and tells the shell its id', async () => {
    shellWith(['reminders', 'background'])
    const id = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
    let done: string | null | undefined = null
    window.opentodoShell!.backgroundDone = (json?: string) => { done = json }
    // The clock stands still until the reply is saved: only the pending add holds the run.
    let t = 0, polls = 0, saved = false
    const run = startBackgroundRun({ now: () => t, sleep: async (ms) => { polls++; if (saved) t += ms; await Promise.resolve() }, search: `?add=Buy+milk&id=${id}` })
    await waitFor(() => polls > 3, 'the run polling')
    expect(done).toBeNull()
    await handleShellUrl(() => false, at(`?add=Buy+milk&id=${id}`), hist)
    saved = true
    await run
    expect(done).toBe(JSON.stringify({ added: [id] }))
    expect(t).toBeLessThan(45_000)
  })

  it('a reply the run could not save is not reported, so the shell offers it again', async () => {
    shellWith(['reminders', 'background'])
    await setMeta('userId', null)
    const args: unknown[][] = []
    window.opentodoShell!.backgroundDone = (...a: unknown[]) => void args.push(a)
    const search = '?add=Buy+milk&id=0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
    let t = 0
    const run = startBackgroundRun({ now: () => t, sleep: async (ms) => { t += ms; await Promise.resolve() }, search })
    await handleShellUrl(() => false, at(search), hist)
    await run
    expect(args).toEqual([[]])
    expect(await live()).toEqual([])
  })
})
