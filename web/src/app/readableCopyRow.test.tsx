// @vitest-environment happy-dom
// Settings → Data → Readable copy (OpenSpec change readable-export, design D4):
// an encrypted account confirms every unencrypted file first; others download at once.
import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { click, render, waitFor } from '../ui/test-utils'

const downloads = vi.hoisted(() => ({ calls: [] as string[], missing: 0, unsynced: 0, untitled: 0, result: 'saved' }))
vi.mock('../lib/readableExport', () => ({
  downloadReadable: async (kind: string) => {
    downloads.calls.push(kind)
    return { result: downloads.result, missing: downloads.missing, unsynced: downloads.unsynced, untitled: downloads.untitled }
  },
}))
import { ReadableCopyRow } from './DataSettings'

const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!
const dialog = () => document.querySelector('[data-testid="confirm-dialog"]')

describe('ReadableCopyRow', () => {
  it('warns before an unencrypted file of an encrypted account, and Cancel downloads nothing', async () => {
    downloads.calls.length = 0
    const { unmount } = await render(<ReadableCopyRow encrypted unlocked offline={false} />)
    await click(button('Tasks (CSV)'))
    await waitFor(() => !!dialog(), 'the warning')
    expect(dialog()?.textContent).toContain('This file is not encrypted. Anyone who has it can read your tasks and notes.')
    expect(downloads.calls).toEqual([])
    await click(button('Cancel'))
    await waitFor(() => !dialog(), 'closed')
    expect(downloads.calls).toEqual([])
    await click(button('JSON'))
    await waitFor(() => !!dialog(), 'the warning again')
    await click([...dialog()!.querySelectorAll('button')].find((b) => b.textContent === 'Download')!)
    await waitFor(() => downloads.calls.length > 0, 'downloaded')
    expect(downloads.calls).toEqual(['json'])
    await unmount()
  })

  it('downloads CSV at once for an account without encryption, which has no readable JSON button', async () => {
    downloads.calls.length = 0
    downloads.missing = 0
    const { unmount } = await render(<ReadableCopyRow encrypted={false} unlocked={false} offline={false} />)
    expect(button('JSON')).toBeUndefined()
    await click(button('Notes (CSV)'))
    await waitFor(() => downloads.calls.length > 0, 'downloaded')
    expect(dialog()).toBeNull()
    expect(downloads.calls).toEqual(['notes'])
    await unmount()
  })

  it('says how many values it left out', async () => {
    downloads.missing = 2
    const { unmount } = await render(<ReadableCopyRow encrypted={false} unlocked={false} offline={false} />)
    await click(button('Tasks (CSV)'))
    await waitFor(() => document.body.textContent!.includes('2 values could not be read on this device and were left out.'), 'the count')
    downloads.missing = 0
    await unmount()
  })

  it('says to sync first and counts untitled tasks', async () => {
    downloads.unsynced = 3
    downloads.untitled = 1
    const { unmount } = await render(<ReadableCopyRow encrypted={false} unlocked={false} offline={false} />)
    await click(button('Tasks (CSV)'))
    await waitFor(() => document.body.textContent!.includes('3 items on this device are not on the server yet and are not in the file. Sync first.'), 'sync first')
    expect(document.body.textContent).toContain('1 task without a title was left out.')
    downloads.unsynced = 0
    downloads.untitled = 0
    await unmount()
  })

  it('says nothing when the file was not saved', async () => {
    downloads.missing = 2
    downloads.result = 'cancelled'
    downloads.calls.length = 0
    const { unmount } = await render(<ReadableCopyRow encrypted={false} unlocked={false} offline={false} />)
    await click(button('Tasks (CSV)'))
    await waitFor(() => downloads.calls.length > 0 && !button('Tasks (CSV)').hasAttribute('aria-busy'), 'settled')
    expect(document.body.textContent).not.toContain('could not be read')
    downloads.missing = 0
    downloads.result = 'saved'
    await unmount()
  })

  it('is disabled while locked or offline', async () => {
    const locked = await render(<ReadableCopyRow encrypted unlocked={false} offline={false} />)
    expect(button('JSON').disabled).toBe(true)
    expect(document.body.textContent).toContain('Unlock this device first.')
    await locked.unmount()
    const offline = await render(<ReadableCopyRow encrypted={false} unlocked={false} offline />)
    expect(button('Tasks (CSV)').disabled).toBe(true)
    expect(document.body.textContent).toContain('Needs a connection.')
    await offline.unmount()
  })
})
