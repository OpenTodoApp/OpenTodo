// @vitest-environment happy-dom
// Delivery on time in the iPhone app (OpenSpec change ios-push-relay, task 4.1): the
// registration goes to the user's server, follows the phone and the owner's relay, and
// is removed when the switch, the sign-out or a lock says so.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applePushView, disableApplePush, enableApplePush, META_APPLE_PUSH, META_APPLE_PUSH_ON, REPORT_AGAIN_MS, RETRY_MS, setApplePushNotify, syncApplePush } from './applePush'
import { db, getMeta, setMeta } from './db'
import { resetModuleState } from './moduleState'
import { unsubscribeOnSignOut } from './push'
import { forgetShellData, type OpenTodoShell } from './shell'
import { publishReminders, scheduledUntil, setShellNotifications } from './shellPublish'
import { setShellTitles } from './shellTitles'

const KINDS = { reminder: true, assigned: false, mentioned: false, unblocked: false, status: false, page: false, routine: false }
const TOKEN = 'ab'.repeat(32), NEXT = 'cd'.repeat(32), DUE = 'A'.repeat(43)
/** Any stored key: the account is unlocked. */
const KEY = 'held'

function phone(over: { background?: boolean } = {}) {
  const p = { token: TOKEN, state: { available: true, authorized: true, registered: false, tokenChanged: false }, error: '', registers: 0, renews: 0, forgets: 0 }
  window.opentodoShell = {
    bridge: 1, platform: 'ios', app: '1.34.0', capabilities: ['reminders', 'apple-push', over.background ? 'background' : 'links'],
    scheduleReminders: async () => 'granted' as const,
    applePushRegister: async () => {
      p.registers++
      if (p.error) return JSON.stringify({ error: p.error })
      p.state.registered = true
      return JSON.stringify({ token: p.token, environment: 'production', dueToken: DUE })
    },
    applePushRenew: async () => { p.renews++; p.state.tokenChanged = false; return JSON.stringify({ token: p.token, environment: 'production' }) },
    applePushState: async () => JSON.stringify(p.state),
    applePushForget: () => { p.forgets++; p.state.registered = false },
  } as OpenTodoShell
  return p
}

function server() {
  const s = { relay: true, offline: false, renew: false, status: 0, kinds: false, rows: new Set<string>(), n: 0, posted: [] as Record<string, unknown>[], reports: [] as { id: string; cursor: number; until: number }[], deleted: [] as string[] }
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const fail = (status: number, code: string) => json(status, { error: { code, message: code } })
  vi.stubGlobal('fetch', (async (input: string, init?: RequestInit) => {
    const { pathname } = new URL(input, 'http://test.invalid'), method = init?.method ?? 'GET'
    if (s.offline) throw new TypeError('Failed to fetch')
    if (pathname === '/api/v1/settings/push/apple-relay') return json(200, { enabled: s.relay, url: 'https://push.open-todo.app', urlFixedBy: null })
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {}
    const id = pathname.split('/')[5] ?? ''
    if (method === 'DELETE') { s.deleted.push(id); s.rows.delete(id); return new Response(null, { status: 204 }) }
    if (!s.relay) return fail(403, 'relay-off')
    if (method === 'POST' && pathname === '/api/v1/push/apple') {
      if (s.status) return fail(s.status, 'failed')
      if (!body.dueToken && !s.rows.size) return fail(404, 'not_found')
      s.posted.push(body)
      s.rows.clear()
      s.rows.add(`r${++s.n}`)
      return json(201, { registration: { id: `r${s.n}`, ...(s.kinds ? { notify: { ...KINDS } } : {}) } })
    }
    if (method === 'PUT' && pathname.endsWith('/notify')) {
      if (!s.rows.has(id)) return fail(404, 'not_found')
      return json(200, { registration: { id, notify: body } })
    }
    if (method === 'PUT') {
      if (!s.rows.has(id)) return fail(404, 'not_found')
      s.reports.push({ id, ...(body as { cursor: number; until: number }) })
      const renew = s.renew
      s.renew = false
      return json(200, { renew })
    }
    throw new Error(`unexpected request ${method} ${pathname}`)
  }) as typeof fetch)
  return s
}

const row = () => getMeta<{ id: string; stale?: true } | null>(META_APPLE_PUSH, null)
const on = () => getMeta<boolean>(META_APPLE_PUSH_ON, false)

beforeEach(async () => { await db.delete(); await db.open(); resetModuleState() })
afterEach(() => { vi.unstubAllGlobals(); delete window.opentodoShell })

describe('delivery on time through the relay', () => {
  it('registers with the server, keeps no copy of the due token, and reports the schedule', async () => {
    const p = phone(), s = server()
    await syncApplePush({ cursor: 7, until: 100 })
    expect(p.registers).toBe(0)
    expect(await enableApplePush()).toEqual({ ok: true })
    expect(s.posted).toMatchObject([{ token: TOKEN, environment: 'production', dueToken: DUE }])
    expect(s.reports).toEqual([{ id: 'r1', cursor: 7, until: 100 }])
    expect(JSON.stringify(await db.meta.toArray())).not.toMatch(new RegExp(`${DUE}|${TOKEN}`))
  })

  it('stays off with the reason, and leaves no due token, when it fails', async () => {
    const p = phone(), s = server()
    p.error = 'denied'
    expect(await enableApplePush()).toEqual({ ok: false, reason: 'denied' })
    p.error = ''
    for (const [status, reason] of [[502, 'relay-unreachable'], [429, 'busy'], [400, 'failed']] as const) {
      s.status = status
      expect(await enableApplePush()).toEqual({ ok: false, reason })
    }
    s.offline = true
    expect(await enableApplePush()).toEqual({ ok: false, reason: 'offline' })
    expect(p.forgets).toBe(4)
    expect(await on()).toBe(false)
    expect(await row()).toBeNull()
  })

  it('repeats a report only for a new cursor or after an hour', async () => {
    phone()
    const s = server()
    await enableApplePush()
    await syncApplePush({ cursor: 1, until: 100 }, 1000)
    await syncApplePush({ cursor: 1, until: 200 }, 2000)
    await syncApplePush({ cursor: 2, until: 300 }, 3000)
    await syncApplePush({ cursor: 2, until: 400 }, 3000 + REPORT_AGAIN_MS)
    expect(s.reports.map((r) => r.until)).toEqual([100, 300, 400])
    // A schedule that reaches less far is said at once: more reminders than iOS has room for.
    await syncApplePush({ cursor: 2, until: 50 }, 4000 + REPORT_AGAIN_MS)
    expect(s.reports.at(-1)?.until).toBe(50)
  })

  it('renews without the due token when the server asks or Apple gave a new address', async () => {
    const p = phone(), s = server()
    await enableApplePush()
    s.renew = true
    await syncApplePush({ cursor: 1, until: 100 })
    expect(s.posted).toHaveLength(2)
    expect(s.posted[1]).not.toHaveProperty('dueToken')
    p.token = NEXT
    p.state.tokenChanged = true
    s.status = 502
    await syncApplePush({ cursor: 2, until: 100 })
    expect((await row())?.stale).toBe(true)
    // The shell says a change once; what the server did not get is sent again.
    s.status = 0
    const later = Date.now() + RETRY_MS + 1000
    await syncApplePush({ cursor: 3, until: 100 }, later)
    expect(s.posted.at(-1)).toMatchObject({ token: NEXT })
    expect((await row())?.stale).toBeUndefined()
    expect(p.registers).toBe(1)
  })

  it('waits longer after every failure, though each change publishes the schedule again', async () => {
    const p = phone(), s = server()
    await enableApplePush()
    s.rows.clear()
    s.status = 502
    const t0 = Date.now()
    for (let i = 0; i < 20; i++) await syncApplePush({ cursor: i, until: 100 }, t0 + i * 500)
    expect(p.registers).toBe(2)
    await syncApplePush({ cursor: 30, until: 100 }, t0 + RETRY_MS + 1000)
    expect(p.registers).toBe(3)
    await syncApplePush({ cursor: 31, until: 100 }, t0 + 2 * RETRY_MS + 2000)
    expect(p.registers).toBe(3)
    s.status = 0
    await syncApplePush({ cursor: 32, until: 100 }, t0 + 3 * RETRY_MS + 3000)
    expect(p.registers).toBe(4)
    expect(s.reports.at(-1)?.cursor).toBe(32)
  })

  it('writes nothing when a renewal that is already due fails again', async () => {
    const p = phone(), s = server()
    await enableApplePush()
    p.state.tokenChanged = true
    s.status = 502
    const t0 = Date.now()
    await syncApplePush({ cursor: 1, until: 100 }, t0)
    const put = vi.spyOn(db.meta, 'put'), del = vi.spyOn(db.meta, 'delete')
    await syncApplePush({ cursor: 1, until: 100 }, t0 + RETRY_MS + 1000)
    expect(p.renews).toBe(2)
    expect(put).not.toHaveBeenCalled()
    expect(del).not.toHaveBeenCalled()
  })

  it('drops a due token nobody here knows of, and every token with the data on the device', async () => {
    const p = phone()
    server()
    p.state.registered = true
    await syncApplePush()
    await syncApplePush()
    expect(p.forgets).toBe(1)
    await enableApplePush()
    forgetShellData()
    expect(p.forgets).toBe(2)
  })

  it('registers anew when the server lost the row, but not in a background run', async () => {
    phone()
    const s = server()
    await enableApplePush()
    s.rows.clear()
    const p = phone({ background: true })
    p.state.registered = true
    await syncApplePush({ cursor: 1, until: 100 })
    expect(p.registers).toBe(0)
    const seen = phone()
    await syncApplePush({ cursor: 1, until: 100 })
    expect(seen.registers).toBe(1)
    expect(s.reports).toEqual([{ id: 'r2', cursor: 1, until: 100 }])
  })

  it('removes the registration when turned off, at sign-out and with the notifications', async () => {
    const p = phone(), s = server()
    for (const [i, end] of [disableApplePush, unsubscribeOnSignOut, () => setShellNotifications(false)].entries()) {
      await setShellNotifications(true)
      await enableApplePush()
      await end()
      expect(s.deleted).toHaveLength(i + 1)
      expect(p.state.registered).toBe(false)
      expect(await on()).toBe(false)
    }
  })

  it('gives a locked account no registration, and one again when it is unlocked', async () => {
    const p = phone(), s = server()
    await enableApplePush()
    // By what is stored: a phone that starts locked registers nothing before the state is loaded.
    await setMeta('e2ee.enabled', true)
    await syncApplePush()
    expect(s.deleted).toEqual(['r1'])
    expect(await on()).toBe(true)
    await syncApplePush()
    expect(p.registers).toBe(1)
    await setMeta('e2ee.key', KEY)
    await syncApplePush({ cursor: 1, until: 100 })
    expect(p.registers).toBe(2)
  })

  it('follows "Include task titles"', async () => {
    const p = phone(), s = server()
    await enableApplePush()
    expect(s.posted[0]).toMatchObject({ includeContent: true })
    await setShellTitles({ encrypted: false, on: false })
    await vi.waitFor(() => expect(s.posted).toHaveLength(2))
    expect(s.posted[1]).toMatchObject({ includeContent: false })
    expect(p.renews).toBe(1)
  })

  it('never tells the server an encrypted account\'s own titles switch (encrypted-reminder-titles)', async () => {
    const p = phone(), s = server()
    await setMeta('e2ee.enabled', true)
    await setMeta('e2ee.key', KEY)
    // Off here and on there: what is posted is "Include task titles", whatever the other one says.
    await setMeta('push:includeContent', false)
    await setShellTitles({ encrypted: true, on: true })
    await enableApplePush()
    expect(s.posted).toHaveLength(1)
    expect(s.posted[0]).toMatchObject({ includeContent: false })
    for (const on of [false, true]) {
      await setShellTitles({ encrypted: true, on })
      await syncApplePush({ cursor: 1, until: 100 })
    }
    expect(s.posted).toHaveLength(1)
    expect(p.renews).toBe(0)
  })

  it('reports with every hand-over of the schedule', async () => {
    phone()
    const s = server()
    await enableApplePush()
    await setMeta('cursor', 12)
    await publishReminders(1000)
    await vi.waitFor(() => expect(s.reports).toEqual([{ id: 'r1', cursor: 12, until: 1000 + 7 * 86_400_000 }]))
  })

  it('reaches only to the first reminder iOS has no room for', () => {
    const list = Array.from({ length: 65 }, (_, i) => ({ id: `r${i}`, taskId: 't', fireAt: 1000 + i }))
    expect(scheduledUntil(list, 0)).toBe(1063)
    expect(scheduledUntil(list.slice(0, 64), 0)).toBe(7 * 86_400_000)
  })

  it('is offered only in the iPhone app and while the owner allows it', async () => {
    const s = server()
    expect(await applePushView()).toEqual({ offered: false, enabled: false })
    phone()
    expect(await applePushView()).toEqual({ offered: true, enabled: false })
    s.relay = false
    expect(await applePushView()).toEqual({ offered: false, enabled: false })
    await setMeta(META_APPLE_PUSH_ON, true)
    s.offline = true
    expect(await applePushView()).toEqual({ offered: true, enabled: true })
  })

  it('shows and sets the kinds of notice this iPhone gets, from a server that keeps them', async () => {
    phone()
    const s = server()
    expect(await enableApplePush()).toEqual({ ok: true })
    expect(await applePushView()).toEqual({ offered: true, enabled: true })
    await disableApplePush()
    s.kinds = true
    expect(await enableApplePush()).toEqual({ ok: true })
    expect(await applePushView()).toEqual({ offered: true, enabled: true, notify: KINDS })
    await setApplePushNotify({ ...KINDS, assigned: true })
    expect((await applePushView()).notify).toEqual({ ...KINDS, assigned: true })
  })
})
