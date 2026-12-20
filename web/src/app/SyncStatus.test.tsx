// sync-indicator-attention (#2132): nothing while sync is healthy (the brand line keeps its
// place), a warning for what recovers on its own, an error for what needs the person, each
// with words, a shaped icon and an accessible name, never the colour alone. A sync error's
// label is announced once and its details open in a popover.
// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, useSyncExternalStore } from 'react'
import { render, waitFor } from '../ui/test-utils'

let status = {
  state: 'idle' as string,
  pending: 0,
  lastSyncedAt: null as number | null,
  error: null as string | null,
  live: false,
  rejected: null,
}
let listeners: (() => void)[] = []
let syncRetries = 0
vi.mock('../lib/sync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/sync')>()
  return {
    ...actual,
    useSyncStatus: () => useSyncExternalStore(
      (fn: () => void) => { listeners.push(fn); return () => { listeners = listeners.filter((l) => l !== fn) } },
      () => status,
      () => status,
    ),
    requestSync: () => { syncRetries += 1 },
  }
})
const { SyncStatus, SyncStatusView, syncSeverity, syncStale, STALE_SYNC_MS } = await import('./SyncStatus')
const { ToastActionHost: Toast } = await import('./ToastActionHost')
const { bulkToast, hideActionToast, hideBulkToast, showBulkToast } = await import('./bulk/toastStore')

function setState(patch: Partial<typeof status>): void {
  status = { ...status, ...patch }
  for (const l of listeners) l()
}

beforeEach(() => {
  hideBulkToast()
  hideActionToast()
  listeners = []
  syncRetries = 0
  status = { state: 'idle', pending: 0, lastSyncedAt: null, error: null, live: false, rejected: null }
})

const BRAND = <span data-testid="brand">OpenTodo 1.0</span>
const button = () => document.querySelector<HTMLElement>('[data-sync-status]')
const attention = () => document.querySelector<HTMLElement>('[data-sync-attention]')?.dataset.syncAttention ?? null

describe('SyncStatus while sync is healthy', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }) })
  afterEach(() => { vi.useRealTimers() })
  const set = (patch: Partial<typeof status>) => act(() => setState(patch))

  it('shows nothing but its fallback while synced, syncing, re-syncing or uploading, however long changes wait online', async () => {
    const r = await render(<SyncStatus fallback={BRAND} />)
    for (const patch of [
      { state: 'idle', pending: 0 }, { state: 'syncing', pending: 0 }, { state: 'reseeding', pending: 0 },
      { state: 'syncing', pending: 3 }, { state: 'idle', pending: 3 },
    ]) {
      set({ ...patch, lastSyncedAt: Date.now() })
      act(() => { vi.advanceTimersByTime(60_000) })
      expect(button()).toBeNull()
      expect(document.querySelector('[data-testid="brand"]')).not.toBeNull()
      expect(document.querySelector('[role="alert"]')).toBeNull()
    }
    await r.unmount()
  })

  it('renders nothing at all without a fallback, in the icon rail too', async () => {
    setState({ state: 'idle', lastSyncedAt: Date.now() })
    const r = await render(<SyncStatus compact />)
    expect(r.container.textContent).toBe('')
    expect(button()).toBeNull()
    await r.unmount()
  })
})

describe('SyncStatus severity', () => {
  it('healthy, warning or error per state; a stale sync is a warning', () => {
    for (const state of ['idle', 'syncing', 'reseeding'] as const) expect(syncSeverity(state, false)).toBe('healthy')
    expect(syncSeverity('offline', false)).toBe('warning')
    expect(syncSeverity('idle', true)).toBe('warning')
    expect(syncSeverity('syncing', true)).toBe('warning')
    expect(syncSeverity('reseeding', true)).toBe('warning')
    // A demo's write budget refills by itself and the demo banner explains it; a server's limit waits for someone.
    expect(syncSeverity('limited', false, true)).toBe('warning')
    expect(syncSeverity('limited', false, false)).toBe('error')
    for (const state of ['error', 'unauthenticated', 'restricted', 'locked', 'limited'] as const) expect(syncSeverity(state, false)).toBe('error')
  })

  it('offline is a warning: the hourglass and the words take the fallback\'s place, named with the last sync', async () => {
    const r = await render(<SyncStatus fallback={BRAND} />)
    setState({ state: 'offline', pending: 2, lastSyncedAt: Date.now() - 60_000 })
    await waitFor(() => button() !== null, 'the warning')
    expect(document.querySelector('[data-testid="brand"]')).toBeNull()
    expect(attention()).toBe('warning')
    expect(button()!.textContent).toBe('Offline · 2 pending')
    expect(button()!.querySelector('svg.text-warning')).toBeTruthy()
    expect(button()!.getAttribute('aria-label')).toMatch(/^Offline · 2 pending\. Last synced /)
    expect(document.querySelector('[role="alert"]')).toBeNull()
    await r.unmount()
  })

  for (const [patch, words] of [
    [{ state: 'unauthenticated' }, 'Signed out'],
    [{ state: 'locked' }, 'Locked'],
    [{ state: 'restricted', pending: 2 }, 'Set up two-factor · 2 waiting'],
    [{ state: 'limited', pending: 2, error: 'Storage limit reached' }, 'Server limit · 2 waiting'],
    [{ state: 'error', error: 'A change could not be accepted and stays on this device.' }, 'Sync error'],
  ] as const) {
    it(`"${words}" is an error: the alert icon in the danger tone, with its words and detail in the name`, async () => {
      const r = await render(<SyncStatus fallback={BRAND} />)
      setState(patch)
      await waitFor(() => button() !== null, words)
      expect(attention()).toBe('error')
      expect(button()!.textContent).toBe(words)
      expect(button()!.querySelector('svg.text-danger')).toBeTruthy()
      const name = button()!.getAttribute('aria-label')!
      expect(name.startsWith(`${words}. `)).toBe(true)
      if (patch.state === 'locked') expect(name).toContain('encryption passphrase')
      await r.unmount()
    })
  }

  it('in the icon rail shows the icon alone, its words and detail in the name and the tooltip\'s place', async () => {
    const r = await render(<SyncStatus compact fallback={BRAND} />)
    setState({ state: 'offline', pending: 0 })
    await waitFor(() => button() !== null, 'the warning')
    expect(button()!.textContent).toBe('')
    expect(button()!.querySelector('svg')).toBeTruthy()
    expect(button()!.getAttribute('aria-label')).toMatch(/^Offline\. Not synced yet$/)
    await r.unmount()
  })

  it('takes the brand line\'s one-line slot, so nothing moves when it appears', async () => {
    const r = await render(<SyncStatus />)
    setState({ state: 'offline' })
    await waitFor(() => button() !== null, 'the warning')
    expect(button()!.className).toContain('h-6')
    expect(button()!.className).toContain('touch-target')
    await r.unmount()
  })
})

describe('SyncStatusView', () => {
  const now = Date.UTC(2026, 11, 1, 12, 0)
  const shown = { state: 'idle' as const, pending: 0, lastSyncedAt: now - 60_000, error: null, retrying: false }

  it('a demo\'s used-up budget is a warning with its words; a server\'s limit stays an error', async () => {
    const r = await render(<SyncStatusView status={{ ...shown, state: 'limited', pending: 2 }} now={now} demo />)
    expect(attention()).toBe('warning')
    expect(button()!.textContent).toBe('Demo limit · 2 waiting')
    expect(button()!.querySelector('svg.text-warning')).toBeTruthy()
    await r.unmount()
    const server = await render(<SyncStatusView status={{ ...shown, state: 'limited', pending: 2 }} now={now} />)
    expect(attention()).toBe('error')
    expect(button()!.textContent).toBe('Server limit · 2 waiting')
    await server.unmount()
  })

  it('expanded, the tooltip carries only a detail the visible words do not say; the rail\'s carries the words', async () => {
    const stale = { ...shown, lastSyncedAt: now - 3_600_000 }
    const r = await render(<SyncStatusView status={stale} now={now} />)
    expect(button()!.textContent).toMatch(/^Not synced since/)
    expect(button()!.hasAttribute('data-tip')).toBe(false)
    await r.unmount()
    const offline = await render(<SyncStatusView status={{ ...shown, state: 'offline' }} now={now} />)
    expect(button()!.getAttribute('data-tip')).toMatch(/^Last synced /)
    await offline.unmount()
    const rail = await render(<SyncStatusView status={stale} now={now} compact />)
    expect(button()!.getAttribute('data-tip')).toMatch(/^Not synced since/)
    await rail.unmount()
  })

  it('a reseed that has not synced for 15 minutes reads as stale', async () => {
    const r = await render(<SyncStatusView status={{ ...shown, state: 'reseeding', lastSyncedAt: now - 3_600_000 }} now={now} fallback={BRAND} />)
    expect(attention()).toBe('warning')
    expect(button()!.textContent).toMatch(/^Not synced since/)
    await r.unmount()
  })
})

describe('SyncStatus in error state', () => {
  const message = 'The server refused the exchange: bad cursor'

  it('announces the failure once with a fixed sentence and keeps the detail in the name', async () => {
    const r = await render(<SyncStatus />)
    setState({ state: 'error', error: message })
    await waitFor(() => document.querySelector('[role="alert"]') !== null, 'the visible error')
    const alert = document.querySelector('[role="alert"]')!
    // The live region holds a fixed sentence, so a changed detail is not announced again.
    expect(alert.textContent).toBe('Sync error')
    expect(button()!.getAttribute('aria-label')).toBe(`Sync error. ${message}`)
    setState({ error: 'The server refused the exchange: other' })
    await waitFor(() => button()!.getAttribute('aria-label')!.includes(': other'), 'the new detail')
    expect(document.querySelector('[role="alert"]')).toBe(alert)
    expect(button()!.textContent).toBe('Sync error')
    await r.unmount()
  })

  for (const compact of [false, true]) {
    it(`sync details offer Copy and Retry and close on recovery${compact ? ' (icon rail)' : ''}`, async () => {
      const writeText = vi.fn(async () => {})
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
      const r = await render(<SyncStatus compact={compact} />)
      setState({ state: 'error', error: message, pending: 2 })
      await waitFor(() => button() !== null, 'the error')
      act(() => { button()!.click() })
      await waitFor(() => document.querySelector('[data-sync-popover]') !== null, 'the details popover')
      expect(document.querySelector('[data-sync-popover-detail]')!.textContent).toBe(message)
      expect([...document.querySelectorAll('[data-sync-popover] button')].map((b) => b.textContent)).toEqual(['Copy', 'Retry'])
      expect(document.querySelector('[data-sync-popover-diagnostics]')!.textContent).toContain('Pending changes: 2')

      act(() => { document.querySelector<HTMLButtonElement>('[data-sync-copy]')!.click() })
      await waitFor(() => document.querySelector('[data-sync-copy]')!.textContent === 'Copied', 'copied feedback')
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Pending changes: 2'))
      expect(writeText.mock.calls.flat()).not.toContainEqual(expect.stringContaining(message))

      act(() => { document.querySelector<HTMLButtonElement>('[data-sync-retry]')!.click() })
      expect(syncRetries).toBe(1)

      act(() => setState({ state: 'syncing', error: null }))
      expect(document.querySelector('[data-sync-popover-detail]')!.textContent).toBe(message)
      act(() => setState({ state: 'idle', pending: 0, lastSyncedAt: Date.now() }))
      await waitFor(() => document.querySelector('[data-sync-popover]') === null, 'popover closed on recovery')
      act(() => setState({ state: 'error', error: message }))
      expect(button()!.getAttribute('aria-expanded')).toBeNull()
      expect(document.querySelector('[data-sync-popover]')).toBeNull()
      await r.unmount()
    })
  }

  it('a click keeps an Undo offer that is showing', async () => {
    const r = await render(<><SyncStatus compact /><Toast /></>)
    showBulkToast('Moved 1 task to the Trash', 'undo-1')
    setState({ state: 'error', error: message })
    await waitFor(() => document.querySelector('[role="alert"]') !== null, 'the error')
    act(() => { button()!.click() })
    await waitFor(() => document.querySelector('[data-sync-popover]') !== null, 'the details popover')
    expect(bulkToast()?.undoId).toBe('undo-1')
    expect(document.querySelector('[data-sync-popover-detail]')!.textContent).toBe(message)
    hideBulkToast()
    await r.unmount()
  })
})

// sync-retry-keeps-words (#1941): every exchange publishes `syncing` before its outcome (exchange in
// lib/sync.ts), so a retry from a state that needs attention must not hide its words.
describe('SyncStatus while a sync retries a state that needs attention', () => {
  const set = (patch: Partial<typeof status>) => act(() => setState(patch))
  const message = 'The server refused the exchange: bad cursor'

  for (const [settled, words, severity] of [
    [{ state: 'error', error: message, pending: 0 }, 'Sync error', 'error'],
    [{ state: 'offline', error: null, pending: 2 }, 'Offline · 2 pending', 'warning'],
    [{ state: 'limited', error: 'Storage limit reached', pending: 2 }, 'Server limit · 2 waiting', 'error'],
  ] as const) {
    it(`keeps "${words}" beside a pulsing icon through each retry`, async () => {
      const r = await render(<SyncStatus fallback={BRAND} />)
      set(settled)
      expect(button()!.textContent).toBe(words)
      for (let retry = 0; retry < 3; retry++) {
        set({ state: 'syncing', error: null })
        expect(button()!.textContent).toBe(words)
        expect(attention()).toBe(severity)
        expect(button()!.querySelector('.animate-pulse')).toBeTruthy()
        set(settled)
        expect(button()!.textContent).toBe(words)
        expect(button()!.querySelector('.animate-pulse')).toBeNull()
      }
      await r.unmount()
    })
  }

  it('keeps one announcement and the detail while a failed sync retries', async () => {
    const r = await render(<SyncStatus />)
    set({ state: 'error', error: message })
    const alert = document.querySelector('[role="alert"]')
    set({ state: 'syncing', error: null })
    expect(document.querySelector('[role="alert"]')).toBe(alert)
    expect(button()!.getAttribute('aria-label')).toContain(message)
    await r.unmount()
  })

  it('a retry that succeeds gives the slot back to the fallback', async () => {
    const r = await render(<SyncStatus fallback={BRAND} />)
    set({ state: 'offline', pending: 2 })
    set({ state: 'syncing' })
    expect(button()).not.toBeNull()
    set({ state: 'idle', pending: 0, lastSyncedAt: Date.now() })
    expect(button()).toBeNull()
    // The next routine sync starts from synced, so it stays hidden.
    set({ state: 'syncing' })
    expect(button()).toBeNull()
    expect(document.querySelector('[data-testid="brand"]')).not.toBeNull()
    await r.unmount()
  })
})

// sync-leader-takeover D4: data that stopped arriving without an error never reads as synced.
describe('SyncStatus when the sync went quiet', () => {
  it('says "Not synced since" once the last sync is older than the threshold, in idle or syncing', () => {
    const now = Date.UTC(2026, 10, 16, 12, 0)
    expect(syncStale('idle', now - STALE_SYNC_MS + 60_000, now)).toBe(false)
    expect(syncStale('idle', now - STALE_SYNC_MS - 60_000, now)).toBe(true)
    expect(syncStale('syncing', now - 3_600_000, now)).toBe(true)
    // A reseed after a restore that has not landed a sync for as long is stale too.
    expect(syncStale('reseeding', now - 3_600_000, now)).toBe(true)
    expect(syncStale('reseeding', now - 60_000, now)).toBe(false)
    // A tab that never synced: counted from when it opened.
    expect(syncStale('idle', null, now, now - 60_000)).toBe(false)
    expect(syncStale('idle', null, now, now - STALE_SYNC_MS - 60_000)).toBe(true)
    // States that already say what is wrong keep their own words.
    for (const state of ['error', 'offline', 'unauthenticated', 'locked', 'restricted', 'limited']) expect(syncStale(state, now - 3_600_000, now)).toBe(false)
  })

  it('an hour without a sync while online turns into a named warning, pending changes or not', async () => {
    setState({ state: 'idle', error: null, pending: 3, lastSyncedAt: Date.now() - 3_600_000 })
    const r = await render(<SyncStatus fallback={BRAND} />)
    await waitFor(() => button() !== null, 'the stale warning')
    expect(attention()).toBe('warning')
    expect(button()!.textContent).toMatch(/^Not synced since/)
    expect(button()!.querySelector('svg.text-warning')).toBeTruthy()
    expect(button()!.getAttribute('aria-label')).toMatch(/^Not synced since/)
    await r.unmount()
  })
})
