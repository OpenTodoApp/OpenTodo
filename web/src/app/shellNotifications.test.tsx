// @vitest-environment happy-dom
// Settings → Notifications in the Android app (OpenSpec change native-shells, reminders
// "Notification settings": "Enable in the Android app", "Android permission refused").
import 'fake-indexeddb/auto'
import { act } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getMeta, setMeta } from '../lib/db'
import { loadEncryptionState, publishEncryption } from '../lib/e2ee'
import { completeTask, createTask, resetDeviceId } from '../lib/ops'
import { addReminder, setReminderUrgent } from '../lib/reminders'
import type { OpenTodoShell } from '../lib/shell'
import { EXACT_ALARMS_EVENT, META_EXACT_NOTICED, META_SHELL_NOTIFICATIONS, publishReminders, setShellNotifications, setShellOnTime, shellNotificationsEnabled, startShellPublishers } from '../lib/shellPublish'
import { setShellTitles, shellTitlesEnabled } from '../lib/shellTitles'
import { bulkToast, hideBulkToast } from './bulk/toastStore'
import { noticeExactAlarms } from './shellExactNotice'
import { ShellNotifications, ShellNotificationsView } from './ShellNotifications'
import { click, render, waitFor } from '../ui/test-utils'

function install(answer: 'granted' | 'denied') {
  const scheduleReminders = vi.fn(async () => answer)
  const testNotification = vi.fn(async () => true)
  window.opentodoShell = { bridge: 1, platform: 'android', app: '0.10.0', capabilities: ['reminders'], scheduleReminders, testNotification } as OpenTodoShell
  return { scheduleReminders, testNotification }
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})
afterEach(() => { delete window.opentodoShell })

describe('notifications through the Android app', () => {
  it('enabling hands the coming reminders to the shell and creates no push subscription', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const { scheduleReminders } = install('granted')
    const id = await createTask({ title: 'Call the bank' })
    await addReminder(id, { kind: 'absolute', fire_at: Date.now() + 60 * 60 * 1000 })
    expect(await setShellNotifications(true)).toBe('granted')
    expect(await getMeta(META_SHELL_NOTIFICATIONS, false)).toBe(true)
    const handed = JSON.parse((scheduleReminders.mock.calls.at(-1) as unknown as [string])[0])
    expect(handed).toHaveLength(1)
    expect(handed[0]).toMatchObject({ taskId: id })
    expect(fetchSpy.mock.calls.some(([url]) => String(url).includes('/push'))).toBe(false)
    fetchSpy.mockRestore()
  })

  it('a refused Android permission keeps the setting off and explains where to allow it', async () => {
    install('denied')
    expect(await setShellNotifications(true)).toBe('denied')
    expect(await getMeta(META_SHELL_NOTIFICATIONS, false)).toBe(false)
    const html = renderToStaticMarkup(
      <ShellNotificationsView state={{ enabled: false, includeContent: false, encrypted: false, permission: 'denied' }} busy={false} message={null} onEnable={() => {}} onIncludeContent={() => {}} onTest={() => {}} />,
    )
    expect(html).toContain('Android refused notifications for OpenTodo')
    expect(html).toContain('reminders still appear inside the app')
  })

  it('Ring on time marks every ordinary reminder for an alarm clock, never an urgent one (#3661)', async () => {
    const { scheduleReminders } = install('granted')
    const id = await createTask({ title: 'Call the bank' })
    await addReminder(id, { kind: 'absolute', fire_at: Date.now() + 60 * 60 * 1000 })
    await setReminderUrgent(await addReminder(id, { kind: 'absolute', fire_at: Date.now() + 2 * 60 * 60 * 1000 }), true)
    await setShellNotifications(true)
    const last = () => JSON.parse((scheduleReminders.mock.calls.at(-1) as unknown as [string])[0]) as { onTime?: boolean; urgent?: boolean }[]
    expect(last().some((r) => r.onTime)).toBe(false)
    await setShellOnTime(true)
    expect(last().map((r) => [!!r.urgent, !!r.onTime])).toEqual([[false, true], [true, false]])
    // On the iPhone the row is not offered.
    const html = (onOnTime?: () => void) => renderToStaticMarkup(
      <ShellNotificationsView state={{ enabled: true, includeContent: true, encrypted: false, permission: 'granted' }} busy={false} message={null} onEnable={() => {}} onIncludeContent={() => {}} onOnTime={onOnTime} onTest={() => {}} />)
    expect(html(() => {})).toContain('Ring on time')
    expect(html()).not.toContain('Ring on time')
  })

  it('turning it off hands over an empty schedule', async () => {
    const { scheduleReminders } = install('granted')
    await setShellNotifications(false)
    expect(scheduleReminders).toHaveBeenLastCalledWith('[]')
  })
})

describe('a shell call that fails', () => {
  it('turning notifications off: the switch is usable again and the card says it failed', async () => {
    await setMeta(META_SHELL_NOTIFICATIONS, true)
    let fail = false
    const scheduleReminders = vi.fn(async () => { if (fail) throw new Error('bridge gone'); return 'granted' as const })
    window.opentodoShell = { bridge: 1, platform: 'android', app: '1.6.0', capabilities: ['reminders'], scheduleReminders } as OpenTodoShell
    const { container, unmount } = await render(<ShellNotifications />)
    const toggle = () => container.querySelector<HTMLButtonElement>('[role="switch"]')
    await waitFor(() => toggle()?.getAttribute('aria-checked') === 'true', 'the switch on')
    fail = true
    await click(toggle()!)
    await waitFor(() => !!container.querySelector('[role="alert"]'), 'the error')
    expect(container.querySelector('[role="alert"]')!.textContent).toContain('The change could not be saved.')
    expect(toggle()!.disabled).toBe(false)
    await unmount()
  })

  it('a test notification the shell fails to show: the button is usable again', async () => {
    await setMeta(META_SHELL_NOTIFICATIONS, true)
    const testNotification = vi.fn(async () => { throw new Error('bridge gone') })
    window.opentodoShell = { bridge: 1, platform: 'android', app: '1.6.0', capabilities: ['reminders'], scheduleReminders: async () => 'granted', testNotification } as OpenTodoShell
    const { container, unmount } = await render(<ShellNotifications />)
    const button = () => [...container.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Send a test notification')
    await waitFor(() => !!button() && !button()!.disabled, 'the test button')
    await click(button()!)
    await waitFor(() => (container.textContent ?? '').includes('The app could not show a notification.'), 'the explanation')
    expect(button()!.disabled).toBe(false)
    await unmount()
  })
})

// shell-reminders-on: on until turned off, asked only where a person can answer.
describe('reminders through the apps are on by default', () => {
  const shellWith = (capabilities: string[], answer: 'granted' | 'denied' | 'exact-denied', platform: 'android' | 'ios' = 'android') => {
    const scheduleReminders = vi.fn(async () => answer)
    window.opentodoShell = { bridge: 1, platform, app: '1.6.0', capabilities, scheduleReminders } as OpenTodoShell
    return scheduleReminders
  }
  const reminderInAnHour = async (title = 'Call the bank') => {
    const id = await createTask({ title })
    await addReminder(id, { kind: 'absolute', fire_at: Date.now() + 60 * 60 * 1000 })
    return id
  }
  const handed = (fn: ReturnType<typeof vi.fn>) => JSON.parse((fn.mock.calls.at(-1) as unknown as [string])[0]) as { taskId: string; title?: string }[]

  it('a device that never touched the switch is handed the reminders, with their titles', async () => {
    const schedule = shellWith(['reminders', 'links'], 'granted')
    const id = await reminderInAnHour()
    expect(await shellNotificationsEnabled()).toBe(true)
    expect(await shellTitlesEnabled()).toBe(true)
    await publishReminders()
    expect(handed(schedule)).toEqual([expect.objectContaining({ taskId: id, title: 'Call the bank' })])
    // Nothing was stored: the default, not a choice.
    expect(await getMeta<boolean | null>(META_SHELL_NOTIFICATIONS, null)).toBeNull()
  })

  it('a device where it was turned off stays off', async () => {
    const schedule = shellWith(['reminders', 'links'], 'granted')
    await reminderInAnHour()
    await setShellNotifications(false)
    await publishReminders()
    expect(schedule).toHaveBeenLastCalledWith('[]')
    expect(await shellNotificationsEnabled()).toBe(false)
  })

  it('the person saying no turns the setting off', async () => {
    shellWith(['reminders', 'links'], 'denied')
    await reminderInAnHour()
    expect(await publishReminders()).toBe('denied')
    expect(await getMeta<boolean | null>(META_SHELL_NOTIFICATIONS, null)).toBe(false)
  })

  it('a background run, or a schedule without reminders, is nobody\'s answer', async () => {
    shellWith(['reminders', 'widgets', 'background'], 'denied')
    await reminderInAnHour()
    expect(await publishReminders()).toBe('denied')
    expect(await getMeta<boolean | null>(META_SHELL_NOTIFICATIONS, null)).toBeNull()
    await db.reminders.clear()
    shellWith(['reminders', 'links'], 'denied')
    await publishReminders()
    expect(await getMeta<boolean | null>(META_SHELL_NOTIFICATIONS, null)).toBeNull()
  })

  it('refused exact alarms are announced by the visible app only, and said once per device', async () => {
    const heard = vi.fn()
    window.addEventListener(EXACT_ALARMS_EVENT, heard)
    try {
      await reminderInAnHour()
      shellWith(['reminders', 'widgets', 'background'], 'exact-denied')
      await publishReminders()
      expect(heard).not.toHaveBeenCalled()
      shellWith(['reminders', 'links', 'alarm-settings'], 'exact-denied')
      expect(await publishReminders()).toBe('exact-denied')
      expect(heard).toHaveBeenCalledTimes(1)
      // Still on: late reminders are reminders.
      expect(await shellNotificationsEnabled()).toBe(true)
    } finally {
      window.removeEventListener(EXACT_ALARMS_EVENT, heard)
    }
    hideBulkToast()
    expect(await noticeExactAlarms()).toBe(true)
    expect(bulkToast()).toMatchObject({ label: 'Reminders may arrive a few minutes late.', action: { label: 'Allow' } })
    expect(await getMeta(META_EXACT_NOTICED, false)).toBe(true)
    hideBulkToast()
    expect(await noticeExactAlarms()).toBe(false)
    expect(bulkToast()).toBeNull()
    // An older shell cannot open the page: the notice has no button.
    await db.meta.delete(META_EXACT_NOTICED)
    shellWith(['reminders', 'links'], 'exact-denied')
    await noticeExactAlarms()
    expect(bulkToast()?.action).toBeUndefined()
    hideBulkToast()
  })

  // android-reminders-on-time: the battery notice, only while restricted, on and without UnifiedPush.
  it('Settings explains battery optimisation only while Android restricts the app and UnifiedPush is off', async () => {
    const late = 'reminders set on other devices can arrive late'
    const view = (extra: Partial<Parameters<typeof ShellNotificationsView>[0]>, enabled = true) => renderToStaticMarkup(
      <ShellNotificationsView state={{ enabled, includeContent: true, encrypted: false, permission: 'granted' }} busy={false} message={null} onEnable={() => {}} onIncludeContent={() => {}} onTest={() => {}} {...extra} />,
    )
    expect(view({ batteryRestricted: true, onAllowBattery: () => {} })).toContain(late)
    expect(view({ batteryRestricted: true, onAllowBattery: () => {} })).toContain('>Allow<')
    expect(view({ batteryRestricted: false })).not.toContain(late)
    expect(view({ batteryRestricted: true }, false)).not.toContain(late)
    expect(view({ batteryRestricted: true, push: { offered: true, available: true, enabled: true } as Parameters<typeof ShellNotificationsView>[0]['push'] })).not.toContain(late)
    // The shell is asked only when it lists the capability, and opened only then.
    const { batteryRestricted, openBatterySettings } = await import('../lib/shell')
    const restricted = vi.fn(async () => true)
    const open = vi.fn()
    window.opentodoShell = { bridge: 1, platform: 'android', app: '1.29.0', capabilities: ['reminders', 'links'], batteryRestricted: restricted, openBatterySettings: open } as OpenTodoShell
    expect(await batteryRestricted()).toBe(false)
    expect(openBatterySettings()).toBe(false)
    expect(restricted).not.toHaveBeenCalled()
    window.opentodoShell = { ...window.opentodoShell, capabilities: ['reminders', 'links', 'battery-settings'] } as OpenTodoShell
    expect(await batteryRestricted()).toBe(true)
    expect(openBatterySettings()).toBe(true)
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('Settings offers Allow for exact alarms only in a shell that can open the page, and names the iPhone on iOS', () => {
    const view = (extra: Partial<Parameters<typeof ShellNotificationsView>[0]>, permission: 'denied' | 'exact-denied') => renderToStaticMarkup(
      <ShellNotificationsView state={{ enabled: permission !== 'denied', includeContent: true, encrypted: false, permission }} busy={false} message={null} onEnable={() => {}} onIncludeContent={() => {}} onTest={() => {}} {...extra} />,
    )
    expect(view({ onAllowAlarms: () => {} }, 'exact-denied')).toMatch(/Alarms &amp; reminders[\s\S]*>Allow</)
    expect(view({}, 'exact-denied')).not.toContain('>Allow<')
    const ios = view({ ios: true }, 'denied')
    expect(ios).toContain('iPhone')
    expect(ios).not.toContain('Android')
    expect(view({}, 'denied')).toContain('Android refused notifications')
  })
})

// encrypted-reminder-titles: an encrypted account has a titles switch of its own, off until turned on.
describe('task titles on an encrypted account', () => {
  const OWN = 'Show decrypted task titles'
  const PLAIN = 'Include task titles'
  /** The account's stored state, loaded as at a start; only whether there is a key matters here. */
  const encryption = async (enabled: boolean, unlocked = enabled) => {
    await setMeta('e2ee.enabled', enabled)
    await setMeta('e2ee.key', unlocked ? {} : null)
    await act(async () => { await loadEncryptionState() })
  }
  afterEach(() => encryption(false))

  const reminderInAnHour = async () => {
    const id = await createTask({ title: 'Call the plumber', due: { date: '2026-12-24', time: '14:00' } })
    await addReminder(id, { kind: 'absolute', fire_at: Date.now() + 60 * 60 * 1000 })
  }
  const last = (fn: ReturnType<typeof vi.fn>) => JSON.parse((fn.mock.calls.at(-1) as unknown as [string])[0]) as { title?: string; due?: string }[]

  it('the hand-over names the task only while the switch is on, then exactly as without encryption', async () => {
    const { scheduleReminders } = install('granted')
    await reminderInAnHour()
    await publishReminders()
    const plain = last(scheduleReminders)
    expect(plain).toEqual([expect.objectContaining({ title: 'Call the plumber', due: expect.stringContaining('14:00') })])
    // "Include task titles" is on, and says nothing about an encrypted account.
    await encryption(true)
    await publishReminders()
    const [bare] = last(scheduleReminders)
    expect(bare).not.toHaveProperty('title')
    expect(bare).not.toHaveProperty('due')
    await setShellTitles({ encrypted: true, on: true })
    await publishReminders()
    expect(last(scheduleReminders)).toEqual(plain)
    // Locked: nothing, whatever the switch says; unlocked again with the titles.
    await encryption(true, false)
    await publishReminders()
    expect(scheduleReminders).toHaveBeenLastCalledWith('[]')
    await encryption(true)
    await publishReminders()
    expect(last(scheduleReminders)).toEqual(plain)
  })

  it('a start while locked hands over nothing, before the encryption state is loaded', async () => {
    const { scheduleReminders } = install('granted')
    await reminderInAnHour()
    await setShellTitles({ encrypted: true, on: true })
    await encryption(true, false)
    publishEncryption({ enabled: false, unlocked: false }) // what the snapshot reads until then
    await publishReminders()
    expect(scheduleReminders.mock.calls).toEqual([['[]']])
  })

  it('Settings has the switch only there, off; turning it on hands over the titles and it reads On after a reload', async () => {
    const { scheduleReminders } = install('granted')
    await reminderInAnHour()
    const stop = startShellPublishers()
    let card = await render(<ShellNotifications />)
    /** The switches about titles, by their label, with their state. */
    const titles = () => Object.fromEntries([...card.container.querySelectorAll('label')]
      .filter((l) => [OWN, PLAIN].includes(l.textContent ?? ''))
      .map((l) => [l.textContent, l.querySelector('[role="switch"]')?.getAttribute('aria-checked') === 'true']))
    const toggle = () => [...card.container.querySelectorAll('label')].find((l) => l.textContent === OWN)!.querySelector<HTMLButtonElement>('[role="switch"]')!
    await waitFor(() => Object.keys(titles()).length > 0, 'the card')
    expect(titles()).toEqual({ [PLAIN]: true })
    expect(card.container.textContent).not.toContain('encryption')

    // Encryption turned on elsewhere while the card is open.
    await encryption(true)
    await waitFor(() => OWN in titles(), 'the account\'s own switch')
    expect(titles()).toEqual({ [OWN]: false })
    expect(card.container.textContent).toContain('When on, reminders name the task. The lock screen can show it.')
    await waitFor(() => last(scheduleReminders)[0]?.title === undefined, 'the schedule without titles')

    await click(toggle())
    await waitFor(() => titles()[OWN], 'the switch on')
    await waitFor(() => last(scheduleReminders)[0]?.title === 'Call the plumber', 'the schedule with titles')
    await card.unmount()
    card = await render(<ShellNotifications />)
    await waitFor(() => titles()[OWN], 'still on after a reload')

    await click(toggle())
    await waitFor(() => last(scheduleReminders)[0]?.title === undefined, 'the schedule without titles again')
    // Without encryption the other switch is back, as it was.
    await encryption(false)
    await waitFor(() => PLAIN in titles(), '"Include task titles"')
    expect(titles()).toEqual({ [PLAIN]: true })
    await card.unmount()
    stop()
  })

  it('a read from before encryption was turned on does not bring the other switch back', async () => {
    const { scheduleReminders } = install('granted')
    let answer = (_: 'granted') => {}
    scheduleReminders.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve }))
    const card = await render(<ShellNotifications />)
    await waitFor(() => scheduleReminders.mock.calls.length === 1, 'the first read, waiting for the phone')
    await encryption(true)
    await waitFor(() => !!card.container.textContent?.includes(OWN), 'the account\'s own switch')
    await act(async () => answer('granted'))
    expect(card.container.textContent).toContain(OWN)
    expect(card.container.textContent).not.toContain(PLAIN)
    await card.unmount()
  })
})

// ios-withdraw-reminders D4: the withdrawals go with every hand-over, to a shell that lists them.
describe('withdrawn reminders in the iPhone app', () => {
  const shellWith = (capabilities: string[]) => {
    const withdrawReminders = vi.fn()
    window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.24.0', capabilities, scheduleReminders: vi.fn(async () => 'granted'), withdrawReminders } as unknown as OpenTodoShell
    return withdrawReminders
  }

  it('a completed task\'s reminder is handed over with the time of the hand-over', async () => {
    const withdraw = shellWith(['reminders', 'withdraw-reminders'])
    const id = await createTask({ title: 'Call the dentist' })
    const reminder = await addReminder(id, { kind: 'absolute', fire_at: Date.now() - 60 * 1000 })
    await completeTask(id)
    const from = Date.now()
    await publishReminders()
    const [handed, ...rest] = JSON.parse((withdraw.mock.calls.at(-1) as unknown as [string])[0])
    expect(rest).toEqual([])
    expect(handed.id).toBe(reminder)
    expect(handed.before).toBeGreaterThanOrEqual(from)
    expect(handed.before).toBeLessThanOrEqual(Date.now())
  })

  it('a shell without the capability is handed none', async () => {
    const withdraw = shellWith(['reminders'])
    const id = await createTask({ title: 'Call the dentist' })
    await addReminder(id, { kind: 'absolute', fire_at: Date.now() - 60 * 1000 })
    await completeTask(id)
    await publishReminders()
    expect(withdraw).not.toHaveBeenCalled()
  })
})

// iphone-notices: an iPhone delivering through the relay offers the kinds an
// Android phone with UnifiedPush offers, and only while that delivery is on.
describe('kinds of notice on an iPhone', () => {
  const KINDS = { reminder: true, assigned: true, mentioned: false, unblocked: false, status: false, page: false, routine: false }
  const text = (apple: Parameters<typeof ShellNotificationsView>[0]['apple']) => {
    const el = document.createElement('div')
    el.innerHTML = renderToStaticMarkup(
      <ShellNotificationsView state={{ enabled: true, includeContent: true, encrypted: false, permission: 'granted' }} busy={false} message={null} ios apple={apple} onApple={() => {}}
        onAppleNotify={() => {}} onEnable={() => {}} onIncludeContent={() => {}} onTest={() => {}} />)
    return el.textContent ?? ''
  }
  it('lists them while delivery through the relay is on', () => {
    const on = text({ offered: true, enabled: true, notify: KINDS })
    for (const label of ['Assigned to me', 'Mentions', 'Ready to start', 'Routine notices']) expect(on).toContain(label)
    expect(text({ offered: true, enabled: false, notify: KINDS })).not.toContain('Assigned to me')
    expect(text({ offered: true, enabled: true })).not.toContain('Assigned to me')
    expect(text({ offered: false, enabled: true, notify: KINDS })).not.toContain('Assigned to me')
  })
})
