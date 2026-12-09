// @vitest-environment happy-dom
// Settings → AI assistants → Agent accounts: the A2A connection of a selected agent.
// The owner sees the server switch; while it is off, the connection form is disabled
// and says why. The remote agent's token is never shown back.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { click, flush, render, waitFor } from '../ui/test-utils'
import { AgentAccountsSection } from './AgentAccountsSection'

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const agent = { id: 'a1', name: 'Chore manager', kind: 'agent', ownerId: 'u1', createdAt: 1 }
const idle = { connected: false, enabled: false, credential_set: false, open_delegations: 0 }

function stubServer(switchOn: boolean) {
  const fetch = vi.fn(async (url: string, init?: RequestInit): Promise<Response> => {
    const method = init?.method ?? 'GET'
    if (method === 'GET' && url.endsWith('/api/v1/agents')) return json(200, { agents: [agent] })
    if (method === 'GET' && url.endsWith('/api/v1/settings/a2a')) return json(200, { enabled: switchOn })
    if (method === 'GET' && url.endsWith('/api/v1/agents/a1/tokens')) return json(200, { tokens: [] })
    if (method === 'GET' && url.endsWith('/api/v1/agents/a1/a2a')) return json(200, idle)
    return json(404, { error: { code: 'not_found', message: 'not found' } })
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('agent accounts: A2A connection', () => {
  it('tells the owner the switch is off and disables the connection form', async () => {
    stubServer(false)
    const r = await render(<AgentAccountsSection connected isOwner />)
    await waitFor(() => r.container.textContent?.includes('Chore manager') ?? false, 'the agent')
    const manage = Array.from(r.container.querySelectorAll('button')).find((b) => b.textContent === 'Manage')
    if (!manage) throw new Error('no Manage button')
    await click(manage)
    await flush()
    await waitFor(() => document.body.textContent?.includes('The server owner has not enabled A2A delegation.') ?? false, 'the switch notice')
    expect(document.body.textContent).toContain('Allow A2A delegation on this server')
    const card = document.body.querySelector('input[aria-label="Agent card address"]') as HTMLInputElement | null
    expect(card?.disabled).toBe(true)
    await r.unmount()
  })

  it('never shows the remote agent token back once it is saved', async () => {
    const fetch = stubServer(true)
    const r = await render(<AgentAccountsSection connected isOwner />)
    await waitFor(() => r.container.textContent?.includes('Chore manager') ?? false, 'the agent')
    const manage = Array.from(r.container.querySelectorAll('button')).find((b) => b.textContent === 'Manage')
    if (manage) await click(manage)
    await waitFor(() => document.body.querySelector('input[aria-label="Agent card address"]') !== null, 'the connection form')
    const card = document.body.querySelector('input[aria-label="Agent card address"]') as HTMLInputElement
    expect(card.disabled).toBe(false)
    const secretInputs = Array.from(document.body.querySelectorAll('input[type="password"]')) as HTMLInputElement[]
    expect(secretInputs.every((i) => i.value === '')).toBe(true)
    expect(fetch.mock.calls.some(([u]) => String(u).endsWith('/api/v1/agents/a1/a2a'))).toBe(true)
    await r.unmount()
  })
})

describe('agent accounts: token and projects in the panel', () => {
  it('shows a new token in the panel and adds the agent to a project with its switch', async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit): Promise<Response> => {
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith('/api/v1/agents')) return json(200, { agents: [agent] })
      if (method === 'GET' && url.endsWith('/api/v1/settings/a2a')) return json(200, { enabled: false })
      if (method === 'GET' && url.endsWith('/api/v1/agents/a1/tokens')) return json(200, { tokens: [] })
      if (method === 'GET' && url.endsWith('/api/v1/agents/a1/a2a')) return json(200, idle)
      if (method === 'GET' && url.endsWith('/api/v1/agents/a1/projects')) return json(200, { projects: [] })
      if (method === 'GET' && url.endsWith('/api/v1/settings/mcp')) return json(200, { enabled: true, writes_enabled: false })
      if (method === 'GET' && url.endsWith('/api/v1/me/agent-access')) return json(200, { allow_writes: true })
      if (method === 'POST' && url.endsWith('/api/v1/agents/a1/tokens')) return json(201, { secret: 'ot_secret123', token: { id: 't1', name: 'Agent token', scope: 'agent', createdAt: 1 } })
      if (method === 'POST' && url.endsWith('/api/v1/projects/p1/members')) return json(201, { role: 'owner', members: [] })
      return json(404, { error: { code: 'not_found', message: 'not found' } })
    })
    vi.stubGlobal('fetch', fetch)
    await db.projects.put({ id: 'p1', name: 'Home', archived: false, deleted_at: null } as never)
    const r = await render(<AgentAccountsSection connected isOwner />)
    await waitFor(() => r.container.textContent?.includes('Chore manager') ?? false, 'the agent')
    const manage = Array.from(r.container.querySelectorAll('button')).find((b) => b.textContent === 'Manage')
    if (manage) await click(manage)
    const panel = () => document.body.querySelector('[data-agent-detail="a1"]')
    await waitFor(() => panel()?.textContent?.includes('Home') ?? false, 'the project list')
    expect(panel()?.textContent).toContain('Connected apps')

    const mint = Array.from(panel()!.querySelectorAll('button')).find((b) => b.textContent === 'New token')!
    await click(mint)
    await waitFor(() => panel()?.querySelector('[data-agent-secret]') !== null, 'the token in the panel')
    expect(panel()?.textContent).toContain('ot_secret123')

    const sw = panel()!.querySelector('[data-agent-projects] [role="switch"]') as HTMLElement
    await click(sw)
    await waitFor(() => fetch.mock.calls.some(([u, i]) => String(u).endsWith('/api/v1/projects/p1/members') && i?.method === 'POST'), 'the add')
    const add = fetch.mock.calls.find(([u, i]) => String(u).endsWith('/api/v1/projects/p1/members') && i?.method === 'POST')!
    expect(JSON.parse(String(add[1]?.body))).toEqual({ userId: 'a1', role: 'editor' })
    await r.unmount()
  })
})
