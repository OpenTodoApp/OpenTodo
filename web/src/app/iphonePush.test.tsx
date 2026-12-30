// @vitest-environment happy-dom
// Settings → Notifications → Delivery channels → iPhone app (OpenSpec change
// ios-push-relay, task 4.2): off until the owner turns it on, the relay's address
// only while it is on, and nothing for members or on a server without push.
import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { click, render, waitFor } from '../ui/test-utils'
import { IphonePushCard } from './IphonePushCard'

const PATH = '/api/v1/settings/push/apple-relay'
let calls: { k: string; body?: string }[] = []

function serve(status = 200) {
  let enabled = false
  calls = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = typeof init?.body === 'string' ? init.body : undefined
    calls.push({ k: `${init?.method ?? 'GET'} ${new URL(url, 'http://x').pathname}`, body })
    if (status !== 200) return new Response(JSON.stringify({ error: { code: 'not_found', message: 'not found' } }), { status })
    if (body) enabled = (JSON.parse(body) as { enabled: boolean }).enabled
    return new Response(JSON.stringify({ enabled, url: 'https://push.open-todo.app', urlFixedBy: null }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
}

afterEach(() => { vi.unstubAllGlobals() })

describe('the owner\'s opt-in to iPhone push', () => {
  it('says who wakes the iPhone and links to the privacy page (OT-1594)', async () => {
    serve()
    const r = await render(<IphonePushCard isOwner />)
    await waitFor(() => !!r.container.querySelector('[data-push-privacy]'))
    const a = r.container.querySelector<HTMLAnchorElement>('[data-push-privacy]')!
    expect(a.getAttribute('href')).toBe('https://open-todo.app/privacy/')
    expect(a.closest('p')?.textContent).toBe('The relay and Apple wake iPhones but never see a task, a name or an account.')
  })

  it('is off until turned on, and names the relay only then', async () => {
    serve()
    const r = await render(<IphonePushCard isOwner />)
    const find = () => r.container.querySelector<HTMLElement>('[role="switch"]')
    await waitFor(() => !!find())
    const toggle = find()!
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(r.container.querySelector('[data-relay-address]')).toBeNull()
    await click(toggle)
    await waitFor(() => r.container.querySelector('[data-relay-address]')?.textContent === 'https://push.open-todo.app')
    expect(calls).toEqual([{ k: `GET ${PATH}`, body: undefined }, { k: `PUT ${PATH}`, body: '{"enabled":true}' }])
  })

  it('shows a member nothing and asks the server nothing', async () => {
    serve()
    const r = await render(<IphonePushCard isOwner={false} />)
    expect(r.container.textContent).toBe('')
    expect(calls).toEqual([])
  })

  it('is absent on a server without the setting', async () => {
    serve(404)
    const r = await render(<IphonePushCard isOwner />)
    await waitFor(() => calls.length === 1 && !r.container.querySelector('[data-testid="iphone-push"]'))
  })
})
