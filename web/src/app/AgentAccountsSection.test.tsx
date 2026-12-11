// @vitest-environment happy-dom
// Settings → AI assistants → Agent accounts: the A2A connection of a selected agent.
// The owner sees the server switch; while it is off, the connection form is disabled
// and says why. The remote agent's token is never shown back.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { click, flush, render, waitFor } from '../ui/test-utils'
import { resetAiAccess } from '../lib/aiAccess'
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
  resetAiAccess()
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
    await waitFor(() => document.body.textContent?.includes('The server owner has not let agents hand tasks to other services.') ?? false, 'the switch notice')
    expect(document.body.querySelector('[data-testid="agents-server-section"]')?.textContent).toContain('Agents may forward tasks')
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
    await waitFor(() => panel()?.querySelector('[data-ai-access]')?.getAttribute('data-ai-access') === 'read', 'what AI may do')
    expect(panel()?.textContent).toContain('It sees nothing until it works in a project.')
    // The panel's order: projects, tokens, what AI may do, then handing tasks on.
    const order = ['[data-agent-projects]', '[data-agent-tokens]', '[data-ai-access]', '[data-agent-a2a]'].map((q) => panel()!.querySelector(q))
    expect(order.every(Boolean)).toBe(true)
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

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

// OpenSpec change ai-settings-clarity, ai-settings "Guided agent set-up".
describe('New agent', () => {
  function stubNew() {
    const agents: unknown[] = []
    const fetch = vi.fn(async (url: string, init?: RequestInit): Promise<Response> => {
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith('/api/v1/agents')) return json(200, { agents })
      if (method === 'POST' && url.endsWith('/api/v1/agents')) { agents.push(agent); return json(201, agent) }
      if (method === 'GET' && url.endsWith('/api/v1/settings/a2a')) return json(200, { enabled: false })
      if (method === 'GET' && url.endsWith('/api/v1/agents/a1/projects')) return json(200, { projects: [] })
      if (method === 'GET' && url.endsWith('/api/v1/settings/mcp')) return json(200, { enabled: true, writes_enabled: true, endpoint: 'https://todo.example/mcp' })
      if (method === 'GET' && url.endsWith('/api/v1/me/agent-access')) return json(200, { allow_writes: true, owner_allows_writes: true })
      if (method === 'POST' && url.endsWith('/api/v1/agents/a1/tokens')) return json(201, { secret: 'ot_first', token: { id: 't1', name: 'Agent token', scope: 'agent', createdAt: 1 } })
      if (method === 'POST' && url.endsWith('/api/v1/projects/p1/members')) return json(201, { role: 'owner', members: [] })
      return json(404, { error: { code: 'not_found', message: 'not found' } })
    })
    vi.stubGlobal('fetch', fetch)
    return fetch
  }
  const dialog = () => document.body.querySelector('[data-testid="new-agent"]')
  const button = (root: ParentNode, text: string) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent === text) as HTMLElement | undefined

  it('names the agent, switches on a project, then shows its token once with the endpoint and a snippet', async () => {
    const fetch = stubNew()
    await db.projects.put({ id: 'p1', name: 'Home', archived: false, deleted_at: null } as never)
    const r = await render(<AgentAccountsSection connected isOwner={false} />)
    await waitFor(() => !!r.container.querySelector('[data-agents-empty] [data-agent-new]'), 'the empty state')
    await click(r.container.querySelector('[data-agent-new]')!)
    await waitFor(() => !!dialog(), 'the dialog')
    expect(dialog()?.querySelector('[data-agent-step="1"]')?.getAttribute('aria-current')).toBe('step')
    const input = dialog()!.querySelector('input[aria-label="Agent name"]') as HTMLInputElement
    expect(input.maxLength).toBe(60)
    const { type } = await import('../ui/test-utils')
    await type(input, 'Chore manager')
    await click(button(dialog()!, 'Continue')!)
    await waitFor(() => !!dialog()?.querySelector('[data-agent-projects] [role="switch"]'), 'step 2')
    expect(dialog()?.textContent).toContain('It sees nothing until it works in a project.')
    await click(dialog()!.querySelector('[data-agent-projects] [role="switch"]')!)
    await waitFor(() => fetch.mock.calls.some(([u, i]) => String(u).endsWith('/api/v1/projects/p1/members') && i?.method === 'POST'), 'the add')
    await click(button(dialog()!, 'Continue')!)
    await waitFor(() => dialog()?.querySelector('[data-agent-secret]')?.textContent?.includes('ot_first') ?? false, 'the token')
    await waitFor(() => !!dialog()?.querySelector('[data-agent-snippet]'), 'the snippet')
    expect(dialog()?.querySelector('[data-agent-endpoint]')?.textContent).toBe('https://todo.example/mcp')
    expect(dialog()?.querySelector('[data-agent-snippet]')?.textContent).toContain('ot_first')
    expect(fetch.mock.calls.filter(([u, i]) => String(u).endsWith('/api/v1/agents/a1/tokens') && i?.method === 'POST')).toHaveLength(1)
    await click(button(dialog()!, 'Done')!)
    await waitFor(() => !dialog(), 'closed')
    expect(r.container.querySelector('[data-agent-row="a1"]')?.textContent).toContain('Chore manager')
    await r.unmount()
  })

  it('closing after the name keeps the agent, working in no project', async () => {
    stubNew()
    const r = await render(<AgentAccountsSection connected isOwner={false} />)
    await waitFor(() => !!r.container.querySelector('[data-agent-new]'), 'New agent')
    await click(r.container.querySelector('[data-agent-new]')!)
    await waitFor(() => !!dialog(), 'the dialog')
    const { type, key } = await import('../ui/test-utils')
    await type(dialog()!.querySelector('input[aria-label="Agent name"]') as HTMLInputElement, 'Chore manager')
    await click(button(dialog()!, 'Continue')!)
    await waitFor(() => dialog()?.querySelector('[data-agent-step="2"]')?.getAttribute('aria-current') === 'step', 'step 2')
    await key(document.activeElement ?? document.body, 'Escape')
    await waitFor(() => !dialog(), 'closed')
    await waitFor(() => r.container.querySelector('[data-agent-works-in]')?.textContent === 'Works in no project', 'works in no project')
    await r.unmount()
  })
})
