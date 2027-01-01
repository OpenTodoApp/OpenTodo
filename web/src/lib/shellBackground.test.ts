// @vitest-environment happy-dom
// A shell's background run says when it is done (OpenSpec change shell-reminders-on,
// native-shells "A background run ends when the app is done", design D4).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bumpLocalEpoch, db } from './db'
import { publishEncryption } from './e2ee'
import { resetModuleState } from './moduleState'
import type { OpenTodoShell } from './shell'
import { addReminder } from './reminders'
import { checkIn, createHabit, setPastDay } from './habitActions'
import { addDaysISO, logicalToday } from './dates'
import { occurrenceId } from './ids'
import { createTask, mutate } from './ops'
import { handleShellUrl } from './shellActions'
import { publishToday } from './shellPublish'
import { applyWidgetHabit } from './shellWidgetHabit'
import { BACKGROUND_LIMIT_MS, BACKGROUND_NO_SYNC_MS, backgroundSettled, startBackgroundRun, type BackgroundState } from './shellBackground'

const state = (over: Partial<BackgroundState> = {}): BackgroundState => ({ elapsed: 1000, sync: { state: 'idle', lastSyncedAt: 1 }, actionPending: false, outbox: 0, ...over })

describe('backgroundSettled', () => {
  it('is settled once sync finished with nothing left to send', () => {
    expect(backgroundSettled(state())).toBe(true)
    expect(backgroundSettled(state({ sync: { state: 'limited', lastSyncedAt: 1 } }))).toBe(true)
  })

  it('waits while sync runs, and while operations wait to be sent', () => {
    expect(backgroundSettled(state({ sync: { state: 'syncing', lastSyncedAt: null } }))).toBe(false)
    expect(backgroundSettled(state({ sync: { state: 'syncing', lastSyncedAt: 1 } }))).toBe(false)
    expect(backgroundSettled(state({ outbox: 2 }))).toBe(false)
  })

  it('does not wait for a sync that cannot run: offline or failing, the device keeps what it has', () => {
    expect(backgroundSettled(state({ sync: { state: 'offline', lastSyncedAt: null }, outbox: 3 }))).toBe(true)
    expect(backgroundSettled(state({ sync: { state: 'error', lastSyncedAt: 1 }, outbox: 3 }))).toBe(true)
  })

  it('gives a sync that never starts (signed out, a login wall) ten seconds', () => {
    const never = { state: 'idle', lastSyncedAt: null }
    expect(backgroundSettled(state({ sync: never, elapsed: BACKGROUND_NO_SYNC_MS - 1 }))).toBe(false)
    expect(backgroundSettled(state({ sync: never, elapsed: BACKGROUND_NO_SYNC_MS }))).toBe(true)
  })

  it('waits for a notification action to be stored, whatever sync says', () => {
    expect(backgroundSettled(state({ actionPending: true }))).toBe(false)
    expect(backgroundSettled(state({ actionPending: true, sync: { state: 'offline', lastSyncedAt: null } }))).toBe(false)
  })

  it('stops waiting at the limit', () => {
    expect(backgroundSettled(state({ elapsed: BACKGROUND_LIMIT_MS, actionPending: true, sync: { state: 'syncing', lastSyncedAt: null }, outbox: 9 }))).toBe(true)
  })
})

describe('startBackgroundRun', () => {
  let done: ReturnType<typeof vi.fn>
  beforeEach(async () => {
    await db.delete()
    await db.open()
    resetModuleState()
    done = vi.fn()
    window.opentodoShell = { bridge: 1, platform: 'android', app: '1.6.0', capabilities: ['reminders', 'widgets', 'background'], backgroundDone: done } as unknown as OpenTodoShell
  })
  afterEach(() => { delete window.opentodoShell })

  /** A clock the run's own sleeps advance, so no test waits for real time. */
  const clock = () => {
    let t = 0
    return { now: () => t, sleep: async (ms: number) => { t += ms }, at: () => t }
  }

  it('tells the shell after the wait for a sync that never started, not at the limit', async () => {
    const c = clock()
    await startBackgroundRun({ ...c, search: '' })
    expect(done).toHaveBeenCalledTimes(1)
    expect(c.at()).toBeGreaterThanOrEqual(BACKGROUND_NO_SYNC_MS)
    expect(c.at()).toBeLessThan(BACKGROUND_LIMIT_MS)
  })

  it('waits for the action of the address it was opened at, up to the limit, and says it did not apply', async () => {
    const c = clock()
    await startBackgroundRun({ ...c, search: '?reminder=r1&action=done' })
    expect(done).toHaveBeenCalledTimes(1)
    expect(c.at()).toBeGreaterThanOrEqual(BACKGROUND_LIMIT_MS)
    // The shell runs it again (#2183).
    expect(done).toHaveBeenCalledWith('{"added":[],"failed":true}')
  })

  it('a notification action that failed ends the run at once and says so; one that applied does not (#2183)', async () => {
    const hist = { state: null, replaceState: () => undefined } as unknown as History
    const at = (search: string) => ({ pathname: '/', search, hash: '' }) as Location
    // Done whose reminder is not on the device: nothing is written.
    let c = clock()
    await Promise.all([startBackgroundRun({ ...c, search: '?reminder=unknown&action=done' }), handleShellUrl(() => false, at('?reminder=unknown&action=done'), hist, async () => undefined)])
    expect(done).toHaveBeenCalledWith('{"added":[],"failed":true}')
    expect(c.at()).toBeLessThan(BACKGROUND_LIMIT_MS)
    // Dismiss is stored: the run ends without `failed`.
    resetModuleState()
    done.mockClear()
    c = clock()
    await Promise.all([startBackgroundRun({ ...c, search: '?reminder=r1&action=dismiss' }), handleShellUrl(() => false, at('?reminder=r1&action=dismiss'), hist)])
    expect(done).toHaveBeenCalledWith()
  })

  it('waits for the widget\'s completion too (android-widget-list D2)', async () => {
    const c = clock()
    await startBackgroundRun({ ...c, search: '?complete=t1' })
    expect(done).toHaveBeenCalledTimes(1)
    expect(c.at()).toBeGreaterThanOrEqual(BACKGROUND_LIMIT_MS)
  })

  it('ignores a replayed amount after a newer check-in', async () => {
    const habit = await createHabit({ title: 'Water', rule: 'every day', tiny: '', anchor: '', part: null, amount: { goal: 8, unit: 'cups', step: 1 } })
    const today = logicalToday()
    const check = (amount: number) => applyWidgetHabit(habit!.id, today, 'check', Date.now(), amount)
    await check(4)
    const before = await db.outbox.count()
    await check(2)
    await check(4)
    expect(await db.outbox.count()).toBe(before)
  })

  it('stores the day on the widget when the open weekly occurrence is overdue', async () => {
    const date = logicalToday()
    const due = addDaysISO(date, -2)
    const { id } = (await createHabit({ title: 'Run', rule: 'every week', tiny: '', anchor: '', part: null }))!
    await mutate('task', id, { due: { date: due } })
    await applyWidgetHabit(id, date, 'check')
    expect(await db.tasks.get(occurrenceId(id, date))).toMatchObject({ completed_at: expect.any(Number) })
    expect(await db.tasks.get(occurrenceId(id, due))).toBeUndefined()
    const count = await db.outbox.count()
    await applyWidgetHabit(id, date, 'check')
    expect(await db.outbox.count()).toBe(count)
  })

  // The fake clock can consume the whole background deadline before the lazy action
  // module loads. Let the first poll wait for this test's write, then advance normally.
  async function runHabit(search: string, action: Promise<unknown>) {
    const c = clock()
    await startBackgroundRun({ search, now: c.now, sleep: async ms => { await action; await c.sleep(ms) } })
  }

  it('keeps task completions and dated habit checks together in one widget run', async () => {
    const task = await createTask({ title: 'Bread' })
    const { id } = (await createHabit({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null }))!
    const date = logicalToday()
    const search = `?complete=${task}&habit=${id}@${date}:check`
    await runHabit(search, handleShellUrl(() => false, { pathname: '/', search, hash: '' } as Location, history, async () => undefined))
    expect((await db.tasks.get(task))?.completed_at).toBeTruthy()
    expect((await db.tasks.get(occurrenceId(id, date)))?.completed_at).toBeTruthy()
    expect(JSON.parse(done.mock.calls[0][0])).toMatchObject({ habits: [{ id, date, op: 'check' }], syncPending: true })
  })

  it('does not acknowledge an unavailable habit or a mismatched amount', async () => {
    const { id } = (await createHabit({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null }))!
    const date = logicalToday()
    const search = `?habit=${id}@${date}:check~2&habit=${await createTask({ title: 'Other' })}@${date}:check`
    await runHabit(search, handleShellUrl(() => false, { pathname: '/habits', search, hash: '' } as Location, history, async () => undefined))
    expect(JSON.parse(done.mock.calls[0][0])).toEqual({ added: [], failed: true })
    expect(await db.tasks.get(occurrenceId(id, date))).toBeUndefined()
  })

  it('honours a stored check when the background observer loads after the action', async () => {
    const { id } = (await createHabit({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null }))!
    const date = logicalToday()
    const search = `?habit=${id}@${date}:check`
    await handleShellUrl(() => false, { pathname: '/habits', search, hash: '' } as Location, history, async () => undefined)
    const c = clock()
    await startBackgroundRun({ ...c, search })
    expect(JSON.parse(done.mock.calls[0][0])).toEqual({ added: [], habits: [{ id, date, op: 'check' }], syncPending: true })
    expect(c.at()).toBeLessThan(BACKGROUND_LIMIT_MS)
  })

  it('stores the tick when the first sync brings the habit into a cold background run', async () => {
    const publish = vi.fn()
    window.opentodoShell!.publishWidget = publish
    const date = logicalToday()
    const id = '1c5fdd0f-2c39-4ebd-a76c-d45cb3b22cf8'
    const search = `?habit=${id}@${date}:check`
    const sync = async () => {
      await createTask({ title: 'Read', due: { date }, recurrence: 'every day' }, new Date(), id)
      await mutate('task', id, { habit: true })
    }
    const location = { pathname: '/habits', search, hash: '' } as Location
    await runHabit(search, handleShellUrl(() => false, location, history, sync))
    expect(JSON.parse(done.mock.calls[0][0])).toMatchObject({ habits: [{ id, date, op: 'check' }] })
    expect(await db.tasks.where('series_id').equals(id).toArray()).toMatchObject([{ occurrence_date: date, completed_at: expect.any(Number) }])
    // The usual debounced publication may still be waiting when the WebView closes.
    expect(publish).toHaveBeenCalledBefore(done)
    expect(JSON.parse(publish.mock.lastCall![0]).habitHistory).toMatchObject([{ id, checked: true }])
  })

  it('moves the evening alarm before closing a widget run on Android without notification withdrawal', async () => {
    const schedule = vi.fn()
    window.opentodoShell!.scheduleReminders = schedule
    const { id } = (await createHabit({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null, remindAt: '20:00' }))!
    const date = logicalToday()
    const search = `?habit=${id}@${date}:check`
    await handleShellUrl(() => false, { pathname: '/habits', search, hash: '' } as Location, history, async () => undefined)
    await startBackgroundRun({ ...clock(), search })
    expect(schedule).toHaveBeenCalledBefore(done)
    const tomorrow = new Date(`${addDaysISO(date, 1)}T20:00:00`).getTime()
    expect(JSON.parse(schedule.mock.lastCall![0])).toMatchObject([{ taskId: id, fireAt: tomorrow }])
  })

  it('hands over the answered habit reminder before closing the background page', async () => {
    const withdraw = vi.fn()
    window.opentodoShell = { ...window.opentodoShell!, capabilities: ['reminders', 'widgets', 'background', 'withdraw-reminders'], withdrawReminders: withdraw }
    const { id } = (await createHabit({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null }))!
    const reminder = await addReminder(id, { kind: 'absolute', fire_at: Date.now() - 10_000 })
    const search = `?habit=${id}@${logicalToday()}:check`
    await runHabit(search, handleShellUrl(() => false, { pathname: '/habits', search, hash: '' } as Location, history, async () => undefined))
    expect(JSON.parse(done.mock.calls[0][0])).toMatchObject({ habits: [{ id, date: logicalToday(), op: 'check' }] })
    expect(withdraw).toHaveBeenCalledWith(expect.stringContaining(reminder))
    expect(withdraw).toHaveBeenCalledBefore(done)
  })

  it('keeps Android history separate from the iPhone week summary', async () => {
    const { id } = (await createHabit({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null }))!
    const publishWidget = vi.fn()
    window.opentodoShell = { ...window.opentodoShell!, publishWidget }
    await publishToday()
    const android = JSON.parse(publishWidget.mock.lastCall![0])
    expect(android.habitHistory).toMatchObject([{ id }])
    expect(android.habits).toBeUndefined()
    window.opentodoShell = { ...window.opentodoShell, platform: 'ios' }
    await publishToday()
    const ios = JSON.parse(publishWidget.mock.lastCall![0])
    expect(ios.habits.rows).toMatchObject([{ id }])
    expect(ios.habitHistory).toBeUndefined()
  })

  it('respects a lock or sign-out during the final widget read', async () => {
    const { id } = (await createHabit({ title: 'Private', rule: 'every day', tiny: '', anchor: '', part: null }))!
    const publish = vi.fn()
    window.opentodoShell!.publishWidget = publish
    try {
      const locking = publishToday()
      publishEncryption({ enabled: true, unlocked: false })
      await locking
      expect(JSON.parse(publish.mock.lastCall![0]).habitHistory).toEqual([{ id, checked: false, streak: 0 }])
      const leaving = publishToday()
      bumpLocalEpoch()
      await leaving
      expect(publish).toHaveBeenCalledTimes(1)
    } finally {
      publishEncryption({ enabled: false, unlocked: false })
    }
  })

  it('checking a cleared day from the widget restores that day without ticking tomorrow', async () => {
    const { id } = (await createHabit({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null }))!
    const date = logicalToday()
    const tomorrow = addDaysISO(date, 1)
    await checkIn(id)
    await setPastDay(id, date, 'clear')
    expect((await db.tasks.get(id))?.due?.date).toBe(date)
    const search = `?habit=${id}@${date}:check`
    await handleShellUrl(() => false, { pathname: '/habits', search, hash: '' } as Location, history, async () => undefined)
    expect(await db.tasks.get(occurrenceId(id, date))).toMatchObject({ deleted_at: null, completed_at: expect.any(Number) })
    expect(await db.tasks.get(occurrenceId(id, tomorrow))).toBeUndefined()
    expect((await db.tasks.get(id))?.due?.date).toBe(tomorrow)
  })

  it('acknowledges only habits stored by the dated action handler', async () => {
    const created = await createHabit({ title: 'Water', rule: 'every day', tiny: '', anchor: '', part: null, amount: { goal: 8, unit: 'cups', step: 1 } })
    const date = logicalToday()
    const search = `?habit=${created!.id}@${date}:check~1.0&habit=${created!.id}@${date}:check~2.0&habit=missing@${date}:check`
    const hist = { state: null, replaceState: () => undefined } as unknown as History
    const location = { pathname: '/habits', search, hash: '' } as Location
    await runHabit(search, handleShellUrl(() => false, location, hist, async () => undefined))
    expect(JSON.parse(done.mock.calls[0][0])).toEqual({ added: [], habits: [{ id: created!.id, date, op: 'check', amount: 2 }], syncPending: true, failed: true })
  })

  it('asks the shell to sync a saved offline tick without replaying it', async () => {
    const { id } = (await createHabit({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null }))!
    const date = logicalToday()
    const search = `?habit=${id}@${date}:check`
    const location = { pathname: '/habits', search, hash: '' } as Location
    await runHabit(search, handleShellUrl(() => false, location, history, async () => undefined))
    expect(JSON.parse(done.mock.calls[0][0])).toEqual({ added: [], habits: [{ id, date, op: 'check' }], syncPending: true })

    // The page can load on the next attempt while the sync endpoint is still down.
    resetModuleState()
    done.mockClear()
    await startBackgroundRun({ ...clock(), search: '' })
    expect(done).toHaveBeenCalledWith('{"added":[],"syncPending":true}')
  })

  it('leaves a timed-out widget tap to the retry when the first sync finishes late', async () => {
    const { id } = (await createHabit({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null }))!
    const date = logicalToday()
    const search = `?habit=${id}@${date}:check`
    let release = () => {}
    const synced = new Promise<void>((resolve) => { release = resolve })
    const late = handleShellUrl(() => false, { pathname: '/habits', search, hash: '' } as Location, history, () => synced)
    await startBackgroundRun({ ...clock(), search })
    expect(JSON.parse(done.mock.calls[0][0])).toMatchObject({ failed: true })
    release()
    await late
    expect(await db.tasks.get(occurrenceId(id, date))).toBeUndefined()
  })

  it('a Done still waiting when the run says it failed does not write afterwards (#2183)', async () => {
    const hist = { state: null, replaceState: () => undefined } as unknown as History
    const id = await createTask({ title: 'Water the plants' })
    await mutate('task', id, { due: { date: '2026-10-23', time: '09:00' }, recurrence: 'every day' })
    const rid = await addReminder(id, { kind: 'absolute', fire_at: 1 })
    const search = `?reminder=${rid}&action=done&at=1`
    let release = () => {}
    const synced = new Promise<void>((r) => { release = r })
    const late = handleShellUrl(() => false, { pathname: '/', search, hash: '' } as Location, hist, () => synced)
    await startBackgroundRun({ ...clock(), search })
    expect(done).toHaveBeenCalledWith('{"added":[],"failed":true}')
    const before = await db.outbox.count()
    release()
    await late
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-10-23')
    expect(await db.outbox.count()).toBe(before)
  })

  it('runs once per page', async () => {
    const c = clock()
    await Promise.all([startBackgroundRun({ ...c, search: '' }), startBackgroundRun({ ...c, search: '' })])
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('calls nothing in a shell that does not list the capability', async () => {
    window.opentodoShell = { bridge: 1, platform: 'android', app: '1.4.0', capabilities: ['reminders'], backgroundDone: done } as unknown as OpenTodoShell
    await startBackgroundRun({ ...clock(), search: '' })
    expect(done).not.toHaveBeenCalled()
  })
})
