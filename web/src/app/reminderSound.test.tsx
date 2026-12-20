// @vitest-environment happy-dom
// OpenSpec change reminder-sound: the account's Reminder sound in Settings →
// Notifications → Reminders, written through ops, and what it does to the
// reminders handed to a native shell.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { applyOps, resetDeviceId } from '../lib/ops'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { reminderSoundOn } from '../lib/reminderSoundPref'
import { shellReminders } from '../lib/shellPublish'
import type { Reminder, Task } from '../lib/types'
import { click, render, waitFor } from '../ui/test-utils'
import { ReminderSoundSection } from './DefaultRemindersSettings'
import { searchSettingsRanked } from './settingsIndex'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Reminder sound', () => {
  it('is on until turned off, and an unknown value reads as on', () => {
    expect(reminderSoundOn(undefined)).toBe(true)
    expect(reminderSoundOn({ reminder_sound: '' })).toBe(true)
    expect(reminderSoundOn({ reminder_sound: 'later' })).toBe(true)
    expect(reminderSoundOn({ reminder_sound: 'off' })).toBe(false)
  })

  it('the switch writes the op, and a value from another device shows', async () => {
    const r = await render(<ReminderSoundSection />)
    const sw = () => r.container.querySelector<HTMLButtonElement>('#reminder-sound-switch')!
    await waitFor(() => !!sw())
    expect(sw().getAttribute('aria-checked')).toBe('true')
    await click(sw())
    await waitFor(async () => (await db.userPrefs.get(USER_PREFS_ID))?.reminder_sound === 'off')
    expect((await db.outbox.toArray()).some((o) => o.entity === 'user_prefs' && o.field === 'reminder_sound' && o.value === 'off')).toBe(true)
    await waitFor(() => sw().getAttribute('aria-checked') === 'false')
    await applyOps([{ id: 'sound-elsewhere', entity: 'user_prefs', entityId: USER_PREFS_ID, field: 'reminder_sound', value: 'on', ts: Date.now() * 2, device: 'other' }] as never)
    await waitFor(() => sw().getAttribute('aria-checked') === 'true')
    await r.unmount()
  })

  it('is found by the settings search', () => {
    const user = { id: 'u1', email: 'ada@example.com', name: 'Ada', role: 'member' as const, createdAt: 1 }
    const hits = searchSettingsRanked('silent', user).map((h) => h.entry)
    expect(hits.some((e) => e.cardId === 'reminder-sound' && e.page === 'reminders')).toBe(true)
  })

  it('off: the shell gets silent reminders, except an urgent one', () => {
    const now = 1_800_000_000_000
    const task = { id: 't', title: 'Call', project_id: null } as unknown as Task
    const rem = (id: string, urgent = false) => ({ id, task_id: 't', fire_at: now + 60_000, urgent }) as unknown as Reminder
    const list = shellReminders([rem('a'), rem('b', true)], [task], now, { titles: true, encrypted: false, silent: true })
    expect(list.map((r) => [r.id, r.silent ?? false, r.urgent ?? false])).toEqual([['a', true, false], ['b', false, true]])
    const loud = shellReminders([rem('a')], [task], now, { titles: true, encrypted: false })
    expect(loud[0].silent).toBeUndefined()
  })
})
