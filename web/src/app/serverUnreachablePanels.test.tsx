// @vitest-environment happy-dom
// The settings panels that read one server answer through useLoaded: a read that
// cannot reach the server says so without retrying, an action that cannot marks
// the panel unreachable, and a refusal shows its own text.
import 'fake-indexeddb/auto'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import type { SmtpSettings, User, Webhook } from '../lib/types'
import { loadCachedWebhooks } from '../lib/webhooks'
import { click, flush, render, waitFor } from '../ui/test-utils'
import { AssistantsPanel } from './AssistantsPanel'
import { CalendarFeedsPanel } from './CalendarFeedsPanel'
import { InviteLinksSection } from './InviteLinksSection'
import { MembersPanel } from './MembersPanel'
import { OutgoingEmailPanel } from './OutgoingEmailPanel'
import { PublicLinksSection } from './PublicLinksSection'
import { UsersPanel } from './UsersPanel'
import { WebhooksPanel } from './WebhooksPanel'

const owner: User = { id: 'u1', email: 'ada@example.com', name: 'Ada', role: 'owner', createdAt: 1 }
const smtp: SmtpSettings = { configured: false, host: '', port: 0, security: '', username: '', passwordSet: false, from: '', managedBy: {}, lastTest: null }
// The requests each panel sends at once; Webhooks reads two things side by side, and Assistants
// reads four: its endpoint status and access, the agent accounts list, and the A2A delegation switch.
const panels: [string, ReactNode, string, number][] = [
  ['Members', <MembersPanel />, 'Offline: invitations live on the server', 1],
  ['InviteLinks', <InviteLinksSection projectId="p1" myRole="owner" />, 'You are offline. Invite links live on the server', 1],
  ['PublicLinks', <PublicLinksSection projectId="p1" />, 'You are offline. Public links live on the server', 1],
  ['Users', <UsersPanel user={owner} />, 'Offline: user administration needs a connection', 1],
  ['OutgoingEmail', <OutgoingEmailPanel />, 'Outgoing email settings need a connection', 1],
  ['Webhooks', <WebhooksPanel isOwner />, 'Offline: changing or testing webhooks needs a connection', 2],
  ['CalendarFeeds', <CalendarFeedsPanel isOwner />, 'Changing calendar feeds needs a connection', 1],
  ['Assistants', <AssistantsPanel isOwner />, 'Offline: these settings live on the server', 4],
]
const hook: Webhook = {
  id: 'w1', url: 'https://n8n.example.com/x', events: ['task.completed'], projectId: null,
  enabled: true, disabledReason: null, consecutiveFailures: 0, createdAt: 1, updatedAt: 1,
}
// The browser's connectivity, as useOnline reads it.
async function setOnline(on: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on })
  window.dispatchEvent(new Event(on ? 'online' : 'offline'))
  await flush()
}
const unreachable = () => vi.fn(async (): Promise<Response> => { throw new TypeError('Failed to fetch') })
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(async () => {
  await db.delete()
  await db.open()
})
afterEach(() => {
  vi.unstubAllGlobals()
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
})

describe('server unreachable panels', () => {
  it.each(panels)('%s says the server is unreachable after its first requests', async (_name, ui, text, requests) => {
    const fetch = unreachable()
    vi.stubGlobal('fetch', fetch)
    const r = await render(ui)
    await waitFor(() => r.container.textContent?.includes(text) ?? false, text)
    expect(fetch).toHaveBeenCalledTimes(requests)
    await r.unmount()
  })

  it('an action that cannot reach the server marks the panel unreachable', async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'GET' && url.endsWith('/settings/smtp')) return json(200, { ...smtp, configured: true, host: 'smtp.example.com' })
      throw new TypeError('Failed to fetch')
    })
    vi.stubGlobal('fetch', fetch)
    const r = await render(<OutgoingEmailPanel />)
    const send = () => [...r.container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Send test email')
    await waitFor(() => !!send(), 'the test button')
    expect(r.container.textContent).not.toContain('need a connection')
    await click(send()!)
    await waitFor(() => r.container.textContent?.includes('Outgoing email settings need a connection') ?? false, 'unreachable')
    await r.unmount()
  })

  it('a refused read shows its text and not the offline note', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(403, { error: { code: 'forbidden', message: 'no' } })))
    const r = await render(<UsersPanel user={owner} />)
    await waitFor(() => r.container.textContent?.includes('Your role does not allow this action.') ?? false, 'the refusal')
    expect(r.container.textContent).not.toContain('Offline:')
    await r.unmount()
  })
})

// Webhooks and Assistants read two things side by side (the list and the owner's policy; the
// server status and the user's own access): the first read's refusal is the one shown.
describe('the split reads', () => {
  type Route = (init?: RequestInit) => Promise<Response>
  const routes = (table: Record<string, Route>) => vi.fn(async (url: string, init?: RequestInit) => {
    const route = table[`${init?.method ?? 'GET'} ${url}`]
    if (!route) throw new Error(`unexpected ${init?.method ?? 'GET'} ${url}`)
    return route(init)
  })
  // A read answered when the test says so; `used` once the panel has read its body.
  const gated = (res: () => Response) => {
    let open!: () => void
    const gate = new Promise<void>((ok) => { open = ok })
    let sent: Response | null = null
    return {
      route: (async () => { await gate; sent = res(); return sent }) as Route,
      open: () => open(),
      used: () => sent?.bodyUsed === true,
    }
  }
  const offline = async (): Promise<Response> => { throw new TypeError('Failed to fetch') }

  it('Webhooks: the policy alone unreachable marks the panel offline', async () => {
    vi.stubGlobal('fetch', routes({
      'GET /api/v1/webhooks': async () => json(200, { webhooks: [], events: [] }),
      'GET /api/v1/settings/webhooks': offline,
    }))
    const r = await render(<WebhooksPanel isOwner />)
    await waitFor(() => r.container.textContent?.includes('Offline: changing or testing webhooks needs a connection') ?? false, 'the offline note')
    await r.unmount()
  })

  it('Webhooks: a member reads only the list', async () => {
    const fetch = routes({ 'GET /api/v1/webhooks': async () => json(200, { webhooks: [], events: [] }) })
    vi.stubGlobal('fetch', fetch)
    const r = await render(<WebhooksPanel isOwner={false} />)
    await waitFor(() => r.container.textContent?.includes('No webhooks yet') ?? false, 'the empty list')
    expect(fetch.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`)).toEqual(['GET /api/v1/webhooks'])
    await r.unmount()
  })

  it.each([['the list', true], ['the policy', false]])('Webhooks: both refused, the list says why (%s answers first)', async (_first, listFirst) => {
    const list = gated(() => json(403, { error: { code: 'list_refused', message: 'list refused' } }))
    const policy = gated(() => json(500, { error: { code: 'policy_broke', message: 'policy broke' } }))
    vi.stubGlobal('fetch', routes({ 'GET /api/v1/webhooks': list.route, 'GET /api/v1/settings/webhooks': policy.route }))
    const r = await render(<WebhooksPanel isOwner />)
    for (const read of listFirst ? [list, policy] : [policy, list]) {
      read.open()
      await waitFor(read.used, 'the answer read')
      await flush()
    }
    await waitFor(() => r.container.textContent?.includes('list refused') ?? false, 'the list refusal')
    expect(r.container.textContent).not.toContain('policy broke')
    expect(r.container.textContent).not.toContain('Offline:')
    await r.unmount()
  })

  it.each([['the status', true], ['the access', false]])('Assistants: both refused, the status says why (%s answers first)', async (_first, statusFirst) => {
    const status = gated(() => json(403, { error: { code: 'status_refused', message: 'status refused' } }))
    const access = gated(() => json(500, { error: { code: 'access_broke', message: 'access broke' } }))
    vi.stubGlobal('fetch', routes({ 'GET /api/v1/settings/mcp': status.route, 'GET /api/v1/me/agent-access': access.route }))
    const r = await render(<AssistantsPanel isOwner />)
    for (const read of statusFirst ? [status, access] : [access, status]) {
      read.open()
      await waitFor(read.used, 'the answer read')
      await flush()
    }
    await waitFor(() => r.container.textContent?.includes('Only the server owner can change') ?? false, 'the status refusal')
    expect(r.container.textContent).not.toContain('access broke')
    expect(r.container.textContent).not.toContain('Offline:')
    await r.unmount()
  })

  it('Webhooks: after the list loads again, a later policy refusal shows', async () => {
    let listAnswer = () => json(403, { error: { code: 'list_refused', message: 'list refused' } })
    const policy = gated(() => json(500, { error: { code: 'policy_broke', message: 'policy broke' } }))
    vi.stubGlobal('fetch', routes({
      'GET /api/v1/webhooks': async () => listAnswer(),
      'GET /api/v1/settings/webhooks': policy.route,
      'POST /api/v1/webhooks': async () => json(201, { webhook: hook }),
    }))
    const r = await render(<WebhooksPanel isOwner />)
    await waitFor(() => r.container.textContent?.includes('list refused') ?? false, 'the list refusal')
    // Creating a webhook reloads the list, which now answers.
    listAnswer = () => json(200, { webhooks: [hook], events: [] })
    await click([...r.container.querySelectorAll('button')].find((b) => b.textContent === 'Add webhook')!)
    const url = document.querySelector<HTMLInputElement>('input[type="url"]')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(url, hook.url)
    url.dispatchEvent(new Event('input', { bubbles: true }))
    await flush()
    await click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Create webhook')!)
    await waitFor(() => r.container.textContent?.includes(hook.url) ?? false, 'the reloaded list')
    policy.open()
    await waitFor(() => r.container.textContent?.includes('policy broke') ?? false, 'the policy refusal')
    await r.unmount()
  })

  it('Assistants: after the status loads again, a later access refusal shows', async () => {
    let statusAnswer = () => json(403, { error: { code: 'status_refused', message: 'status refused' } })
    let accessAnswer = () => json(200, { allow_writes: false, owner_allows_writes: false })
    vi.stubGlobal('fetch', routes({
      'GET /api/v1/settings/mcp': async () => statusAnswer(),
      'GET /api/v1/me/agent-access': async () => accessAnswer(),
      'GET /api/v1/settings/mcp/clients': async () => json(200, { clients: [], redirect_uris: [], authorize_url: '' }),
    }))
    const r = await render(<AssistantsPanel isOwner />)
    await waitFor(() => r.container.textContent?.includes('Only the server owner can change') ?? false, 'the status refusal')
    // Back online, both are read again: the status answers and the access is refused.
    statusAnswer = () => json(200, { enabled: true, writes_enabled: false, endpoint: 'https://x/mcp' })
    accessAnswer = () => json(500, { error: { code: 'access_broke', message: 'access broke' } })
    await setOnline(false)
    await setOnline(true)
    await waitFor(() => r.container.textContent?.includes('access broke') ?? false, 'the access refusal')
    await r.unmount()
  })

  it('Webhooks: a read left behind does not write the offline cache', async () => {
    const list = gated(() => json(200, { webhooks: [hook], events: [] }))
    vi.stubGlobal('fetch', routes({ 'GET /api/v1/webhooks': list.route }))
    const r = await render(<WebhooksPanel isOwner={false} />)
    // Offline before the list answers: that read is aborted, and its late answer is dropped.
    await setOnline(false)
    list.open()
    await waitFor(list.used, 'the answer read')
    await flush()
    expect(await loadCachedWebhooks()).toBeNull()
    await r.unmount()
  })

  it('Webhooks: a refusal left behind does not show', async () => {
    const list = gated(() => json(403, { error: { code: 'list_refused', message: 'list refused' } }))
    vi.stubGlobal('fetch', routes({ 'GET /api/v1/webhooks': list.route }))
    const r = await render(<WebhooksPanel isOwner={false} />)
    await setOnline(false)
    list.open()
    await waitFor(list.used, 'the answer read')
    await flush()
    expect(r.container.textContent).not.toContain('list refused')
    await r.unmount()
  })
})

