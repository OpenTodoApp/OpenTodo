// @vitest-environment happy-dom
// The recovery step in Settings → End-to-end encryption (OpenSpec e2ee, issue 525):
// "Copied" only once the key is on the clipboard, never for a later key; a copy or a key
// derivation that settles after Cancel does not bring a key back; Cancel forgets the
// prepared key material.
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { copyText } from '../lib/clipboard'
import { prepareEnable, type EncryptionSnapshot, type PreparedEnable } from '../lib/e2ee'
import { click, flush, render, type, waitFor } from '../ui/test-utils'
import { EncryptionPanel } from './EncryptionPanel'

const off: EncryptionSnapshot = { enabled: false, unlocked: false, keyVersion: 0, migration: null, updateRequired: false, recordMissing: false }
let keys = 0

vi.mock('../lib/clipboard', () => ({ copyText: vi.fn(async () => undefined) }))
vi.mock('../lib/e2ee', async (orig) => ({
  ...(await orig<typeof import('../lib/e2ee')>()),
  useEncryption: () => off,
  prepareEnable: vi.fn(async () => ({ record: {}, key: {}, recoveryKey: `KEY-${++keys}` })),
}))
const clipboard = vi.mocked(copyText)
const prepare = vi.mocked(prepareEnable)

beforeEach(() => {
  clipboard.mockReset()
  clipboard.mockResolvedValue(undefined)
})
afterEach(() => { document.body.innerHTML = '' })

const buttonNamed = (c: HTMLElement, name: string) => [...c.querySelectorAll('button')].find((b) => b.textContent === name)
const recoveryKey = (c: HTMLElement) => c.querySelector('[data-recovery-key]')?.textContent ?? null

async function submitPassphrase(c: HTMLElement) {
  await click(buttonNamed(c, 'Set up encryption')!)
  await type(c.querySelector<HTMLInputElement>('[name="enable-new"]')!, 'correct horse battery')
  await type(c.querySelector<HTMLInputElement>('[name="enable-confirm"]')!, 'correct horse battery')
  await click(buttonNamed(c, 'Next')!)
}

async function showKey(c: HTMLElement) {
  await submitPassphrase(c)
  await waitFor(() => recoveryKey(c) !== null, 'the recovery key')
}

// Every hook value of the committed tree under `container` (React's own fields, test only).
function stateValues(container: HTMLElement): unknown[] {
  const rootKey = Object.keys(container).find((k) => k.startsWith('__reactContainer$'))!
  type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedState: unknown; stateNode: { current?: Fiber } | null }
  const out: unknown[] = []
  const walk = (f: Fiber | null) => {
    for (; f; f = f.sibling) {
      for (let h = f.memoizedState as { memoizedState?: unknown; next?: unknown } | null; h && typeof h === 'object' && 'next' in h; h = h.next as typeof h) out.push(h.memoizedState)
      walk(f.child)
    }
  }
  walk(((container as unknown as Record<string, Fiber>)[rootKey].stateNode!.current!))
  return out
}

describe('copying the recovery key', () => {
  it('says Copied once it is on the clipboard, and not for the next key', async () => {
    const { container: c } = await render(<EncryptionPanel />)
    await showKey(c)
    const first = recoveryKey(c)!
    await click(buttonNamed(c, 'Copy recovery key')!)
    await waitFor(() => !!buttonNamed(c, 'Copied'), 'Copied')
    expect(clipboard).toHaveBeenCalledWith(first)
    await click(buttonNamed(c, 'Cancel')!)
    await showKey(c)
    expect(recoveryKey(c)).not.toBe(first)
    expect(buttonNamed(c, 'Copy recovery key')).toBeDefined()
  })

  it('stays on Copy recovery key when the clipboard refuses', async () => {
    clipboard.mockRejectedValue(new Error('refused'))
    const { container: c } = await render(<EncryptionPanel />)
    await showKey(c)
    await click(buttonNamed(c, 'Copy recovery key')!)
    await waitFor(() => clipboard.mock.calls.length === 1, 'the copy')
    expect(buttonNamed(c, 'Copied')).toBeUndefined()
    expect(buttonNamed(c, 'Copy recovery key')).toBeDefined()
  })

  it('a copy that settles after Cancel does not show the key again', async () => {
    let settle = () => {}
    clipboard.mockImplementation(() => new Promise<void>((r) => { settle = r }))
    const { container: c } = await render(<EncryptionPanel />)
    await showKey(c)
    await click(buttonNamed(c, 'Copy recovery key')!)
    await click(buttonNamed(c, 'Cancel')!)
    expect(recoveryKey(c)).toBeNull()
    settle()
    await waitFor(() => !!buttonNamed(c, 'Set up encryption'), 'the idle card')
    await flush()
    expect(recoveryKey(c)).toBeNull()
  })
})

describe('cancelling the recovery step', () => {
  it('a key derivation that settles after Cancel shows no recovery key', async () => {
    let settle = (_: PreparedEnable) => {}
    prepare.mockImplementationOnce(() => new Promise<PreparedEnable>((r) => { settle = r }))
    const { container: c } = await render(<EncryptionPanel />)
    await submitPassphrase(c)
    await waitFor(() => !!buttonNamed(c, 'Deriving keys…'), 'Deriving keys…')
    await click(buttonNamed(c, 'Cancel')!)
    await waitFor(() => !!buttonNamed(c, 'Set up encryption'), 'the idle card')
    await act(async () => settle({ record: {}, key: {}, recoveryKey: 'LATE-KEY' } as unknown as PreparedEnable))
    await flush()
    expect(recoveryKey(c)).toBeNull()
    expect(c.textContent).not.toContain('LATE-KEY')
    expect(buttonNamed(c, 'Set up encryption')).toBeDefined()
  })

  it('Cancel forgets the prepared key material', async () => {
    const prepared = { record: {}, key: {}, recoveryKey: 'HELD-KEY' } as unknown as PreparedEnable
    prepare.mockResolvedValueOnce(prepared)
    const { container: c } = await render(<EncryptionPanel />)
    await showKey(c)
    expect(stateValues(c)).toContain(prepared)
    await click(buttonNamed(c, 'Cancel')!)
    await waitFor(() => !!buttonNamed(c, 'Set up encryption'), 'the idle card')
    expect(stateValues(c)).not.toContain(prepared)
  })
})
