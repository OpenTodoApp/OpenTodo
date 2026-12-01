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
import { flush, render, waitFor } from '../ui/test-utils'

const me = { id: 'u1', email: 'me@example.com', name: 'Me', role: 'owner', createdAt: 1 }
const other = { id: 'u2', email: 'other@example.com', name: 'Other', role: 'member', createdAt: 2 }
const base = { setupRequired: false, signupAllowed: false, version: 'test' }
const signedOut = { ...base, authenticated: false, user: null }
const signedIn = (user: typeof me) => ({ ...base, authenticated: true, user })
const KEY = 'k3y-of-this-session_0123456789abcdefghijklmnopq'
const REVOKED = 'This device was signed out and its data was removed.'

afterEach(() => {
  vi.doUnmock('../lib/sync')
  vi.unstubAllGlobals()
  localStorage.clear()
  history.pushState(null, '', '/')
})

/** Opens the app on a device that holds `me`'s copy, with the status read answered by `status`. */
async function openWith(status: () => Promise<Response>) {
  vi.resetModules()
  const startSync = vi.fn()
  vi.doMock('../lib/sync', async (orig) => ({ ...(await orig<typeof import('../lib/sync')>()), startSync, stopSync: vi.fn() }))
  history.pushState(null, '', '/inbox')
  // useDatabase reassigns the module's `db`: read it through the namespace, live.
  const dbmod = await import('../lib/db')
  dbmod.useDatabase(`weak-start-${Date.now()}-${Math.random()}`)
  const { setCurrentUserId } = await import('../lib/sharing')
  const { createTask } = await import('../lib/ops')
  await setCurrentUserId(me.id)
  await createTask({ title: 'Buy oat milk' })
  await dbmod.setMeta('wipeKey', KEY)
  localStorage.setItem('opentodo.user', JSON.stringify(me))
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (String(url).includes('/api/v1/auth/status')) return status()
    if (String(url).includes('/api/v1/auth/logout')) return new Response(null, { status: 204 })
    return new Response('{}', { status: 404 })
  }))
  const { App } = await import('./App')
  const r = await render(<App />)
  const shows = (text: string) => r.container.textContent?.includes(text) ?? false
  const signInShown = () => r.container.querySelector('input[type="password"]') !== null
  return { r, shows, signInShown, startSync, dbmod }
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

  it('clears the copy and syncs the other account when the late answer is another account', async () => {
    const { status, answer } = held()
    const { r, shows, startSync, dbmod } = await openWith(status)
    await waitFor(() => shows('Buy oat milk'), 'the cached task', 5_000)
    answer(signedIn(other))
    await waitFor(() => startSync.mock.calls.length > 0, 'sync started for the other account')
    expect(await dbmod.db.tasks.count()).toBe(0)
    expect((await dbmod.db.meta.get('userId'))?.value).toBe(other.id)
    await waitFor(() => !shows('Buy oat milk'), 'the list cleared')
    expect(JSON.parse(localStorage.getItem('opentodo.user') ?? 'null')?.id).toBe(other.id)
    await r.unmount()
  })

  it('shows the sign-in screen when the late answer says the session ended', async () => {
    const { status, answer } = held()
    const { r, shows, signInShown, startSync } = await openWith(status)
    await waitFor(() => shows('Buy oat milk'), 'the cached task', 5_000)
    answer(signedOut)
    await waitFor(signInShown, 'the sign-in screen')
    expect(shows('Buy oat milk')).toBe(false)
    expect(localStorage.getItem('opentodo.user')).toBeNull()
    expect(startSync).not.toHaveBeenCalled()
    await r.unmount()
  })

  it('wipes the device when the late answer proves it was revoked', async () => {
    const { status, answer } = held()
    const { r, shows, startSync, dbmod } = await openWith(status)
    await waitFor(() => shows('Buy oat milk'), 'the cached task', 5_000)
    const proof = createHmac('sha256', KEY).update('opentodo device revoked v1').digest('base64url')
    answer({ ...signedOut, revoked: { proof } })
    await waitFor(() => shows(REVOKED), 'the revoked notice')
    await waitFor(async () => (await dbmod.db.tasks.count()) === 0, 'local copy wiped')
    expect(startSync).not.toHaveBeenCalled()
    await r.unmount()
  })

  it('keeps the open copy and starts sync when the request fails after it opened', async () => {
    const { status, fail } = held()
    const { r, shows, startSync } = await openWith(status)
    await waitFor(() => shows('Buy oat milk'), 'the cached task', 5_000)
    fail()
    await waitFor(() => startSync.mock.calls.length > 0, 'sync started as offline')
    expect(shows('Buy oat milk')).toBe(true)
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
