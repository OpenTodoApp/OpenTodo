// @vitest-environment happy-dom
// Copying the recovery key in Settings → End-to-end encryption (OpenSpec e2ee, issue 525):
// "Copied" only once the key is on the clipboard, never for a later key, and a copy that
// settles after Cancel does not bring the key back.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { copyText } from '../lib/clipboard'
import type { EncryptionSnapshot } from '../lib/e2ee'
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

beforeEach(() => {
  clipboard.mockReset()
  clipboard.mockResolvedValue(undefined)
})
afterEach(() => { document.body.innerHTML = '' })

const buttonNamed = (c: HTMLElement, name: string) => [...c.querySelectorAll('button')].find((b) => b.textContent === name)
const recoveryKey = (c: HTMLElement) => c.querySelector('[data-recovery-key]')?.textContent ?? null

async function showKey(c: HTMLElement) {
  await click(buttonNamed(c, 'Set up encryption')!)
  await type(c.querySelector<HTMLInputElement>('[name="enable-new"]')!, 'correct horse battery')
  await type(c.querySelector<HTMLInputElement>('[name="enable-confirm"]')!, 'correct horse battery')
  await click(buttonNamed(c, 'Next')!)
  await waitFor(() => recoveryKey(c) !== null, 'the recovery key')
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
