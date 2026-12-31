// @vitest-environment happy-dom
// Signing in a device (OpenSpec change device-sign-in, D7): the confirmation puts
// the code first and only Approve grants anything, never more than the device asked
// for; the way back to /device after a sign-in; the devices in the sessions list.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setReauthHandler } from '../lib/api'
import { stillMine, type DeviceRequest } from '../lib/deviceSignIn'
import { click, render, type, waitFor } from '../ui/test-utils'
import { AppSessions, deviceAccess } from './AppSessions'
import { DeviceSignIn, DeviceSignInView, type DeviceSignInViewProps } from './DeviceSignIn'
import { OAuthConsent } from './OAuthConsent'
import { setConsentQuery } from './OAuthConsentHost'
import { keepReturn, keptReturn, useOauthAuthorizeReturn } from './oauthReturn'

afterEach(() => {
  vi.unstubAllGlobals()
  setConsentQuery(null)
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
})

const HOME = { id: 'w1', name: 'Home' }
const GARAGE = { id: 'w2', name: 'Garage' }
const kitchen: DeviceRequest = { code: 'WDJB-MJHT', device: 'Kitchen', scope: 'full' }
const refusal = (status: number, code: string) => new Response(JSON.stringify({ error: { code, message: code } }), { status, headers: { 'Content-Type': 'application/json' } })

/** Answers the three routes: `found` by code, and `approve` for each approval in turn (default 204). Returns the requests. */
function serve(found: Record<string, DeviceRequest>, approve: Response[] = [], cancel?: Response) {
  const sent: { path: string; body: Record<string, unknown> }[] = []
  const fallback = globalThis.fetch
  vi.stubGlobal('fetch', (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), 'http://test.invalid').pathname
    if (!path.startsWith('/api/v1/me/device-sign-in')) return fallback(input, init)
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>
    sent.push({ path: path.replace('/api/v1/me/device-sign-in', ''), body })
    if (path.endsWith('/lookup')) {
      const request = found[String(body.code)]
      return request ? new Response(JSON.stringify(request), { status: 200, headers: { 'Content-Type': 'application/json' } }) : refusal(404, 'not_found')
    }
    if (path.endsWith('/cancel')) return cancel ?? new Response(null, { status: 204 })
    return approve.shift() ?? new Response(null, { status: 204 })
  }) as typeof fetch)
  return sent
}

const dialog = () => document.querySelector<HTMLElement>('[data-testid="device-sign-in"]')
const entry = () => document.querySelector<HTMLElement>('[data-testid="device-code-entry"]')
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)
const box = (id: string) => document.querySelector<HTMLElement>(`input[data-device-workspace="${id}"], [data-device-workspace="${id}"] input`)!
const scanned = 'client_id=opentodo-device&code=WDJB-MJHT'

describe('DeviceSignIn', () => {
  it('shows the scanned code first and large, asks to compare it, and grants nothing by itself', async () => {
    const sent = serve({ 'WDJB-MJHT': kitchen })
    const onDone = vi.fn()
    const { unmount } = await render(<OAuthConsent query={scanned} onDone={onDone} />)
    await waitFor(() => dialog() !== null, 'the confirmation')
    const text = dialog()!.textContent!
    expect(text).toContain('Does the device show this code?')
    expect(text.indexOf('WDJB-MJHT')).toBeLessThan(text.indexOf('Kitchen'))
    expect(text).toContain('Named by the device')
    expect(text).toContain('See and change everything in your account and sign out your other apps, devices and API tokens, but not your password or passkeys')
    expect(text).toContain('Only approve a device you are signing in now and have in front of you.')
    expect(sent.map((s) => s.path)).toEqual(['/lookup'])
    await click(button('Approve')!)
    await waitFor(() => onDone.mock.calls.length === 1, 'closed')
    expect(sent.at(-1)).toEqual({ path: '', body: { code: 'WDJB-MJHT', scope: 'full' } })
    await unmount()
  })

  it('asks for the code without one in the link, and again after a wrong one', async () => {
    const sent = serve({ 'wdjb mjht': kitchen })
    const { unmount } = await render(<DeviceSignIn query="client_id=opentodo-device" onDone={() => {}} />)
    expect(sent).toEqual([])
    const input = () => entry()!.querySelector('input')!
    await type(input(), 'BBBB-BBBB')
    await click(button('Continue')!)
    await waitFor(() => entry()!.textContent!.includes('No sign-in is waiting for this code.'), 'the error')
    await type(input(), 'wdjb mjht')
    await click(button('Continue')!)
    await waitFor(() => dialog() !== null, 'the confirmation')
    expect(dialog()!.querySelector('[data-device-code]')!.textContent).toBe('WDJB-MJHT')
    await unmount()
  })

  it('offers to type the code when the scanned one is no longer waiting', async () => {
    serve({})
    const { unmount } = await render(<DeviceSignIn query={scanned} onDone={() => {}} />)
    await waitFor(() => entry() !== null, 'the code page')
    expect(entry()!.querySelector('input')!.value).toBe('WDJB-MJHT')
    expect(entry()!.textContent).toContain('No sign-in is waiting for this code.')
    await unmount()
  })

  it('lets the person give less than the device asked for: only seeing, only some workspaces', async () => {
    const sent = serve({ 'WDJB-MJHT': { ...kitchen, workspaces: [HOME, GARAGE] } })
    const onDone = vi.fn()
    const { unmount } = await render(<DeviceSignIn query={scanned} onDone={onDone} />)
    await waitFor(() => dialog() !== null, 'the confirmation')
    expect(dialog()!.textContent).toContain('See and change everything in these workspaces')
    await click(box('w1'))
    await click(box('w2'))
    expect(button('Approve')!.disabled).toBe(true)
    await click(box('w2'))
    await click(dialog()!.querySelector('input[data-device-scope="read"]')!)
    await click(button('Approve')!)
    await waitFor(() => onDone.mock.calls.length === 1, 'closed')
    expect(sent.at(-1)!.body).toEqual({ code: 'WDJB-MJHT', scope: 'read', workspaces: ['w2'] })
    await unmount()
  })

  it('offers only Cancel when none of the requested workspaces is the person’s, and names none', async () => {
    const sent = serve({ 'WDJB-MJHT': { ...kitchen, workspaces: [] } })
    const { unmount } = await render(<DeviceSignIn query={scanned} onDone={() => {}} />)
    await waitFor(() => dialog() !== null, 'the confirmation')
    expect(dialog()!.textContent).toContain('This device asks for a workspace you are not in')
    expect(dialog()!.textContent).not.toContain('Does the device show this code?')
    expect(button('Approve')).toBeUndefined()
    await click(button('Cancel')!)
    await waitFor(() => sent.length === 2, 'the refusal')
    expect(sent[1]).toEqual({ path: '/cancel', body: { code: 'WDJB-MJHT' } })
    await unmount()
  })

  it('asks for the password when the session is not recent, then approves; closing the prompt keeps the device waiting', async () => {
    const sent = serve({ 'WDJB-MJHT': kitchen }, [refusal(403, 'reauth_required'), refusal(403, 'reauth_required')])
    const answers = [false, true]
    const drop = setReauthHandler(async () => answers.shift()!)
    const onDone = vi.fn()
    const { unmount } = await render(<DeviceSignIn query={scanned} onDone={onDone} />)
    await waitFor(() => dialog() !== null, 'the confirmation')
    await click(button('Approve')!)
    await waitFor(() => answers.length === 1 && !button('Approve')!.disabled, 'the prompt closed')
    expect(dialog()!.querySelector('[role="alert"]')).toBeNull()
    expect(onDone).not.toHaveBeenCalled()
    await click(button('Approve')!)
    await waitFor(() => onDone.mock.calls.length === 1, 'approved')
    expect(sent.filter((s) => s.path === '')).toHaveLength(3)
    drop()
    await unmount()
  })

  it('goes back to the code when the sign-in ended meanwhile, and says what else went wrong', async () => {
    serve({ 'WDJB-MJHT': kitchen }, [refusal(429, 'rate_limited'), refusal(404, 'not_found')])
    const { unmount } = await render(<DeviceSignIn query={scanned} onDone={() => {}} />)
    await waitFor(() => dialog() !== null, 'the confirmation')
    await click(button('Approve')!)
    await waitFor(() => !!dialog()!.querySelector('[role="alert"]'), 'the error')
    await click(button('Approve')!)
    await waitFor(() => entry() !== null, 'the code page')
    expect(entry()!.textContent).toContain('No sign-in is waiting for this code.')
    await unmount()
  })

  it('closes on Cancel, also when the sign-in is already gone', async () => {
    const sent = serve({ 'WDJB-MJHT': kitchen }, [], refusal(404, 'not_found'))
    const onDone = vi.fn()
    const { unmount } = await render(<DeviceSignIn query={scanned} onDone={onDone} />)
    await waitFor(() => dialog() !== null, 'the confirmation')
    await click(button('Cancel')!)
    await waitFor(() => onDone.mock.calls.length === 1, 'closed')
    expect(sent.at(-1)!.path).toBe('/cancel')
    await unmount()
  })
})

describe('DeviceSignInView', () => {
  const view = (props: Partial<DeviceSignInViewProps>) => render(
    <DeviceSignInView request={kitchen} scope="full" onScope={() => {}} only={null} onOnly={() => {}} busy={false} onApprove={() => {}} onCancel={() => {}} {...props} />,
  )

  it('describes what a device that only asked to see reaches', async () => {
    const { unmount } = await view({ request: { ...kitchen, scope: 'read' }, scope: 'read' })
    expect(dialog()!.textContent).toContain('It can see everything in your account.')
    expect(dialog()!.querySelector('[role="radiogroup"]')).toBeNull()
    await unmount()
    const limited = await view({ request: { ...kitchen, scope: 'read', workspaces: [HOME] }, scope: 'read', only: ['w1'] })
    expect(dialog()!.textContent).toContain('It can see everything in these workspaces.')
    expect(dialog()!.textContent).toContain('Home')
    await limited.unmount()
  })

  it('says that a device without a name is unnamed, not that the device said so', async () => {
    const { unmount } = await view({ request: { ...kitchen, device: '' } })
    expect(dialog()!.textContent).toContain('Unnamed device')
    expect(dialog()!.textContent).not.toContain('Named by the device')
    await unmount()
  })

  it('says that a device cannot read an encrypted account', async () => {
    const { unmount } = await view({ encrypted: true })
    expect(dialog()!.textContent).toContain('The device can’t read the content')
    await unmount()
  })

  it('offers the person’s workspaces when the device named none', async () => {
    const onOnly = vi.fn()
    const { unmount } = await view({ workspaces: [HOME, GARAGE], onOnly })
    await click(document.querySelector('input[data-token-workspaces="only"]')!)
    expect(onOnly).toHaveBeenCalledWith([])
    await unmount()
  })
})

describe('an answer that goes wrong', () => {
  const both: DeviceRequest = { ...kitchen, workspaces: [HOME, GARAGE] }
  const open = async (props: { onDone?: () => void } = {}) => {
    const rendered = await render(<DeviceSignIn query={scanned} onDone={props.onDone ?? (() => {})} />)
    await waitFor(() => dialog() !== null, 'the confirmation')
    return rendered
  }
  /** A prompt that stays open until `leave`, as when the page goes to a provider. */
  const openPrompt = () => {
    let close = () => {}
    const drop = setReauthHandler(() => new Promise((resolve) => { close = () => resolve(false) }))
    return { leave: () => { close(); drop() } }
  }
  const radio = (value: string) => dialog()!.querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`)!
  const checked = (id: string) => (box(id) as HTMLInputElement).checked

  it('comes back from a provider with what the person had taken away, never with more than the device asks for', async () => {
    serve({ 'WDJB-MJHT': both }, [refusal(403, 'reauth_required')])
    const prompt = openPrompt()
    const left = await open()
    await click(radio('read'))
    await click(box('w2'))
    await click(button('Approve')!)
    await waitFor(() => keptReturn() !== null, 'the prompt')
    const kept = { ...sessionStorage } as Record<string, string>
    // The provider's page replaces this one; the tab comes back with its storage.
    await left.unmount()
    prompt.leave()
    await waitFor(() => keptReturn() === null, 'the old page is done')
    for (const [key, value] of Object.entries(kept)) sessionStorage.setItem(key, value)
    const back = await open()
    expect(radio('read').checked).toBe(true)
    expect([checked('w1'), checked('w2')]).toEqual([true, false])
    await back.unmount()
    // Only once, and only for the same device.
    const again = await open()
    expect(radio('full').checked).toBe(true)
    expect([checked('w1'), checked('w2')]).toEqual([true, true])
    await again.unmount()
    // A kept choice cannot widen a request that asks for less.
    for (const [key, value] of Object.entries(kept)) sessionStorage.setItem(key, value.replace('"read"', '"full"'))
    serve({ 'WDJB-MJHT': { ...kitchen, scope: 'read', workspaces: [GARAGE] } })
    const narrower = await open()
    expect(dialog()!.textContent).toContain('It can see everything in these workspaces.')
    expect(checked('w2')).toBe(false)
    await narrower.unmount()
  })

  it('says that the device may be signed in when the answer to an approval was lost', async () => {
    for (const next of ['Cancel', 'Approve']) {
      const onDone = vi.fn()
      serve({ 'WDJB-MJHT': kitchen }, [new Response('gateway', { status: 502 }), refusal(404, 'not_found')], refusal(404, 'not_found'))
      const { unmount } = await open({ onDone })
      await click(button('Approve')!)
      await waitFor(() => !!dialog()!.querySelector('[role="alert"]'), 'the error')
      await click(button(next)!)
      await waitFor(() => !!button('Close'), `${next}: the notice`)
      expect(dialog()!.textContent).toContain('may be signed in already')
      expect(button('Approve')).toBeUndefined()
      expect(onDone).not.toHaveBeenCalled()
      await click(button('Close')!)
      expect(onDone).toHaveBeenCalledTimes(1)
      await unmount()
    }
  })

  it('lets the person close it when the refusal fails, and says nothing is approved', async () => {
    const onDone = vi.fn()
    serve({ 'WDJB-MJHT': kitchen }, [], refusal(429, 'rate_limited'))
    const { unmount } = await open({ onDone })
    await click(button('Cancel')!)
    await waitFor(() => !!button('Close'), 'the notice')
    expect(dialog()!.textContent).toContain('Nothing is approved')
    await click(button('Close')!)
    expect(onDone).toHaveBeenCalledTimes(1)
    await unmount()
  })

  it('shows no error of an earlier code on the next one', async () => {
    serve({ 'WDJB-MJHT': kitchen, BCDFGHJK: { ...kitchen, code: 'BCDF-GHJK' } }, [refusal(404, 'not_found')])
    const { unmount } = await open()
    await click(button('Approve')!)
    await waitFor(() => entry() !== null, 'the code page')
    await type(entry()!.querySelector('input')!, 'BCDFGHJK')
    await click(button('Continue')!)
    await waitFor(() => dialog() !== null, 'the next confirmation')
    expect(dialog()!.textContent).toContain('BCDF-GHJK')
    expect(dialog()!.querySelector('[role="alert"]')).toBeNull()
    await unmount()
  })

  it('holds the choices while an answer is on its way', async () => {
    serve({ 'WDJB-MJHT': both }, [refusal(403, 'reauth_required')])
    const prompt = openPrompt()
    const { unmount } = await open()
    const choices = () => radio('read').closest('fieldset')!
    expect([choices().disabled, choices().contains(box('w1'))]).toEqual([false, true])
    await click(button('Approve')!)
    await waitFor(() => button('Approve')!.disabled, 'busy')
    expect(choices().disabled).toBe(true)
    prompt.leave()
    await unmount()
  })

  it('sends a failed refusal again, as the device keeps waiting', async () => {
    const onDone = vi.fn()
    serve({ 'WDJB-MJHT': kitchen }, [], refusal(429, 'rate_limited'))
    const { unmount } = await open({ onDone })
    await click(button('Cancel')!)
    await waitFor(() => !!button('Try again'), 'the notice')
    serve({ 'WDJB-MJHT': kitchen })
    await click(button('Try again')!)
    await waitFor(() => onDone.mock.calls.length === 1, 'the refusal')
    await unmount()
  })

  it('leaves out a chosen workspace the person is no longer in', async () => {
    const chosen = { request: kitchen, scope: 'full' as const, onScope: () => {}, busy: false, onApprove: () => {}, onCancel: () => {} }
    // One workspace is left: the choice stays on screen, or "these workspaces" would name none.
    const { unmount } = await render(<DeviceSignInView {...chosen} workspaces={[HOME]} only={['w1']} onOnly={() => {}} />)
    expect(dialog()!.querySelector('[data-token-workspace="w1"]')).not.toBeNull()
    await unmount()
    expect(stillMine(['w1', 'w2'], [HOME])).toEqual(['w1'])
    // Not loaded yet, or every workspace: nothing to leave out.
    expect(stillMine(['w1', 'w2'], [])).toEqual(['w1', 'w2'])
    expect(stillMine(null, [HOME])).toBeNull()
  })

  it('waits for the workspaces on a phone that is still copying the account', async () => {
    const view = (props: Partial<DeviceSignInViewProps>) => <DeviceSignInView request={kitchen} scope="full" onScope={() => {}} only={null} onOnly={() => {}} busy={false} onApprove={() => {}} onCancel={() => {}} {...props} />
    const waiting = await render(view({ copying: true }))
    expect(button('Approve')!.disabled).toBe(true)
    expect(dialog()!.querySelector('[role="status"][aria-label="Loading"]')).not.toBeNull()
    await waiting.unmount()
    // The workspaces come with the first page of the copy; the tasks after it do not matter here.
    const here = await render(view({ copying: true, workspaces: [HOME] }))
    expect(button('Approve')!.disabled).toBe(false)
    await here.unmount()
    // A device that named its workspaces brings their names along.
    const named = await render(view({ copying: true, request: both, only: ['w1'] }))
    expect(button('Approve')!.disabled).toBe(false)
    await named.unmount()
  })
})

describe('the way back to /device', () => {
  function Return({ ready }: { ready: boolean }) { useOauthAuthorizeReturn(ready); return null }
  const link = '/device?code=WDJB-MJHT'

  /** Opens the app at `address` and returns where it went once it was ready. */
  async function opened(address: string, ready = true): Promise<string[]> {
    window.history.replaceState(null, '', address)
    const assign = vi.fn()
    vi.stubGlobal('location', { origin: window.location.origin, href: window.location.href, search: window.location.search, pathname: window.location.pathname, assign })
    const { unmount } = await render(<Return ready={ready} />)
    await unmount()
    vi.unstubAllGlobals()
    return assign.mock.calls.map((c) => String(c[0]))
  }

  it('returns to the link after a sign-in on this page, or one that left it for a provider, once', async () => {
    const back = [window.location.origin + link]
    expect(await opened(`/?oauth=${encodeURIComponent(back[0])}`)).toEqual(back)
    expect(await opened('/')).toEqual([])
    expect(await opened(`/?oauth=${encodeURIComponent(link)}`, false)).toEqual([])
    expect(await opened('/')).toEqual(back)
    expect(await opened('/')).toEqual([])
  })

  it('stays on the page that says why a provider did not confirm the person', async () => {
    keepReturn(link)
    expect(await opened('/settings/account/security?error=reauth_required')).toEqual([])
    expect(keptReturn()).toBeNull()
    // A failed sign-in ends on the sign-in page, where another way may still work.
    keepReturn(link)
    expect(await opened('/?error=oidc_failed')).toEqual([window.location.origin + link])
    // Linking a provider can fail on the same page: the other addresses are still followed.
    keepReturn('/app/sign-in?state=s1')
    expect(await opened('/settings/account/security?error=oidc_failed')).toEqual([`${window.location.origin}/app/sign-in?state=s1`])
  })

  it('keeps no address of another server or below /device', () => {
    for (const other of ['https://evil.example/device?code=X', '//evil.example/device', '/device/other', 'http://[']) {
      keepReturn(other)
      expect(sessionStorage.length, other).toBe(0)
    }
  })

  it('keeps the link while the person confirms it is them, who may do so with a provider, and at no other time', async () => {
    serve({ wdjbmjht: kitchen }, [refusal(403, 'reauth_required'), refusal(403, 'reauth_required')])
    let answer: ((ok: boolean) => void) | null = null
    const drop = setReauthHandler(() => new Promise((resolve) => { answer = resolve }))
    const onDone = vi.fn()
    const { unmount } = await render(<DeviceSignIn query="client_id=opentodo-device" onDone={onDone} />)
    await type(entry()!.querySelector('input')!, 'wdjbmjht')
    await click(button('Continue')!)
    await waitFor(() => dialog() !== null, 'the confirmation')
    // Someone who opens another page of the app now stays there.
    expect(keptReturn()).toBeNull()
    await click(button('Approve')!)
    await waitFor(() => answer !== null, 'the prompt')
    expect(keptReturn()).toBe(link)
    answer!(false)
    await waitFor(() => !button('Approve')!.disabled, 'the prompt closed')
    expect(keptReturn()).toBeNull()
    answer = null
    await click(button('Approve')!)
    await waitFor(() => answer !== null, 'the second prompt')
    answer!(true)
    await waitFor(() => onDone.mock.calls.length === 1, 'approved')
    expect(keptReturn()).toBeNull()
    drop()
    await unmount()
  })
})

describe('the devices in the sessions list', () => {
  const now = Date.UTC(2026, 10, 10, 12)
  const device = { id: 'd1', kind: 'device' as const, device: 'Kitchen', scope: 'full' as const, workspaces: null, createdAt: now - 86_400_000, lastUsedAt: now - 60_000 }

  it('lists a device with its access, never as the OpenTodo app, and signs it out', async () => {
    const revoke = vi.fn(async () => {})
    const { unmount } = await render(<AppSessions load={async () => [device, { ...device, id: 'd2', device: '', scope: 'read' as const }]} revoke={revoke} now={now} />)
    const rows = () => document.querySelector<HTMLElement>('[data-testid="app-sessions"]')
    await waitFor(() => rows() !== null, 'the rows')
    expect(rows()!.textContent).toContain('Kitchen')
    // A device can call itself "OpenTodo app · iPhone": the row says whose word the name is.
    expect(rows()!.textContent).toContain('KitchenNamed by the device · Can see and change everything · Used ')
    expect(rows()!.textContent).toContain('Unnamed deviceCan see everything · Used ')
    expect(rows()!.textContent).not.toContain('OpenTodo app')
    await click(document.querySelector<HTMLElement>('[aria-label="Actions for Kitchen"]')!)
    await waitFor(() => !!button('Sign out'), 'the menu')
    await click(button('Sign out')!)
    await waitFor(() => !rows()!.textContent!.includes('Kitchen'), 'the row removed')
    expect(revoke).toHaveBeenCalledWith('d1')
    await unmount()
  })

  it('names the workspaces a device is limited to', () => {
    expect(deviceAccess({ ...device, workspaces: ['w1', 'w2'] }, [HOME, GARAGE])).toBe('Can see and change everything in Home and Garage')
    expect(deviceAccess({ ...device, scope: 'read', workspaces: ['w2'] }, [HOME, GARAGE])).toBe('Can see everything in Garage')
    expect(deviceAccess({ ...device, workspaces: ['gone'] }, [HOME])).toBe('Can see nothing any more')
    expect(deviceAccess({ ...device, kind: 'app' }, [HOME])).toBe('')
  })
})
