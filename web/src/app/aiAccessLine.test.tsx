// @vitest-environment happy-dom
// OpenSpec change ai-settings-clarity, ai-settings "What AI may do".
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../lib/api'
import { resetAiAccess } from '../lib/aiAccess'
import type { AgentAccess, McpStatus } from '../lib/assistants'
import { setPeopleOn } from '../lib/peoplePrefs'
import { click, render, waitFor } from '../ui/test-utils'
import { AiAccessLine } from './AiAccessLine'

const mcp = (over: Partial<McpStatus> = {}): McpStatus => ({ enabled: true, writes_enabled: true, endpoint: 'https://todo.example/mcp', ...over })
const mine = (allow: boolean): AgentAccess => ({ allow_writes: allow, owner_allows_writes: true })
const answer = (c: HTMLElement) => c.querySelector('[data-ai-access]')?.getAttribute('data-ai-access')
const switchFor = (c: HTMLElement, label: string) =>
  [...c.querySelectorAll<HTMLElement>('[role="switch"]')].find((s) => s.closest('[data-setting-control]')?.parentElement?.textContent?.includes(label))

beforeEach(() => resetAiAccess())
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('What AI may do', () => {
  it('reads Nothing, Read your tasks or Read and change your tasks', async () => {
    const status = vi.spyOn(api, 'getMcpSettings').mockResolvedValue(mcp({ enabled: false }))
    const access = vi.spyOn(api, 'getAgentAccess').mockResolvedValue(mine(false))
    let r = await render(<AiAccessLine isOwner={false} />)
    await waitFor(() => answer(r.container) === 'none', 'nothing')
    expect(r.container.textContent).toContain('Nothing')
    expect(r.container.textContent).toContain('The server owner has not let AI apps connect')
    expect(r.container.querySelector('[role="switch"]')).toBeNull()
    await r.unmount()

    resetAiAccess()
    status.mockResolvedValue(mcp())
    r = await render(<AiAccessLine isOwner={false} />)
    await waitFor(() => answer(r.container) === 'read', 'read')
    expect(r.container.textContent).toContain('Read your tasks')
    expect(r.container.textContent).toContain('Your switch is off.')
    await r.unmount()

    resetAiAccess()
    access.mockResolvedValue(mine(true))
    r = await render(<AiAccessLine isOwner={false} />)
    await waitFor(() => answer(r.container) === 'change', 'change')
    expect(r.container.textContent).toContain('Read and change your tasks')
    await r.unmount()
  })

  it('a member whose owner keeps changes off gets no switch for it; the owner gets it in place', async () => {
    vi.spyOn(api, 'getMcpSettings').mockResolvedValue(mcp({ writes_enabled: false }))
    vi.spyOn(api, 'getAgentAccess').mockResolvedValue(mine(true))
    const member = await render(<AiAccessLine isOwner={false} />)
    await waitFor(() => answer(member.container) === 'read', 'read')
    expect(member.container.textContent).toContain('The server owner has not allowed changes')
    expect(switchFor(member.container, 'AI may change tasks')).toBeUndefined()
    await member.unmount()

    const setWrites = vi.spyOn(api, 'setMcpWrites').mockResolvedValue(mcp())
    const owner = await render(<AiAccessLine isOwner />)
    await waitFor(() => !!switchFor(owner.container, 'AI may change tasks'), 'the owner switch')
    await click(switchFor(owner.container, 'AI may change tasks')!)
    expect(setWrites).toHaveBeenCalledWith(true)
    await waitFor(() => answer(owner.container) === 'change', 'read and change')
    await owner.unmount()
  })

  it('turning on my switch in one place changes every line shown', async () => {
    vi.spyOn(api, 'getMcpSettings').mockResolvedValue(mcp())
    vi.spyOn(api, 'getAgentAccess').mockResolvedValue(mine(false))
    vi.spyOn(api, 'setAgentAccess').mockResolvedValue(mine(true))
    const r = await render(<><div data-one><AiAccessLine isOwner={false} /></div><div data-two><AiAccessLine isOwner={false} load={false} /></div></>)
    const one = () => r.container.querySelector<HTMLElement>('[data-one]')!
    const two = () => r.container.querySelector<HTMLElement>('[data-two]')!
    await waitFor(() => answer(two()) === 'read', 'both read')
    await click(switchFor(one(), 'Let AI apps and agents change my tasks')!)
    await waitFor(() => answer(two()) === 'change', 'the second line follows')
    await r.unmount()
  })

  it('asks about people only while the People space is on, and leaves changes alone', async () => {
    vi.spyOn(api, 'getMcpSettings').mockResolvedValue(mcp())
    vi.spyOn(api, 'getAgentAccess').mockResolvedValue({ ...mine(false), allow_people: false })
    const set = vi.spyOn(api, 'setAgentPeople').mockResolvedValue({ ...mine(false), allow_people: true })
    const r = await render(<AiAccessLine isOwner={false} />)
    await waitFor(() => answer(r.container) === 'read', 'read')
    expect(switchFor(r.container, 'Let AI apps see my people')).toBeUndefined()
    await setPeopleOn(true)
    await waitFor(() => !!switchFor(r.container, 'Let AI apps see my people'), 'the people switch')
    await click(switchFor(r.container, 'Let AI apps see my people')!)
    expect(set).toHaveBeenCalledWith(true)
    await waitFor(() => switchFor(r.container, 'Let AI apps see my people')?.getAttribute('aria-checked') === 'true', 'on')
    expect(answer(r.container)).toBe('read')
    await setPeopleOn(false)
    await r.unmount()
  })

  it('offline: the last answer, switches disabled', async () => {
    vi.spyOn(api, 'getMcpSettings').mockResolvedValue(mcp())
    vi.spyOn(api, 'getAgentAccess').mockResolvedValue(mine(false))
    const r = await render(<AiAccessLine isOwner={false} />)
    await waitFor(() => answer(r.container) === 'read', 'read')
    await r.unmount()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    window.dispatchEvent(new Event('offline'))
    const off = await render(<AiAccessLine isOwner={false} />)
    expect(answer(off.container)).toBe('read')
    expect(switchFor(off.container, 'Let AI apps and agents change my tasks')?.getAttribute('aria-disabled') ?? (switchFor(off.container, 'Let AI apps and agents change my tasks') as HTMLButtonElement)?.disabled.toString()).toBe('true')
    await off.unmount()
    window.dispatchEvent(new Event('online'))
  })
})
