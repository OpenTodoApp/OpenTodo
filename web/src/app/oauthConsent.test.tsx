// @vitest-environment happy-dom
// The OAuth consent screen (OpenSpec change mcp-oauth, design D5): it names the
// app and what it may do, and only Allow asks the server for a code.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { click, mockFetch, render, waitFor } from '../ui/test-utils'
import { OAuthConsent, OAuthConsentView } from './OAuthConsent'
import { api } from '../lib/api'
import { setConsentQuery, takeConsentQuery, useConsentPending } from './OAuthConsentHost'

afterEach(() => { vi.unstubAllGlobals(); setConsentQuery(null) })

const dialog = () => document.querySelector<HTMLElement>('[data-testid="oauth-consent"]')
const query = 'client_id=c1&redirect_uri=https%3A%2F%2Foauth-redirect.googleusercontent.com%2Fr%2Fx&response_type=code'

function serve(scope: 'read' | 'agent', posts: unknown[], redirect = 'https://oauth-redirect.googleusercontent.com/r/x?code=abc') {
  mockFetch((method, path, init) => {
    if (path !== '/api/v1/me/mcp-consent') return undefined
    if (method === 'POST') {
      posts.push(JSON.parse(String(init?.body)))
      return { redirect }
    }
    return { client: { id: 'c1', name: 'Gemini', dynamic: true }, scope, redirectHost: 'oauth-redirect.googleusercontent.com' }
  })
}

describe('OAuthConsent', () => {
  it('names the app, what it may do and where the answer goes', async () => {
    serve('agent', [])
    await render(<OAuthConsent query={query} onDone={() => {}} />)
    await waitFor(() => dialog() !== null, 'the consent dialog')
    const text = dialog()!.textContent ?? ''
    expect(text).toContain('Connect Gemini to your account?')
    expect(text).toContain('create and change them')
    expect(text).toContain('registered itself')
    expect(text).toContain('oauth-redirect.googleusercontent.com')
  })

  it('names a self-registered app after its platform and only quotes the name it chose (oauth-self-registered-consent)', async () => {
    const info = { client: { id: 'c1', name: 'Gemini', dynamic: true, claimedName: 'OpenTodo Official Backup' }, scope: 'read' as const, redirectHost: 'oauth-redirect.googleusercontent.com' }
    await render(<OAuthConsentView info={info} busy={false} onAllow={() => {}} onDeny={() => {}} />)
    const text = dialog()!.textContent ?? ''
    expect(text).toContain('Connect Gemini to your account?')
    expect(text).toContain('registered itself with your server as “OpenTodo Official Backup”')
    expect(text.match(/OpenTodo Official Backup/g)).toHaveLength(1)
    expect(text).toContain('Only allow this if you started connecting Gemini yourself just now.')
  })

  it('asks for a code only when the person presses Allow', async () => {
    const posts: unknown[] = []
    serve('read', posts)
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    await render(<OAuthConsent query={query} onDone={() => {}} />)
    await waitFor(() => dialog() !== null, 'the consent dialog')
    expect(posts).toEqual([])
    await click(dialog()!.querySelector('[data-oauth-allow]')!)
    await waitFor(() => assign.mock.calls.length === 1, 'the redirect')
    expect(posts).toEqual([{ query, allow: true }])
    expect(assign).toHaveBeenCalledWith('https://oauth-redirect.googleusercontent.com/r/x?code=abc')
  })

  async function answerWith(redirect: string, button: 'allow' | 'deny') {
    serve('read', [], redirect)
    const assign = vi.fn()
    const onDone = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    await render(<OAuthConsent query={query} onDone={onDone} />)
    await waitFor(() => dialog() !== null, 'the consent dialog')
    await click(dialog()!.querySelector(`[data-oauth-${button}]`)!)
    await waitFor(() => assign.mock.calls.length + onDone.mock.calls.length > 0, 'the answer')
    return { assign, onDone }
  }

  it.each([
    ['allow', 'http://127.0.0.1:54321/callback?code=abc&state=s'],
    ['allow', 'http://[::1]:54321/callback?code=abc&state=s'],
    ['allow', 'http://127.0.0.1/callback?code=abc'],
    ['allow', 'http://127.0.0.1:54321?code=abc'],
    ['deny', 'http://127.0.0.1:54321/callback?error=access_denied&state=s'],
  ] as const)('returns to an app on this computer after %s: %s (mcp-oauth-loopback-redirects)', async (button, redirect) => {
    const { assign, onDone } = await answerWith(redirect, button)
    expect(assign.mock.calls).toEqual([[redirect]])
    expect(onDone).not.toHaveBeenCalled()
  })

  it.each([
    'http://127.0.0.1.evil.example/callback?code=abc',
    'http://127.0.0.1@evil.example/callback?code=abc',
    'http://127.0.0.1:80@evil.example/callback?code=abc',
    'http://user@127.0.0.1:54321/callback?code=abc',
    'http://localhost:54321/callback?code=abc',
    'http://127.0.0.2:54321/callback?code=abc',
    'http://127.1:54321/callback?code=abc',
    'http://2130706433:54321/callback?code=abc',
    'http://[::2]:54321/callback?code=abc',
    'http://192.168.1.10:54321/callback?code=abc',
    'http://127.0.0.1:54321/callback?code=abc#x',
    'http://127.0.0.1:54321\\callback?code=abc',
    'http://evil.example/?http://127.0.0.1',
    'javascript:alert(1)',
    '//127.0.0.1/callback',
    '',
  ])('does not follow any other address: %s', async (redirect) => {
    const { assign, onDone } = await answerWith(redirect, 'allow')
    expect(assign).not.toHaveBeenCalled()
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('offers the workspaces when there are two or more, and Allow needs one chosen (token-workspaces D5)', async () => {
    const info = { client: { id: 'c1', name: 'Gemini', dynamic: true }, scope: 'agent' as const, redirectHost: 'x' }
    const two = [{ id: 'w-home', name: 'Home' }, { id: 'w-work', name: 'Work' }]
    const one = await render(<OAuthConsentView info={info} busy={false} workspaces={[two[0]]} onAllow={() => {}} onDeny={() => {}} />)
    expect(document.querySelector('[data-token-workspace-choice]')).toBeNull()
    await one.unmount()
    const none = await render(<OAuthConsentView info={info} busy={false} workspaces={two} only={[]} onAllow={() => {}} onDeny={() => {}} />)
    expect(document.querySelector('[data-token-workspace-choice]')).not.toBeNull()
    expect(document.querySelector<HTMLButtonElement>('[data-oauth-allow]')!.disabled).toBe(true)
    await none.unmount()
    await render(<OAuthConsentView info={info} busy={false} workspaces={two} only={['w-work']} onAllow={() => {}} onDeny={() => {}} />)
    expect(document.querySelector<HTMLButtonElement>('[data-oauth-allow]')!.disabled).toBe(false)
  })

  it('sends the chosen workspaces with Allow', async () => {
    const posts: unknown[] = []
    serve('agent', posts)
    await api.answerMcpConsent(query, true, ['w-work'])
    expect(posts).toEqual([{ query, allow: true, workspaces: ['w-work'] }])
  })

  it('takes the request out of the address once', () => {
    window.history.replaceState(null, '', `/?oauth_consent=${encodeURIComponent(query)}`)
    expect(takeConsentQuery()).toBe(query)
    expect(window.location.search).toBe('')
    expect(takeConsentQuery()).toBeNull()
  })

  it('tells the shell while a request waits, so the first-run dialogs stay behind it', async () => {
    function Waiting() {
      return <p data-waiting={String(useConsentPending())} />
    }
    const waiting = () => document.querySelector('[data-waiting]')?.getAttribute('data-waiting')
    await render(<Waiting />)
    expect(waiting()).toBe('false')
    setConsentQuery(query)
    await waitFor(() => waiting() === 'true', 'the pending request')
    setConsentQuery(null)
    await waitFor(() => waiting() === 'false', 'the answered request')
  })
})
