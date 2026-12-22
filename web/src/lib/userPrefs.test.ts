import { beforeEach, describe, expect, it } from 'vitest'
import { SHIPPED } from '../locales'
import { db, useDatabase } from './db'
import { applyOps, resetDeviceId } from './ops'
import { DAY_STARTS, hideStartChecklist, othersTasksShown, readDayStart, readLanguage, readUserPrefs, setOthersTasksShown, setUnlinkedMentions, setUserPref, startChecklistHidden, unlinkedMentionsOn } from './userPrefs'

let n = 0
beforeEach(() => {
  useDatabase(`userprefs-${Date.now()}-${n++}`)
  resetDeviceId()
})

describe('user_prefs (date-time-preferences D1)', () => {
  it('a missing row and unknown values read as system, without rewriting the row', async () => {
    expect(readUserPrefs(undefined)).toEqual({ date_format: 'system', time_format: 'system', week_start: 'system' })
    await applyOps([{ id: 'r1', entity: 'user_prefs', entityId: 'me', field: 'date_format', value: 'dd.mm.yyyy-future', ts: 10, device: 'newer' }])
    const row = await db.userPrefs.get('me')
    expect(row?.date_format).toBe('dd.mm.yyyy-future')
    expect(readUserPrefs(row).date_format).toBe('system')
  })

  it('applies a remote op and reads it back', async () => {
    await applyOps([
      { id: 'r1', entity: 'user_prefs', entityId: 'me', field: 'time_format', value: '24h', ts: 10, device: 'laptop' },
      { id: 'r2', entity: 'user_prefs', entityId: 'me', field: 'week_start', value: 'sun', ts: 11, device: 'laptop' },
    ])
    expect(readUserPrefs(await db.userPrefs.get('me'))).toEqual({ date_format: 'system', time_format: '24h', week_start: 'sun' })
  })

  it('a local change applies at once and waits in the outbox for the next sync', async () => {
    await setUserPref('date_format', 'iso')
    expect(readUserPrefs(await db.userPrefs.get('me')).date_format).toBe('iso')
    const queued = (await db.outbox.toArray()).map(({ entity, entityId, field, value }) => ({ entity, entityId, field, value }))
    expect(queued).toEqual([{ entity: 'user_prefs', entityId: 'me', field: 'date_format', value: 'iso' }])
  })

  it('a later remote write wins by last-writer-wins', async () => {
    await setUserPref('date_format', 'day-month')
    const clock = (await db.userPrefs.get('me'))!._clock.date_format
    await applyOps([{ id: 'x', entity: 'user_prefs', entityId: 'me', field: 'date_format', value: 'month-day', ts: clock.ts + 1, device: 'phone' }])
    expect((await db.userPrefs.get('me'))?.date_format).toBe('month-day')
    await applyOps([{ id: 'y', entity: 'user_prefs', entityId: 'me', field: 'date_format', value: 'iso', ts: clock.ts - 1, device: 'old' }])
    expect((await db.userPrefs.get('me'))?.date_format).toBe('month-day')
  })
})

describe('language (app-localization D1)', () => {
  it('a shipped code reads back; a missing row or an unknown code reads as system and the row keeps it', async () => {
    expect(readLanguage(undefined)).toBe('system')
    await applyOps([{ id: 'l1', entity: 'user_prefs', entityId: 'me', field: 'language', value: 'de', ts: 10, device: 'laptop' }])
    expect(readLanguage(await db.userPrefs.get('me'))).toBe('de')
    await applyOps([{ id: 'l2', entity: 'user_prefs', entityId: 'me', field: 'language', value: 'qaa', ts: 11, device: 'newer' }])
    const row = await db.userPrefs.get('me')
    expect(row?.language).toBe('qaa')
    expect(readLanguage(row)).toBe('system')
  })

  it('every shipped language reads back, so a language added to SHIPPED cannot be dropped by the preference list', async () => {
    let ts = 10
    for (const code of SHIPPED.map((l) => l.code)) {
      await applyOps([{ id: `s-${code}`, entity: 'user_prefs', entityId: 'me', field: 'language', value: code, ts: ts++, device: 'laptop' }])
      expect(readLanguage(await db.userPrefs.get('me'))).toBe(code)
    }
  })

  it('a change made offline applies at once and waits in the outbox', async () => {
    await setUserPref('language', 'it')
    expect(readLanguage(await db.userPrefs.get('me'))).toBe('it')
    const queued = (await db.outbox.toArray()).map(({ entity, entityId, field, value }) => ({ entity, entityId, field, value }))
    expect(queued).toEqual([{ entity: 'user_prefs', entityId: 'me', field: 'language', value: 'it' }])
  })
})

describe('day start (day-boundary D1)', () => {
  it('reads HH:MM up to 06:00 as minutes; anything else as midnight', () => {
    const cases: [unknown, number][] = [
      [undefined, 0], ['', 0], ['00:00', 0], ['04:00', 240], ['03:30', 210], ['06:00', 360],
      ['06:01', 0], ['09:00', 0], ['4am', 0], ['4:00', 0], ['03:60', 0], [240, 0],
    ]
    for (const [value, minutes] of cases) expect(readDayStart(value === undefined ? undefined : { day_start: value as string })).toBe(minutes)
    expect(readDayStart(null)).toBe(0)
    expect(DAY_STARTS).toEqual(['00:00', '01:00', '02:00', '03:00', '04:00', '05:00', '06:00'])
  })

  it('a change goes through the op log; an out-of-range value from elsewhere is kept as stored', async () => {
    await setUserPref('day_start', '04:00')
    expect(readDayStart(await db.userPrefs.get('me'))).toBe(240)
    expect((await db.outbox.toArray()).filter((o) => o.entity === 'user_prefs').map((o) => [o.field, o.value])).toEqual([['day_start', '04:00']])
    await applyOps([{ id: 'r9', entity: 'user_prefs', entityId: 'me', field: 'day_start', value: '09:00', ts: Date.now() + 60_000, device: 'newer' }])
    const row = await db.userPrefs.get('me')
    expect(row?.day_start).toBe('09:00')
    expect(readDayStart(row)).toBe(0)
  })
})

describe('start_checklist (moments-and-onboarding D5)', () => {
  it('hiding writes one op to the outbox; an unknown value reads as shown; a remote hide arrives by sync', async () => {
    expect(startChecklistHidden(undefined)).toBe(false)
    await hideStartChecklist()
    expect(startChecklistHidden(await db.userPrefs.get('me'))).toBe(true)
    const queued = (await db.outbox.toArray()).map(({ entity, field, value }) => ({ entity, field, value }))
    expect(queued).toEqual([{ entity: 'user_prefs', field: 'start_checklist', value: 'hidden' }])
    useDatabase(`userprefs-second-${n++}`)
    resetDeviceId()
    await applyOps([{ id: 'h', entity: 'user_prefs', entityId: 'me', field: 'start_checklist', value: 'shown-later', ts: 5, device: 'newer' }])
    expect(startChecklistHidden(await db.userPrefs.get('me'))).toBe(false)
    await applyOps([{ id: 'h2', entity: 'user_prefs', entityId: 'me', field: 'start_checklist', value: 'hidden', ts: 6, device: 'laptop' }])
    expect(startChecklistHidden(await db.userPrefs.get('me'))).toBe(true)
  })
})

describe('today_assignees (others-tasks-toggle D1)', () => {
  it('only "all" shows them; empty, the old "mine" and unknown values read as hidden', () => {
    expect(othersTasksShown(undefined)).toBe(false)
    for (const v of ['', 'mine', 'everyone']) expect(othersTasksShown({ today_assignees: v })).toBe(false)
    expect(othersTasksShown({ today_assignees: 'all' })).toBe(true)
  })

  it('showing and hiding again each write one op; a later remote choice wins', async () => {
    await setOthersTasksShown(true)
    expect(othersTasksShown(await db.userPrefs.get('me'))).toBe(true)
    await setOthersTasksShown(false)
    const queued = (await db.outbox.toArray()).map(({ field, value }) => ({ field, value }))
    expect(queued).toEqual([{ field: 'today_assignees', value: 'all' }, { field: 'today_assignees', value: 'mine' }])
    const clock = (await db.userPrefs.get('me'))!._clock.today_assignees
    await applyOps([{ id: 'p', entity: 'user_prefs', entityId: 'me', field: 'today_assignees', value: 'all', ts: clock.ts + 1, device: 'phone' }])
    expect(othersTasksShown(await db.userPrefs.get('me'))).toBe(true)
  })
})

describe('unlinked_mentions (issue #2246; off by default)', () => {
  it('only "on" shows mentions; empty, "off" and unknown values read as hidden and are kept', () => {
    expect(unlinkedMentionsOn(undefined)).toBe(false)
    expect(unlinkedMentionsOn({})).toBe(false)
    for (const v of ['', 'off', 'newer']) expect(unlinkedMentionsOn({ unlinked_mentions: v })).toBe(false)
    expect(unlinkedMentionsOn({ unlinked_mentions: 'on' })).toBe(true)
  })

  it('turning on and off writes one op each; a later remote choice wins', async () => {
    await setUnlinkedMentions(true)
    expect(unlinkedMentionsOn(await db.userPrefs.get('me'))).toBe(true)
    await setUnlinkedMentions(false)
    const queued = (await db.outbox.toArray()).map(({ field, value }) => ({ field, value }))
    expect(queued).toEqual([{ field: 'unlinked_mentions', value: 'on' }, { field: 'unlinked_mentions', value: 'off' }])
    const clock = (await db.userPrefs.get('me'))!._clock.unlinked_mentions
    await applyOps([{ id: 'u', entity: 'user_prefs', entityId: 'me', field: 'unlinked_mentions', value: 'on', ts: clock.ts + 1, device: 'phone' }])
    expect(unlinkedMentionsOn(await db.userPrefs.get('me'))).toBe(true)
  })
})
