// @vitest-environment happy-dom
// The one-line demo banner (OpenSpec change lean-chrome D2, demo-mode "Demo sign-in
// and banner"): the idle lifetime from the device's demo record, Learn more opening the help screen `demo`, and the write-limit notice
// taking the line's place. Nothing is written to the account.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../lib/db'
import { setDemo } from '../lib/demo'
import { closeHelp, useHelpRequest } from '../lib/helpRequest'
import type { DemoInfo } from '../lib/types'
import { click, render, waitFor } from '../ui/test-utils'
import { DemoBanner } from './DemoBanner'

const info: DemoInfo = { token: '', sandboxHours: { idle: 3, max: 24 }, resetsAt: 0 }
let lastHelp: string | null = null
function HelpSpy() { lastHelp = useHelpRequest()?.screen ?? null; return null }
const banner = () => document.querySelector<HTMLElement>('[data-testid="demo-banner"]')

beforeEach(async () => {
  await db.delete()
  await db.open()
  localStorage.clear()
  setDemo(info)
})
afterEach(() => {
  setDemo(null)
  closeHelp()
})

describe('demo banner', () => {
  it('is one line: the lead, the second sentence and Learn more hidden below 640 px, Details and no way to dismiss it, nothing that wraps', async () => {
    const r = await render(<DemoBanner />)
    const b = banner()!
    expect(b.getAttribute('role')).toBe('status')
    expect(b.className).toContain('whitespace-nowrap')
    expect(b.className).toContain('flex')
    const line = b.querySelector('[data-demo-line]')!
    expect(line.className).toContain('truncate')
    expect(line.textContent).toBe("Demo: private sandbox, deleted after 3 h of inactivity. Don't store anything personal.")
    expect(line.querySelector('span.hidden.sm\\:inline')!.textContent).toBe(" Don't store anything personal.")
    // One row: no block-level second line inside the strip.
    expect(b.querySelectorAll(':scope > p')).toHaveLength(1)
    expect(b.querySelector('[data-demo-learn-more]')!.textContent).toBe('Learn more')
    expect(b.querySelector('[data-demo-details]')!.getAttribute('aria-label')).toBe('Details')
    expect([...b.querySelectorAll('button')].map((x) => x.textContent || x.getAttribute('aria-label'))).toEqual(['Learn more', 'Details'])
    await r.unmount()
  })

  it('leads to the website in a new tab, also while the write limit is reached', async () => {
    const r = await render(<DemoBanner />)
    const link = () => banner()!.querySelector<HTMLAnchorElement>('[data-testid="demo-website"]')!
    expect(link().textContent).toBe('open-todo.app')
    expect(link().getAttribute('href')).toBe('https://open-todo.app')
    expect(link().target).toBe('_blank')
    expect(link().rel).toBe('noopener noreferrer')
    await r.rerender(<DemoBanner notice="This demo sandbox reached its limit of changes." />)
    expect(link().getAttribute('href')).toBe('https://open-todo.app')
    await r.unmount()
  })

  it('Learn more in Details, for a phone, opens the guide and closes the dialog', async () => {
    const r = await render(<><DemoBanner /><HelpSpy /></>)
    await click(banner()!.querySelector('[data-demo-details]')!)
    await waitFor(() => !!document.querySelector('[data-testid="demo-details"]'), 'the details dialog')
    await click(document.querySelector('[data-testid="demo-details"] [data-learn-more]')!)
    expect(lastHelp).toBe('demo')
    await waitFor(() => !document.querySelector('[data-testid="demo-details"]'), 'the dialog closed')
    await r.unmount()
  })

  it('Learn more opens the help screen demo', async () => {
    const r = await render(<><DemoBanner /><HelpSpy /></>)
    await click(banner()!.querySelector('[data-demo-learn-more]')!)
    expect(lastHelp).toBe('demo')
    await r.unmount()
  })

  it('Details shows the full text in a dialog', async () => {
    const r = await render(<DemoBanner />)
    await click(banner()!.querySelector('[data-demo-details]')!)
    await waitFor(() => !!document.querySelector('[data-testid="demo-details"]'), 'the details dialog')
    const dialog = document.querySelector('[data-testid="demo-details"]')!
    expect(dialog.textContent).toContain('3 hours of inactivity')
    expect(dialog.textContent).toContain('24 hours after it was created')
    expect(dialog.textContent).toContain('nightly reset')
    expect(dialog.textContent).toContain("Don't store anything personal.")
    await r.unmount()
  })

  it('shows the write-limit notice in its place, and the line again once writes are accepted', async () => {
    const r = await render(<DemoBanner notice="This demo sandbox reached its limit of changes." />)
    expect(banner()!.querySelector('[data-testid="demo-limit"]')!.textContent).toContain('reached its limit')
    expect(banner()!.querySelector('[data-demo-line]')).toBeNull()
    await r.rerender(<DemoBanner />)
    expect(banner()!.querySelector('[data-demo-line]')).not.toBeNull()
    await r.unmount()
  })
})
