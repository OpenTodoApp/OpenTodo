// @vitest-environment happy-dom
// A weak connection is no slower than none (#2296): when the server does not
// answer the first status read, a device that holds an account opens its local
// copy after a short wait instead of the request's 30-second deadline. Sync waits
// for the server's answer or a failure, and the answer still decides whose data
// stays: a signed-out session gets the sign-in screen, a revoked device is wiped,
// another account's session clears the copy and syncs that account.
import 'fake-indexeddb/auto'
import { createHmac } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { click, flush, render, waitFor } from '../ui/test-utils'

const me = { id: 'u1', email: 'me@example.com', name: 'Me', role: 'owner', createdAt: 1 }
const other = { id: 'u2', email: 'other@example.com', name: 'Other', role: 'member', createdAt: 2 }
const base = { setupRequired: false, signupAllowed: false, version: 'test' }
const signedOut = { ...base, authenticated: false, user: null }
const signedIn = (user: typeof me) => ({ ...base, authenticated: true, user })
const KEY = 'k3y-of-this-session_0123456789abcdefghijklmnopq'
const REVOKED = 'This device was signed out and its data was removed.'

afterEach(() => {
  vi.restoreAllMocks()
  vi.doUnmock('../lib/sync')
  vi.doUnmock('../lib/relay')
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
  history.pushState(null, '', '/')
})

/** Opens the app on a device that holds `me`'s copy, with the status read answered by `status`. */
async function openWith(status: () => Promise<Response>, opts: {
  android?: boolean; background?: boolean; owner?: string | null; restricted?: boolean; locked?: boolean; path?: string
} = {}) {
  vi.resetModules()
  const startSync = vi.fn()
  const startRelay = vi.fn()
  vi.doMock('../lib/relay', async (orig) => ({ ...(await orig<typeof import('../lib/relay')>()), startRelay }))
  vi.doMock('../lib/sync', async (orig) => ({ ...(await orig<typeof import('../lib/sync')>()), startSync, stopSync: vi.fn() }))
  history.pushState(null, '', opts.path ?? '/inbox')
  if (opts.android) vi.stubGlobal('opentodoShell', { bridge: 1, platform: 'android', app: '1.31.0', capabilities: opts.background ? ['background'] : ['links'] })
  // useDatabase reassigns the module's `db`: read it through the namespace, live.
  const dbmod = await import('../lib/db')
  dbmod.useDatabase(`weak-start-${Date.now()}-${Math.random()}`)
  const { setCurrentUserId } = await import('../lib/sharing')
  const { createTask } = await import('../lib/ops')
  if (opts.owner !== null) await setCurrentUserId(opts.owner ?? me.id)
  await createTask({ title: 'Buy oat milk' })
  if (opts.locked) await dbmod.setMeta('e2ee.enabled', true)
  if (opts.restricted) localStorage.setItem('opentodo.mfa', JSON.stringify({ restricted: true }))
  await dbmod.setMeta('wipeKey', KEY)
  localStorage.setItem('opentodo.user', JSON.stringify(me))
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (String(url).includes('/api/v1/auth/status')) return status()
    if (String(url).includes('/api/v1/auth/logout')) return new Response(null, { status: 204 })
    return new Response('{}', { status: 404 })
  }))
  const { App } = await import('./App')
  const preload = vi.spyOn(await import('./Shell'), 'preloadPhoneLink')
  const r = await render(<App />)
  const shows = (text: string) => r.container.textContent?.includes(text) ?? false
  const signInShown = () => r.container.querySelector('input[type="password"]') !== null
  return { r, shows, signInShown, startSync, startRelay, dbmod, preload }
}

/** A status read the network holds: it answers (or fails) only when told to. */
function held() {
  let answer: (body: unknown) => void = () => undefined
  let fail: () => void = () => undefined
  const response = new Promise<Response>((resolve, reject) => {
    answer = (body) => resolve(new Response(JSON.stringify(body), { status: 200 }))
    fail = () => reject(new TypeError('Failed to fetch'))
  })
  return { status: () => response, answer, fail }
}

describe('returning to the Android app', { timeout: 30000 }, () => {
  it('opens the matching account without the browser wait and syncs once on confirmation', async () => {
    const { status, answer } = held()
    const { r, shows, startSync, startRelay } = await openWith(status, { android: true })
    await waitFor(() => shows('Buy oat milk'), 'the local task before the browser fallback', 1_500)
    expect(startSync).not.toHaveBeenCalled()
    expect(startRelay).not.toHaveBeenCalled()
    answer(signedIn(me))
    await waitFor(() => startSync.mock.calls.length > 0, 'sync started')
    expect(startSync).toHaveBeenCalledTimes(1)
    expect(startRelay).toHaveBeenCalledTimes(1)
    expect(shows('Buy oat milk')).toBe(true)
    await r.unmount()
  })

  it.each(['same account', 'offline', 'signed out'])('holds manual sync until status resolves as %s', async (outcome) => {
    const { status, answer, fail } = held()
    const { r, shows, signInShown, startSync } = await openWith(status, { android: true })
    const { syncNow } = await import('../lib/sync')
    const exchange = vi.spyOn((await import('../lib/api')).api, 'sync')
    try {
      await waitFor(() => shows('Buy oat milk'), 'the local task')
      await syncNow()
      expect(exchange).not.toHaveBeenCalled()

      if (outcome === 'offline') fail()
      else answer(outcome === 'signed out' ? signedOut : signedIn(me))
      if (outcome === 'signed out') await waitFor(signInShown, 'signed out')
      else await waitFor(() => startSync.mock.calls.length > 0, 'account usable')
      await syncNow()
      expect(exchange).toHaveBeenCalledTimes(outcome === 'signed out' ? 0 : 1)
    } finally {
      await r.unmount()
    }
  })

  it.each(['profile', 'owner', 'restriction'])('does not confirm a changed %s on a network failure', async (changed) => {
    const { status, fail } = held()
    const { r, shows, startSync, startRelay, dbmod } = await openWith(status, { android: true })
    await waitFor(() => shows('Buy oat milk'), 'the local task')
    if (changed === 'profile') localStorage.removeItem('opentodo.user')
    if (changed === 'owner') await dbmod.setMeta('userId', other.id)
    if (changed === 'restriction') localStorage.setItem('opentodo.mfa', JSON.stringify({ restricted: true }))
    fail()
    await waitFor(() => !shows('Buy oat milk') || startSync.mock.calls.length > 0, 'offline account check')
    expect(startSync).not.toHaveBeenCalled()
    expect(startRelay).not.toHaveBeenCalled()
    expect(shows('Buy oat milk')).toBe(false)
    await r.unmount()
  })

  it('keeps the encrypted copy behind the unlock screen', async () => {
    const { status } = held()
    const { r, shows, startSync, preload } = await openWith(status, { android: true, locked: true, path: '/task/t1' })
    await waitFor(() => shows('Unlock your tasks'), 'the local unlock screen', 1_500)
    expect(shows('Buy oat milk')).toBe(false)
    expect(startSync).not.toHaveBeenCalled()
    expect(preload).not.toHaveBeenCalled()
    await r.unmount()
  })

  it.each([
    { owner: other.id }, { owner: null }, { restricted: true }, { background: true }, { path: '/?reminder=r1&action=done' },
  ])('does not open early with %o', async (options) => {
    const { status, answer } = held()
    const { r, shows, signInShown, startSync } = await openWith(status, { android: true, ...options })
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- no event marks a local start that must not happen
    await flush(300)
    expect(shows('Buy oat milk')).toBe(false)
    expect(startSync).not.toHaveBeenCalled()
    answer(signedOut)
    await waitFor(signInShown, 'the sign-in screen')
    await r.unmount()
  })

  it('yields to a late enrolment requirement before syncing', async () => {
    const { status, answer } = held()
    const { r, shows, startSync, startRelay } = await openWith(status, { android: true })
    await waitFor(() => shows('Buy oat milk'), 'the local task')
    answer({ ...signedIn(me), mfa: { restricted: true } })
    await waitFor(() => !!r.container.querySelector('[data-testid="enrolment-gate"]'), 'enrolment required')
    expect(shows('Buy oat milk')).toBe(false)
    expect(startSync).not.toHaveBeenCalled()
    expect(startRelay).not.toHaveBeenCalled()
    await r.unmount()
  })

  it('never confirms the previous copy when applying another account fails', async () => {
    const first = held(), retry = held()
    const status = vi.fn().mockImplementationOnce(first.status).mockImplementationOnce(retry.status)
      .mockImplementation(async () => new Response(JSON.stringify(signedOut)))
    const { r, shows, startSync, startRelay, signInShown } = await openWith(status, { android: true })
    await waitFor(() => shows('Buy oat milk'), 'the local task')
    const clear = vi.spyOn(await import('./signOut'), 'clearIfDifferentAccount').mockRejectedValueOnce(new Error('cannot clear storage'))
    try {
      first.answer(signedIn(other))
      await waitFor(() => !shows('Buy oat milk') || startSync.mock.calls.length > 0, 'account change handled')
      expect(startSync).not.toHaveBeenCalled()
      expect(startRelay).not.toHaveBeenCalled()
      expect(shows('Buy oat milk')).toBe(false)
      await waitFor(() => shows('Retry'), 'retry available')
      const exchange = vi.spyOn((await import('../lib/api')).api, 'sync')
      await (await import('../lib/sync')).syncNow()
      expect(exchange).not.toHaveBeenCalled()
      await click(r.container.querySelector('button')!)
      retry.fail()
      await waitFor(() => status.mock.calls.length === 2, 'retry sent')
      await flush()
      expect(startSync).not.toHaveBeenCalled()
      expect(shows('Buy oat milk')).toBe(false)
      await click(r.container.querySelector('button')!)
      await waitFor(signInShown, 'retry with a real answer')
      expect(startSync).not.toHaveBeenCalled()
    } finally {
      clear.mockRestore()
      await r.unmount()
    }
  })

  it('ignores a late account answer after a new status read signs out', async () => {
    const first = held(), latest = held()
    const { r, shows, signInShown, startSync, dbmod } = await openWith(vi.fn().mockImplementationOnce(first.status).mockImplementation(latest.status), { android: true })
    await waitFor(() => shows('Buy oat milk'), 'the local task')
    const { ACCOUNT_CHANGED_EVENT } = await import('./accountChanged')
    window.dispatchEvent(new Event(ACCOUNT_CHANGED_EVENT))
    latest.answer(signedOut)
    await waitFor(signInShown, 'the sign-in screen')
    first.answer(signedIn(other))
    await flush()
    expect(await dbmod.db.tasks.count()).toBe(1)
    expect(signInShown()).toBe(true)
    expect(startSync).not.toHaveBeenCalled()
    await r.unmount()
  })

  it.each(['sign-out', 'failure'])('supersedes a pending profile change on a later %s', async (outcome) => {
    const first = held(), latest = held()
    const { r, shows, signInShown, startSync, startRelay } = await openWith(vi.fn().mockImplementationOnce(first.status).mockImplementation(latest.status), { android: true })
    await waitFor(() => shows('Buy oat milk'), 'the local task')
    let finish!: (cleared: boolean) => void
    const blocked = new Promise<boolean>((resolve) => { finish = resolve })
    const clear = vi.spyOn(await import('./signOut'), 'clearIfDifferentAccount').mockReturnValueOnce(blocked)
    try {
      first.answer(signedIn(other))
      await waitFor(() => clear.mock.calls.length === 1, 'applying the answer')
      const { ACCOUNT_CHANGED_EVENT } = await import('./accountChanged')
      window.dispatchEvent(new Event(ACCOUNT_CHANGED_EVENT))
      if (outcome === 'sign-out') latest.answer(signedOut)
      else latest.fail()
      await waitFor(() => signInShown() || shows('Retry') || startSync.mock.calls.length > 0, 'later answer handled')
      finish(true)
      await flush()
      expect(startSync).not.toHaveBeenCalled()
      expect(startRelay).not.toHaveBeenCalled()
      expect(outcome === 'sign-out' ? signInShown() : shows('Retry')).toBe(true)
      expect(localStorage.getItem('opentodo.user')).not.toBe(JSON.stringify(other))
    } finally {
      finish(true)
      clear.mockRestore()
      await r.unmount()
    }
  })

  it('honours a signed-out answer even when it races the local checks', async () => {
    const { r, shows, signInShown, startSync } = await openWith(async () => new Response(JSON.stringify(signedOut)), { android: true })
    await waitFor(signInShown, 'the sign-in screen')
    expect(shows('Buy oat milk')).toBe(false)
    expect(startSync).not.toHaveBeenCalled()
    await r.unmount()
  })
})

describe('start on a weak connection', { timeout: 30000 }, () => {
  it('opens the local copy within a few seconds while the status read hangs, without syncing', async () => {
    const { status } = held()
    const { r, shows, startSync } = await openWith(status)
    // Well before the request's own 30-second deadline.
    await waitFor(() => shows('Buy oat milk'), 'the cached task', 5_000)
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- it proves sync does not start while unanswered, and no event marks "not"
    await flush(500)
    expect(startSync).not.toHaveBeenCalled()
    await r.unmount()
  })

  it('keeps the list and starts sync once when the late answer is the same account', async () => {
    const { status, answer } = held()
    const { r, shows, startSync, dbmod } = await openWith(status)
    await waitFor(() => shows('Buy oat milk'), 'the cached task', 5_000)
    expect(startSync).not.toHaveBeenCalled()
    answer(signedIn(me))
    await waitFor(() => startSync.mock.calls.length > 0, 'sync started')
    expect(startSync).toHaveBeenCalledTimes(1)
    expect(shows('Buy oat milk')).toBe(true)
    expect(await dbmod.db.tasks.count()).toBe(1)
    await r.unmount()
  })

  it.each([false, true])('clears the copy and syncs the other account when the late answer is another account (Android %s)', async (android) => {
    const { status, answer } = held()
    const { r, shows, startSync, dbmod } = await openWith(status, { android })
    await waitFor(() => shows('Buy oat milk'), 'the cached task', 5_000)
    answer(signedIn(other))
    await waitFor(() => startSync.mock.calls.length > 0, 'sync started for the other account')
    expect(await dbmod.db.tasks.count()).toBe(0)
    expect((await dbmod.db.meta.get('userId'))?.value).toBe(other.id)
    await waitFor(() => !shows('Buy oat milk'), 'the list cleared')
    expect(JSON.parse(localStorage.getItem('opentodo.user') ?? 'null')?.id).toBe(other.id)
    await r.unmount()
  })

  it.each([false, true])('shows the sign-in screen when the late answer says the session ended (Android %s)', async (android) => {
    const { status, answer } = held()
    const { r, shows, signInShown, startSync } = await openWith(status, { android })
    await waitFor(() => shows('Buy oat milk'), 'the cached task', 5_000)
    answer(signedOut)
    await waitFor(signInShown, 'the sign-in screen')
    expect(shows('Buy oat milk')).toBe(false)
    expect(localStorage.getItem('opentodo.user')).toBeNull()
    expect(startSync).not.toHaveBeenCalled()
    await r.unmount()
  })

  it.each([false, true])('wipes the device when the late answer proves it was revoked (Android %s)', async (android) => {
    const { status, answer } = held()
    const { r, shows, startSync, dbmod } = await openWith(status, { android })
    await waitFor(() => shows('Buy oat milk'), 'the cached task', 5_000)
    const proof = createHmac('sha256', KEY).update('opentodo device revoked v1').digest('base64url')
    answer({ ...signedOut, revoked: { proof } })
    await waitFor(() => shows(REVOKED), 'the revoked notice')
    await waitFor(async () => (await dbmod.db.tasks.count()) === 0, 'local copy wiped')
    expect(startSync).not.toHaveBeenCalled()
    await r.unmount()
  })

  it.each([false, true])('keeps the open copy and starts sync when the request fails after it opened (Android %s)', async (android) => {
    const { status, fail } = held()
    const { r, shows, startSync } = await openWith(status, { android })
    await waitFor(() => shows('Buy oat milk'), 'the cached task', 5_000)
    fail()
    await waitFor(() => startSync.mock.calls.length > 0, 'sync started as offline')
    expect(shows('Buy oat milk')).toBe(true)
    await r.unmount()
  })

  // The server sends a browser without a session to /?oauth=<address>. Following it from
  // the local copy alone would only lead back here, over and over.
  it.each(['hangs', 'fails'])('returns to a sign-in address only once the server confirms the session, not while the status read %s', async (outcome) => {
    const address = `${location.origin}/app/sign-in?state=s1`
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined)
    const first = held()
    let later: unknown = signedOut
    const status = vi.fn().mockImplementationOnce(first.status).mockImplementation(async () => new Response(JSON.stringify(later)))
    const { r, shows, signInShown, startSync } = await openWith(status, { path: `/inbox?oauth=${encodeURIComponent(address)}` })
    if (outcome === 'fails') first.fail()
    await waitFor(() => shows('Buy oat milk'), 'the cached task', 5_000)
    if (outcome === 'fails') await waitFor(() => startSync.mock.calls.length > 0, 'opened as offline')
    expect(assign).not.toHaveBeenCalled()

    const { ACCOUNT_CHANGED_EVENT } = await import('./accountChanged')
    window.dispatchEvent(new Event(ACCOUNT_CHANGED_EVENT))
    await waitFor(signInShown, 'the sign-in screen')
    expect(assign).not.toHaveBeenCalled()

    later = signedIn(me)
    window.dispatchEvent(new Event(ACCOUNT_CHANGED_EVENT))
    await waitFor(() => assign.mock.calls.length > 0, 'the return')
    expect(assign.mock.calls).toEqual([[address]])
    await r.unmount()
  })

  it('never opens the local copy when the server answers in time that the session ended', async () => {
    const { r, shows, signInShown, startSync } = await openWith(async () => new Response(JSON.stringify(signedOut), { status: 200 }))
    await waitFor(signInShown, 'the sign-in screen')
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- it proves the local copy never opens past the start wait, and no event marks "never"
    await flush(2_500)
    expect(shows('Buy oat milk')).toBe(false)
    expect(signInShown()).toBe(true)
    expect(startSync).not.toHaveBeenCalled()
    await r.unmount()
  })
})
