// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { api } from '../lib/api'
import { scopeBadge, TokensView } from './TokensSection'

const noop = () => {}

// OpenSpec change ai-settings-clarity, account-access "AI app scope says what it may do".
describe('AI app scope in the token dialog', () => {
  it('reads "Read your tasks" with my switch while it is off, and the badge reads AI app', async () => {
    const { resetAiAccess } = await import('../lib/aiAccess')
    const { render: mount, waitFor } = await import('../ui/test-utils')
    resetAiAccess()
    vi.spyOn(api, 'getMcpSettings').mockResolvedValue({ enabled: true, writes_enabled: true, endpoint: 'https://todo.example/mcp' })
    vi.spyOn(api, 'getAgentAccess').mockResolvedValue({ allow_writes: false, owner_allows_writes: true })
    const r = await mount(<TokensView tokens={[]} name="" scope="agent" secret={null} error={null} creating onNameChange={noop} onScopeChange={noop} onCreate={noop} onRevoke={noop} />)
    await waitFor(() => document.body.querySelector('[data-ai-access]')?.getAttribute('data-ai-access') === 'read', 'the access line')
    expect(document.body.textContent).toContain('Read your tasks')
    expect(document.body.textContent).toContain('Let AI apps and agents change my tasks')
    expect(document.body.querySelector('button[type="submit"]')).toBeTruthy()
    expect(scopeBadge('agent')).toBe('AI app')
    await r.unmount()
  })
})
