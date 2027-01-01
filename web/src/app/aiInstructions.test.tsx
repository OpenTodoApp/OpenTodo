// @vitest-environment happy-dom
// OpenSpec change mcp-custom-instructions, mcp-server "Custom instructions".
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetAiAccess } from '../lib/aiAccess'
import { api, ApiError } from '../lib/api'
import type { AgentAccess } from '../lib/assistants'
import { click, render, type, waitFor } from '../ui/test-utils'
import { AiInstructions, MAX_INSTRUCTIONS } from './AiInstructions'
import { AssistantsView } from './AssistantsPanel'

const access = (instructions?: string): AgentAccess => ({ allow_writes: true, owner_allows_writes: true, ...(instructions === undefined ? {} : { instructions }) })
const field = (c: HTMLElement) => c.querySelector<HTMLTextAreaElement>('[data-ai-instructions]')!
const bar = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-save-bar]')
const button = (c: HTMLElement, label: string) => [...c.querySelectorAll('button')].find((b) => b.textContent === label)!

beforeEach(() => resetAiAccess())
afterEach(() => { vi.restoreAllMocks() })

describe('Instructions for AI apps', () => {
  it('saves the text and shows what the server kept', async () => {
    const save = vi.spyOn(api, 'setAgentInstructions').mockResolvedValue(access('Start with a verb.'))
    const r = await render(<AiInstructions saved="" connected encrypted={false} />)
    expect(bar(r.container)).toBeNull()
    await type(field(r.container), 'Start with a verb.  ')
    await click(button(r.container, 'Save'))
    await waitFor(() => field(r.container).value === 'Start with a verb.', 'the kept text')
    expect(save).toHaveBeenCalledWith('Start with a verb.  ')
    await r.unmount()
  })

  it('refuses a text that is too long, saying by how much', async () => {
    const save = vi.spyOn(api, 'setAgentInstructions')
    const r = await render(<AiInstructions saved="" connected encrypted={false} />)
    await type(field(r.container), 'è'.repeat(MAX_INSTRUCTIONS + 2))
    expect(r.container.textContent).toContain('2 characters too long')
    expect(button(r.container, 'Save').disabled).toBe(true)
    await type(field(r.container), '👍'.repeat(MAX_INSTRUCTIONS))
    expect(r.container.textContent).not.toContain('too long')
    expect(save).not.toHaveBeenCalled()
    await r.unmount()
  })

  it('keeps the draft and says why when a save fails', async () => {
    vi.spyOn(api, 'setAgentInstructions').mockRejectedValue(new ApiError(400, 'invalid_input', 'instructions: at most 1000 characters'))
    const r = await render(<AiInstructions saved="Old" connected encrypted={false} />)
    await type(field(r.container), 'New')
    await click(button(r.container, 'Save'))
    await waitFor(() => !!bar(r.container)?.textContent?.includes('at most 1000 characters'), 'the reason')
    expect(field(r.container).value).toBe('New')
    await click(button(r.container, 'Discard'))
    expect(field(r.container).value).toBe('Old')
    await r.unmount()
  })

  it('is on the page while AI apps may connect, disabled offline, with a note for encrypted accounts', async () => {
    const noop = () => {}
    const page = (over: { enabled?: boolean; connected?: boolean; access?: AgentAccess }) => render(
      <AssistantsView isOwner={false} connected={over.connected ?? true} status={{ enabled: over.enabled ?? true, endpoint: 'https://todo.example/mcp' }}
        access={over.access ?? access('Mine')} busy={false} error={null} secret={null} copied={null}
        onToggle={noop} onToggleWrites={noop} onToggleAccess={noop} onCreateToken={noop} onCopy={noop} onDismissSecret={noop} />)
    let r = await page({ connected: false })
    expect(field(r.container).value).toBe('Mine')
    expect(field(r.container).disabled).toBe(true)
    expect(r.container.textContent).not.toContain('Not end-to-end encrypted')
    await r.unmount()
    r = await render(<AiInstructions saved="" connected encrypted />)
    expect(r.container.textContent).toContain('Not end-to-end encrypted: the server stores this text')
    await r.unmount()
    // Off, or a server from before the setting.
    for (const over of [{ enabled: false }, { access: access() }]) {
      r = await page(over)
      expect(field(r.container)).toBeNull()
      await r.unmount()
    }
  })
})
