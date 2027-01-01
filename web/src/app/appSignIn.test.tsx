// @vitest-environment happy-dom
// The OpenTodo app's sign-in (OpenSpec change app-sign-in):
// the confirmation names the device and only Confirm asks for a code; the
// signed-in apps are listed with the sessions and can be signed out.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { click, mockFetch, render, waitFor } from '../ui/test-utils'
import { AppSignIn } from './AppSignIn'
import { AppSessions } from './AppSessions'
import { OAuthConsent } from './OAuthConsent'
import { setConsentQuery } from './OAuthConsentHost'
import { useOauthAuthorizeReturn } from './oauthReturn'

afterEach(() => { vi.unstubAllGlobals() })

const query = 'code_challenge=abc&code_challenge_method=S256&state=s1&device=iPhone'
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!

describe('AppSignIn', () => {
  it('names the device and sends the code to the app only on Confirm', async () => {
    const posts: unknown[] = []
    mockFetch((method, path, init) => {
      if (method !== 'POST' || path !== '/api/v1/me/app-sign-in') return undefined
      posts.push(JSON.parse(String(init?.body)))
      return { redirect: 'opentodo://signed-in?code=c&state=s1' }
    })
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    const { unmount } = await render(<AppSignIn query={query} onDone={() => {}} />)
    const dialog = () => document.querySelector<HTMLElement>('[data-testid="app-sign-in"]')
    await waitFor(() => dialog() !== null, 'the confirmation')
    expect(dialog()!.textContent).toContain('Sign in to the OpenTodo app on iPhone?')
    expect(posts).toEqual([])
    await click(button('Sign in'))
    await waitFor(() => assign.mock.calls.length === 1, 'the redirect')
    expect(posts).toEqual([{ query, allow: true }])
    expect(assign).toHaveBeenCalledWith('opentodo://signed-in?code=c&state=s1')
    await unmount()
  })

  it('never opens an address other than the app’s', async () => {
    mockFetch((method, path) => (method === 'POST' && path === '/api/v1/me/app-sign-in' ? { redirect: 'https://evil.example/?code=c' } : undefined))
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    const onDone = vi.fn()
    const { unmount } = await render(<AppSignIn query={query} onDone={onDone} />)
    await click(button('Sign in'))
    await waitFor(() => onDone.mock.calls.length === 1, 'closed')
    expect(assign).not.toHaveBeenCalled()
    await unmount()
  })

  it('is what the consent host shows for the app’s client, and only for it', async () => {
    let mcpReads = 0
    mockFetch((method, path) => {
      if (method === 'GET' && path.startsWith('/api/v1/me/mcp-consent')) mcpReads++
      return undefined
    })
    const { unmount } = await render(<OAuthConsent query={`client_id=opentodo-app&${query}`} onDone={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-testid="app-sign-in"]'), 'the app confirmation')
    expect(mcpReads).toBe(0)
    await unmount()
  })
})

describe('the sign-in return', () => {
  afterEach(() => { sessionStorage.clear(); setConsentQuery(null); vi.restoreAllMocks() })

  /** Opens the app at `address`, signed in or not, and returns where it sent the browser. */
  async function open(address: string, ready = true): Promise<unknown[]> {
    window.history.replaceState(null, '', address)
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, origin: window.location.origin, href: window.location.href, search: window.location.search, assign })
    function Return() { useOauthAuthorizeReturn(ready); return null }
    const { unmount } = await render(<Return />)
    await unmount()
    vi.unstubAllGlobals()
    return assign.mock.calls.map(([to]) => to)
  }
  const appSignIn = `${window.location.origin}/app/sign-in?${query}`
  const authorize = `${window.location.origin}/oauth/authorize?client_id=c1&state=s1`
  const asked = (next: string) => `/?oauth=${encodeURIComponent(next)}`

  it('returns a signed-in browser to this server’s /app/sign-in, and nowhere else', async () => {
    expect(await open(asked(appSignIn))).toEqual([appSignIn])
    expect(window.location.search).toBe('')
    expect(await open(asked('https://evil.example/app/sign-in'))).toEqual([])
    expect(window.location.search).toBe('')
  })

  it('returns after a sign-in that left the page for a provider, once', async () => {
    for (const next of [appSignIn, authorize]) {
      expect(await open(asked(next), false)).toEqual([])
      expect(await open('/')).toEqual([next])
      expect(await open('/')).toEqual([])
    }
  })

  it('keeps the address for ten minutes, no longer', async () => {
    const now = vi.spyOn(Date, 'now')
    for (const [after, followed] of [[10 * 60_000, [appSignIn]], [10 * 60_000 + 1, []]] as const) {
      now.mockReturnValue(1_000_000)
      await open(asked(appSignIn), false)
      now.mockReturnValue(1_000_000 + after)
      expect(await open('/')).toEqual(followed)
    }
  })

  it('keeps and follows only the two addresses of this server', async () => {
    await open(asked('https://evil.example/app/sign-in'), false)
    await open(asked(`${window.location.origin}/api/v1/export`), false)
    expect(sessionStorage.length).toBe(0)
    // What the tab holds is checked again when it is read.
    for (const [address, followed] of [[appSignIn, [appSignIn]], ['https://evil.example/app/sign-in', []]] as const) {
      sessionStorage.setItem('opentodo.oauthReturn', JSON.stringify({ address, at: Date.now() }))
      expect(await open('/')).toEqual(followed)
    }
  })

  it('leaves a confirmation that is already waiting alone', async () => {
    await open(asked(appSignIn), false)
    setConsentQuery(`client_id=opentodo-app&${query}`)
    expect(await open('/')).toEqual([])
    setConsentQuery(null)
    expect(await open('/')).toEqual([])
  })
})

describe('AppSessions', () => {
  it('lists each signed-in app with its last use and signs one out', async () => {
    const now = Date.UTC(2026, 10, 10, 12)
    const revoke = vi.fn(async () => {})
    const load = async () => [
      { id: 'g1', kind: 'app' as const, device: 'iPhone', createdAt: now - 86_400_000, lastUsedAt: now - 60_000 },
      { id: 'g2', kind: 'app' as const, device: '', createdAt: now - 86_400_000, lastUsedAt: now - 3_600_000 },
    ]
    const { unmount } = await render(<AppSessions load={load} revoke={revoke} now={now} />)
    const rows = () => document.querySelector<HTMLElement>('[data-testid="app-sessions"]')
    await waitFor(() => rows() !== null, 'the rows')
    expect(rows()!.textContent).toContain('OpenTodo app · iPhone')
    expect(rows()!.textContent).toContain('Used ')
    await click(document.querySelector<HTMLElement>('[aria-label="Actions for OpenTodo app · iPhone"]')!)
    await waitFor(() => !!button('Sign out'), 'the menu')
    await click(button('Sign out'))
    await waitFor(() => !rows()!.textContent!.includes('iPhone'), 'the row removed')
    expect(revoke).toHaveBeenCalledWith('g1')
    expect(rows()!.textContent).toContain('OpenTodo app')
    await unmount()
  })

  it('shows nothing while no app is signed in', async () => {
    const { unmount } = await render(<AppSessions load={async () => []} />)
    expect(document.querySelector('[data-testid="app-sessions"]')).toBeNull()
    await unmount()
  })
})
