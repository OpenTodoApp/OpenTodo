// Settings → Integrations → AI assistants without a DOM: the pure AssistantsView is rendered to
// static markup for each state, and the helpers and API client are checked.
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from '../lib/api'
import { connectionSnippet, describeAssistantsError } from '../lib/assistants'
import { AssistantsView, type AssistantsViewProps, clientSnippet, ConnectSteps } from './AssistantsPanel'
import { OAuthClients } from './OAuthClients'

const noop = () => {}
const endpoint = 'https://todo.example.com/mcp'

function props(over: Partial<AssistantsViewProps> = {}): AssistantsViewProps {
  return {
    isOwner: true, connected: true, status: { enabled: false, endpoint }, access: { allow_writes: false, owner_allows_writes: false },
    busy: false, error: null, secret: null, copied: null,
    onToggle: noop, onToggleWrites: noop, onToggleAccess: noop, onCreateToken: noop, onCopy: noop, onDismissSecret: noop, ...over,
  }
}

/** The page: the switches, the Connect row and the apps that sign in. */
function render(over: Partial<AssistantsViewProps> = {}) {
  return renderToStaticMarkup(<AssistantsView {...props(over)} />)
}

/** The connect dialog's three steps (settings-calm D4): open from the Connect row, so tested alone. */
function renderSteps(over: Partial<AssistantsViewProps> = {}) {
  const p = props(over)
  return renderToStaticMarkup(<ConnectSteps p={p} disabled={!p.connected} />)
}

const buttons = (html: string) => [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].map((m) => ({ attrs: m[1], label: m[2].replace(/<[^>]+>/g, '').trim() }))
const button = (html: string, label: string) => buttons(html).find((b) => b.label === label)
const switches = (html: string) => [...html.matchAll(/<button([^>]*role="switch"[^>]*)>/g)].map((m) => m[1])

const on = { enabled: true, writes_enabled: true, endpoint }
const steps = (html: string) => [...html.matchAll(/data-mcp-step="(\d)"[\s\S]*?<\/span>([^<]+)<\/h3>/g)].map((m) => `${m[1]} ${m[2]}`)
const radios = (html: string) => [...html.matchAll(/<input([^>]*data-mcp-scope="(\w+)"[^>]*)>/g)].map((m) => ({ scope: m[2], attrs: m[1] }))

describe('AssistantsView', () => {
  it('gives the owner a group of switches, and while off one sentence instead of the steps', () => {
    const off = render()
    expect(off).toContain('data-mcp-owner')
    expect(off).toContain('role="switch"')
    expect(off).not.toContain('aria-checked="true"')
    expect(off).toContain('answers “not found”')
    expect(off).not.toContain('data-mcp-steps')
    expect(off).toContain('Your server switch “AI apps may connect” is off.')
    const onHtml = render({ status: { enabled: true, endpoint } })
    expect(onHtml).toContain('aria-checked="true"')
    expect(onHtml).toContain('connect an app with its own token')
  })

  it('Three steps: Endpoint with Copy, Token with Read only preselected and Create token, then the client tabs', () => {
    const html = renderSteps({ status: { enabled: true, endpoint } })
    expect(steps(html)).toEqual(['1 Endpoint', '2 Token', '3 Add it to your app'])
    expect(html).toContain(endpoint)
    expect(button(html, 'Copy URL')).toBeTruthy()
    expect(radios(html)).toEqual([{ scope: 'read', attrs: expect.stringContaining('checked=""') }])
    expect(button(html, 'Create token')?.attrs).toContain('ui-btn--primary')
    // Which apps take the token and which sign in with OAuth, and where the tokens are (issue 2933).
    expect(html).toContain('ChatGPT, claude.ai and Gemini sign in with OAuth')
    expect(button(html, 'Your tokens')).toBeTruthy()
    expect(html).toContain('>Claude Desktop<')
    expect(html).toContain('>Claude Code<')
    expect(html).toContain('>Other MCP clients<')
    expect(html).toContain('time zone')
    expect(button(html, 'Copy configuration')).toBeTruthy()
  })

  it('offers the owner OAuth clients for apps that sign in instead of taking a token (mcp-oauth)', () => {
    const oauthClients = (disabled: boolean) => <OAuthClients disabled={disabled} />
    const html = render({ status: { enabled: true, endpoint }, oauthClients })
    expect(html).toContain('data-mcp-oauth')
    expect(html).toContain('OAuth apps')
    expect(html).toContain('data-mcp-oauth-open')
    expect(html).toContain('Add OAuth app…')
    // A member sees the endpoint and the steps, never the client list.
    expect(render({ isOwner: false, status: { enabled: true, endpoint }, oauthClients })).not.toContain('data-mcp-oauth')
    // Nothing to manage while the endpoint is off.
    expect(render({ oauthClients })).not.toContain('data-mcp-oauth')
  })

  it('tells an encrypted account what remote assistants can do and how ot mcp --decrypt works (mcp-projects)', () => {
    const html = render({ encrypted: true, status: { enabled: true, endpoint } })
    expect(html).toContain('data-assistants-encrypted')
    expect(html).toContain('colours, icons, order and dates')
    expect(html).toContain('<code>ot encryption unlock</code>')
    expect(html).toContain('<code>ot mcp --decrypt</code>')
    expect(render({ status: { enabled: true, endpoint } })).not.toContain('data-assistants-encrypted')
    expect(render({ encrypted: true })).not.toContain('data-assistants-encrypted')
  })

  it('shows members the status without a toggle, and the steps once the owner enabled it', () => {
    const html = render({ isOwner: false })
    expect(html).not.toContain('role="switch"')
    expect(html).toContain('The server owner has not let AI apps connect')
    expect(html).not.toContain('data-mcp-steps')
    const member = render({ isOwner: false, status: { enabled: true, endpoint } })
    expect(member).toContain('data-ai-access="read"')
    expect(button(renderSteps({ isOwner: false, status: { enabled: true, endpoint } }), 'Create token')).toBeTruthy()
  })

  it('shows the last fetched state offline with actions disabled', () => {
    const html = render({ connected: false, status: { enabled: true, endpoint } })
    expect(html).toContain('Offline: these settings live on the server')
    expect(html).toContain(endpoint)
    expect(switches(html).every((b) => b.includes('disabled=""'))).toBe(true)
    expect(button(renderSteps({ connected: false, status: { enabled: true, endpoint } }), 'Create token')?.attrs).toContain('disabled')
    expect(render({ connected: false, status: null })).toContain('Nothing fetched yet.')
    // A request in flight keeps the controls focusable (keyboard focus is not lost).
    const busy = button(renderSteps({ busy: true, status: { enabled: true, endpoint } }), 'Create token')
    expect(busy?.attrs).not.toContain('disabled')
    expect(busy?.attrs).toContain('aria-busy="true"')
  })

  it('shows a created token once with copy actions and puts it in the snippet', () => {
    const html = renderSteps({ secret: 'ot_assistant123', status: { enabled: true, endpoint } })
    expect(html).toContain('ot_assistant123')
    expect(html).toContain('will not be shown again')
    expect(button(html, 'Copy')).toBeTruthy()
    expect(button(html, 'Done')).toBeTruthy()
    expect(html).toContain('&quot;OPENTODO_TOKEN&quot;: &quot;ot_assistant123&quot;')
    const plain = renderSteps({ status: { enabled: true, endpoint } })
    expect(plain).not.toContain('ot_')
    expect(plain).toContain('&quot;OPENTODO_TOKEN&quot;: &quot;&lt;your token&gt;&quot;')
    expect(renderSteps({ copied: 'endpoint', status: { enabled: true, endpoint } })).toContain('Copied')
  })
})

describe('AssistantsView: assistant writes (mcp-write-tools)', () => {
  it('gives the owner a second switch once the endpoint is on', () => {
    expect(render()).not.toContain('AI may change tasks')
    const html = render({ status: { enabled: true, writes_enabled: false, endpoint } })
    expect(html).toContain('AI may change tasks')
    expect(html).toContain('AI apps and agents can only read')
    expect(render({ status: on })).toContain('with a dedicated token change their tasks')
    // Members get no owner switches, only their own.
    const member = render({ isOwner: false, status: on })
    expect(member).not.toContain('data-mcp-owner')
    expect(member).toContain('Your switch is off.')
    expect(switches(member)).toHaveLength(1)
  })

  it('shows every user what AI may do and their own switch', () => {
    const html = render({ isOwner: false, status: { enabled: true, endpoint } })
    expect(html).toContain('What AI may do')
    expect(html).toContain('Let AI apps and agents change my tasks')
    expect(html).toContain('The server owner has not allowed changes')
    expect(render({ status: on, access: { allow_writes: true, owner_allows_writes: true } })).toContain('Read and change your tasks')
  })

  it('offers "Can make changes" only when both switches are on; read-only stays the default', () => {
    expect(radios(renderSteps({ status: on })).map((r) => r.scope)).toEqual(['read'])
    expect(radios(renderSteps({ status: { enabled: true, endpoint }, access: { allow_writes: true, owner_allows_writes: false } })).map((r) => r.scope)).toEqual(['read'])
    const both = radios(renderSteps({ status: on, access: { allow_writes: true, owner_allows_writes: true } }))
    expect(both.map((r) => r.scope)).toEqual(['read', 'agent'])
    expect(both[0].attrs).toContain('checked=""')
    expect(renderSteps({ status: on, secret: 'ot_a', secretScope: 'agent' })).toContain('assistant that can make changes now')
  })

  it('disables every switch and action offline, keeping the last state', () => {
    const html = render({ connected: false, status: on, access: { allow_writes: true, owner_allows_writes: true } })
    const boxes = switches(html)
    expect(boxes).toHaveLength(3)
    for (const b of boxes) expect(b).toContain('disabled=""')
    expect(boxes.every((b) => b.includes('aria-checked="true"'))).toBe(true)
    expect(button(renderSteps({ connected: false, status: on, access: { allow_writes: true, owner_allows_writes: true } }), 'Create token')?.attrs).toContain('disabled')
    expect(html).toContain('this is the last state fetched')
  })

  it('gives Claude Code a command line with the endpoint and the token', () => {
    expect(clientSnippet('code', endpoint, 'ot_x')).toBe(`claude mcp add --transport http opentodo ${endpoint} --header "Authorization: Bearer ot_x"`)
    expect(clientSnippet('other', endpoint, null)).toBe(connectionSnippet(endpoint, null))
  })

  // claude_desktop_config.json skips an entry with a URL and no command (#2745).
  it('gives Claude Desktop the ot mcp bridge with the server and the token', () => {
    const entry = JSON.parse(clientSnippet('desktop', endpoint, 'ot_x')).mcpServers.opentodo
    expect(entry).toEqual({ command: 'ot', args: ['mcp'], env: { OPENTODO_URL: endpoint.replace(/\/mcp$/, ''), OPENTODO_TOKEN: 'ot_x' } })
    expect(entry.env.OPENTODO_URL.endsWith('/mcp')).toBe(false)
  })
})

describe('assistants helpers', () => {
  it('builds an MCP client entry with URL and bearer header', () => {
    expect(JSON.parse(connectionSnippet(endpoint, 'ot_x'))).toEqual({
      mcpServers: { opentodo: { type: 'http', url: endpoint, headers: { Authorization: 'Bearer ot_x' } } },
    })
  })

  it('describes errors', () => {
    expect(describeAssistantsError(new ApiError(403, 'forbidden', 'only the owner'))).toContain('Only the server owner')
    expect(describeAssistantsError(new ApiError(403, 'insufficient_scope', 'no'))).toContain('Only you')
    expect(describeAssistantsError(new TypeError('Failed to fetch'))).toContain('unreachable')
  })
})

describe('api MCP settings', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('reads and writes the toggle', async () => {
    const calls: { method: string; url: string; body: unknown }[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ method: init.method ?? 'GET', url, body: init.body ? JSON.parse(String(init.body)) : null })
      return new Response(JSON.stringify({ enabled: true, endpoint }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    expect(await api.getMcpSettings()).toEqual({ enabled: true, endpoint })
    await api.setMcpSettings(true)
    await api.setMcpWrites(true)
    await api.getAgentAccess()
    await api.setAgentAccess(false)
    expect(calls).toEqual([
      { method: 'GET', url: '/api/v1/settings/mcp', body: null },
      { method: 'PUT', url: '/api/v1/settings/mcp', body: { enabled: true } },
      { method: 'PUT', url: '/api/v1/settings/mcp', body: { writes_enabled: true } },
      { method: 'GET', url: '/api/v1/me/agent-access', body: null },
      { method: 'PUT', url: '/api/v1/me/agent-access', body: { allow_writes: false } },
    ])
  })
})
