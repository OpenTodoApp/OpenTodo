// @vitest-environment happy-dom
// A weak connection is no slower than none (#2296): when the server does not
// answer the first status read, a device that holds an account opens its local
// copy after a short wait instead of the request's 30-second deadline. The answer,
// when it comes, still decides: a signed-out session gets the sign-in screen.
import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flush, render, waitFor } from '../ui/test-utils'

const me = { id: 'u1', email: 'me@example.com', name: 'Me', role: 'owner', createdAt: 1 }
const signedOut = { authenticated: false, user: null, setupRequired: false, signupAllowed: false, version: 'test' }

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
  const dbmod = await import('../lib/db')
  dbmod.useDatabase(`weak-start-${Date.now()}-${Math.random()}`)
  const { setCurrentUserId } = await import('../lib/sharing')
  const { createTask } = await import('../lib/ops')
  await setCurrentUserId(me.id)
  await createTask({ title: 'Buy oat milk' })
  localStorage.setItem('opentodo.user', JSON.stringify(me))
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (String(url).includes('/api/v1/auth/status')) return status()
    return new Response('{}', { status: 404 })
  }))
  const { App } = await import('./App')
  const r = await render(<App />)
  const shows = (text: string) => r.container.textContent?.includes(text) ?? false
  return { r, shows, startSync }
}

/** A status read the network holds: it answers only when `answer` is called. */
function held() {
  let answer: (body: unknown) => void = () => undefined
  const response = new Promise<Response>((resolve) => { answer = (body) => resolve(new Response(JSON.stringify(body), { status: 200 })) })
  return { status: () => response, answer }
}

describe('start on a weak connection', { timeout: 30000 }, () => {
  it('opens the local copy within a few seconds while the status read hangs', async () => {
    const { status } = held()
    const { r, shows } = await openWith(status)
    // Well before the request's own 30-second deadline.
    await waitFor(() => shows('Buy oat milk'), 'the cached task', 5_000)
    await r.unmount()
  })

  it('shows the sign-in screen when the late answer says the session ended', async () => {
    const { status, answer } = held()
    const { r, shows } = await openWith(status)
    await waitFor(() => shows('Buy oat milk'), 'the cached task', 5_000)
    answer(signedOut)
    await waitFor(() => r.container.querySelector('input[type="password"]') !== null, 'the sign-in screen')
    expect(shows('Buy oat milk')).toBe(false)
    expect(localStorage.getItem('opentodo.user')).toBeNull()
    await r.unmount()
  })

  it('never opens the local copy when the server answers in time that the session ended', async () => {
    const { r, shows, startSync } = await openWith(async () => new Response(JSON.stringify(signedOut), { status: 200 }))
    await waitFor(() => r.container.querySelector('input[type="password"]') !== null, 'the sign-in screen')
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- it proves the local copy never opens past the start wait, and no event marks "never"
    await flush(2_500)
    expect(shows('Buy oat milk')).toBe(false)
    expect(r.container.querySelector('input[type="password"]')).not.toBeNull()
    expect(startSync).not.toHaveBeenCalled()
    await r.unmount()
  })
})
