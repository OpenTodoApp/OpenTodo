// @vitest-environment happy-dom
// sso-reauth-resume (issue #2223): "Confirm with SSO" leaves the page. The
// provider sends the browser back to the Settings page the action started on
// with ?reauthenticated=1, and the action resumes there: the token is created
// without starting again. Only the action's name and the person's choices are
// remembered, once, for this tab; the server still checks the fresh sign-in.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { click, flush, render, type as typeText, waitFor } from '../ui/test-utils'
import { ReauthHost, ssoReauthUrl } from './ReauthDialog'
import { TokensSection } from './TokensSection'
import { resumable, rememberForResume, returnPage, takeResume } from './reauthResume'

vi.mock('../lib/online', () => ({ useOnline: () => true }))

const TOKENS = '/settings/integrations/tokens'
const KEY = 'opentodo:reauth-resume'
let calls: { route: string; body?: unknown }[]
let fresh: boolean

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(() => {
  calls = []
  fresh = false
  sessionStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const route = `${init.method ?? 'GET'} ${new URL(url, 'http://test.invalid').pathname}`
    calls.push({ route, body: init.body ? JSON.parse(String(init.body)) : undefined })
    switch (route) {
      case 'GET /api/v1/auth/status':
        return json(200, { oidc: { enabled: true, displayName: 'Home SSO', ssoOnly: false } })
      case 'GET /api/v1/tokens':
        return json(200, { tokens: [] })
      case 'POST /api/v1/tokens':
        return fresh
          ? json(201, { token: { id: 't1', name: 'laptop CLI', scope: 'read', createdAt: 1, lastUsedAt: null }, secret: 'otk_resumed' })
          : json(403, { error: { code: 'reauth_required', message: 'confirm your password or a code to continue' } })
    }
    throw new Error(`unexpected request ${route}`)
  }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

const tokenPosts = () => calls.filter((c) => c.route === 'POST /api/v1/tokens')
const button = (root: ParentNode, text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === text)!

describe('Confirm with SSO from Settings → API tokens', () => {
  it('comes back to the tokens page and creates the token without starting again', async () => {
    history.replaceState(null, '', TOKENS)
    const r = await render(<><ReauthHost /><TokensSection /></>)
    await waitFor(() => !!button(r.container, 'New token'), 'new token button')
    await click(button(r.container, 'New token'))
    await flush()
    await typeText(document.querySelector<HTMLInputElement>('input[aria-label="Token name"]')!, 'laptop CLI')
    await click(document.querySelector<HTMLInputElement>('input[value="read"]')!)
    await click(button(document, 'Create token'))
    await waitFor(() => !!document.querySelector('[data-testid="reauth-dialog"] a'), 'provider link')

    const link = document.querySelector<HTMLAnchorElement>('[data-testid="reauth-dialog"] a')!
    expect(link.getAttribute('href')).toBe('/api/v1/auth/oidc/start?mode=link&return=%2Fsettings%2Fintegrations%2Ftokens')
    const stay = (e: Event) => e.preventDefault()
    document.addEventListener('click', stay, true)
    await click(link)
    document.removeEventListener('click', stay, true)
    // Only the action and the person's choices; never a password, code or secret.
    expect(JSON.parse(sessionStorage.getItem(KEY)!)).toMatchObject({ action: 'api-token', page: TOKENS, input: { name: 'laptop CLI', scope: 'read', only: null } })
    expect(Object.keys(JSON.parse(sessionStorage.getItem(KEY)!)).sort()).toEqual(['action', 'at', 'input', 'page'])
    await click(button(document, 'Cancel'))
    await r.unmount()
    expect(tokenPosts()).toHaveLength(1)

    // The provider re-authenticated the session and sent the browser back.
    fresh = true
    history.replaceState(null, '', `${TOKENS}?reauthenticated=1`)
    const back = await render(<><ReauthHost /><TokensSection /></>)
    await waitFor(() => document.body.textContent?.includes('otk_resumed') ?? false, 'the new token')
    expect(tokenPosts()).toHaveLength(2)
    expect(tokenPosts()[1].body).toEqual({ name: 'laptop CLI', scope: 'read' })
    expect(location.search).toBe('')
    expect(sessionStorage.getItem(KEY)).toBeNull()
    await back.unmount()

    // Taken once: a reload creates nothing.
    const lists = calls.filter((c) => c.route === 'GET /api/v1/tokens').length
    const again = await render(<TokensSection />)
    await waitFor(() => calls.filter((c) => c.route === 'GET /api/v1/tokens').length > lists, 'the token list')
    expect(tokenPosts()).toHaveLength(2)
    await again.unmount()
  })
})

describe('takeResume', () => {
  async function remember(page: string, action = 'api-token') {
    history.replaceState(null, '', page)
    let release!: () => void
    const running = resumable(action, { name: 'n' }, () => new Promise<void>((r) => { release = r }))
    rememberForResume()
    release()
    await running
  }

  it('resumes only after the provider came back to the same page, within the flow limit', async () => {
    await remember(TOKENS)
    history.replaceState(null, '', TOKENS)
    expect(takeResume('api-token')).toBeNull()
    expect(sessionStorage.getItem(KEY)).toBeNull()

    await remember(TOKENS)
    history.replaceState(null, '', '/settings/integrations/mcp?reauthenticated=1')
    expect(takeResume('api-token')).toBeNull()

    await remember(TOKENS)
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60_000)
    history.replaceState(null, '', `${TOKENS}?reauthenticated=1`)
    expect(takeResume('api-token')).toBeNull()
    vi.restoreAllMocks()

    await remember(TOKENS)
    history.replaceState(null, '', `${TOKENS}?reauthenticated=1`)
    expect(takeResume('assistant-token')).toBeNull()
    expect(takeResume('api-token')).toEqual({ name: 'n' })
    expect(takeResume('api-token')).toBeNull()
  })

  it('remembers nothing outside a resumable action, and forgets an older one', async () => {
    await remember(TOKENS)
    rememberForResume()
    expect(sessionStorage.getItem(KEY)).toBeNull()
  })

  it('asks the provider to return only to a Settings page', () => {
    expect(ssoReauthUrl('/settings/integrations/tokens')).toBe('/api/v1/auth/oidc/start?mode=link&return=%2Fsettings%2Fintegrations%2Ftokens')
    for (const page of ['/', '/today', '//evil.example', 'https://evil.example/settings/x', '/settings', '/settings/a/b/c', '/settings/Account']) {
      expect(ssoReauthUrl(returnPage(page))).toBe('/api/v1/auth/oidc/start?mode=link')
    }
  })
})
