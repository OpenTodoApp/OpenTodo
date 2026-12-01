// A sync error is visible without hover (audit fix 3): the pill keeps its label in
// compact mode; the detail wraps beside it when expanded and, in the icon rail, is
// announced and shown in a toast on tap; other states keep the quiet pill.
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
vi.mock('../lib/sync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/sync')>()
  return {
    ...actual,
    useSyncStatus: () => useSyncExternalStore(
      (fn: () => void) => { listeners.push(fn); return () => { listeners = listeners.filter((l) => l !== fn) } },
      () => status,
      () => status,
    ),
    requestSync: () => {},
  }
})
const { SyncStatus, syncStale, STALE_SYNC_MS, PENDING_GRACE_MS } = await import('./SyncStatus')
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
  status = { state: 'idle', pending: 0, lastSyncedAt: null, error: null, live: false, rejected: null }
})

describe('SyncStatus in error state', () => {
  const message = 'The server refused the exchange: bad cursor'

  it('announces the failure once and keeps the detail readable beside the pill when expanded', async () => {
    const r = await render(<SyncStatus />)
    setState({ state: 'error', error: message })
    await waitFor(() => document.querySelector('[role="alert"]') !== null, 'the visible error')
    const alert = document.querySelector('[role="alert"]')!
    // The live region holds a fixed sentence, so a changed detail is not announced again.
    expect(alert.textContent).toBe('Sync error')
    const detail = [...document.querySelectorAll('p')].find((p) => p.textContent === message)!
    expect(detail.className).toContain('line-clamp-2')
    expect(detail.className).toContain('break-words')
    expect(detail.className).not.toContain('truncate')
    expect(detail.className).not.toContain('sr-only')
    setState({ error: 'The server refused the exchange: other' })
    await waitFor(() => document.body.textContent!.includes(': other'), 'the new detail')
    expect(document.querySelector('[role="alert"]')!.textContent).toBe('Sync error')
    const pill = document.querySelector('[data-sync-status="error"]')!
    expect(pill.textContent).toContain('Sync error')
    await r.unmount()
  })

  it('in the icon rail keeps the detail for assistive technology and shows it in a toast on tap', async () => {
    const r = await render(<><SyncStatus compact /><Toast /></>)
    setState({ state: 'error', error: message })
    await waitFor(() => document.querySelector('[role="alert"]') !== null, 'the error')
    const detail = [...document.querySelectorAll('p')].find((p) => p.textContent === message)!
    expect(detail.className).toContain('sr-only')
    const pill = document.querySelector<HTMLButtonElement>('[data-sync-status="error"]')!
    expect(pill.getAttribute('aria-label')).toContain('bad cursor')
    pill.click()
    await waitFor(() => document.body.textContent!.split(message).length > 2, 'the toast with the full sentence')
    await r.unmount()
  })

  it('a tap in the icon rail keeps an Undo offer that is showing', async () => {
    const r = await render(<><SyncStatus compact /><Toast /></>)
    showBulkToast('Moved 1 task to the Trash', 'undo-1')
    setState({ state: 'error', error: message })
    await waitFor(() => document.querySelector('[role="alert"]') !== null, 'the error')
    document.querySelector<HTMLButtonElement>('[data-sync-status="error"]')!.click()
    // The detail waits behind the offer (ToastActionHost) instead of replacing it.
    expect(bulkToast()?.undoId).toBe('undo-1')
    hideBulkToast()
    await waitFor(() => document.body.textContent!.split(message).length > 2, 'the detail once the offer is gone')
    await r.unmount()
  })

  it('stays a quiet dot while synced', async () => {
    const r = await render(<SyncStatus compact />)
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(document.querySelector('[data-sync-status="idle"]')).not.toBeNull()
    await r.unmount()
  })
})

// #1941: a routine sync with nothing pending keeps the quiet dot, so the footer does
// not switch between words and the dot on every sync.
describe('SyncStatus while a routine sync runs', () => {
  it('shows the pulsing dot alone, before, during and after the sync, and keeps the words in its name', async () => {
    const r = await render(<SyncStatus />)
    const button = () => document.querySelector<HTMLElement>('[data-sync-status]')!
    for (const state of ['idle', 'syncing', 'idle', 'syncing']) {
      setState({ state, lastSyncedAt: Date.now() })
      await waitFor(() => button().dataset.syncStatus === state, state)
      expect(button().querySelector('.ui-whole')).toBeNull()
      expect(button().textContent).toBe('')
    }
    expect(button().querySelector('.animate-pulse')).toBeTruthy()
    expect(button().getAttribute('aria-label')).toMatch(/^Syncing…/)
    await r.unmount()
  })
})

// sync-pending-grace (#1941): an edit publishes one pending change and uploads a moment later;
// the words wait PENDING_GRACE_MS, so quick uploads keep the quiet dot and waiting changes are named.
describe('SyncStatus while changes are pending online', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }) })
  afterEach(() => { vi.useRealTimers() })
  const button = () => document.querySelector<HTMLElement>('[data-sync-status]')!
  const set = (patch: Partial<typeof status>) => act(() => setState(patch))
  const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

  it('an edit that uploads within the grace keeps the quiet dot, with "1 pending" in its name', async () => {
    const r = await render(<SyncStatus />)
    for (let edit = 0; edit < 5; edit++) {
      set({ state: 'syncing', pending: 1, lastSyncedAt: Date.now() })
      expect(button().textContent).toBe('')
      expect(button().getAttribute('aria-label')).toMatch(/^1 pending/)
      advance(PENDING_GRACE_MS - 1_000)
      expect(button().textContent).toBe('')
      set({ state: 'idle', pending: 0, lastSyncedAt: Date.now() })
      expect(button().textContent).toBe('')
      // The grace starts again with the next edit, not from the first one.
      advance(2_000)
    }
    await r.unmount()
  })

  it('changes still waiting after the grace show "1 pending" and keep it through each sync', async () => {
    const r = await render(<SyncStatus />)
    set({ state: 'syncing', pending: 1, lastSyncedAt: Date.now() })
    expect(button().textContent).toBe('')
    advance(PENDING_GRACE_MS)
    expect(button().textContent).toBe('1 pending')
    for (const state of ['idle', 'syncing', 'idle']) {
      set({ state, pending: 1 })
      expect(button().textContent).toBe('1 pending')
    }
    set({ state: 'idle', pending: 0 })
    expect(button().textContent).toBe('')
    await r.unmount()
  })

  it('offline with changes pending names them at once', async () => {
    const r = await render(<SyncStatus />)
    set({ state: 'offline', pending: 2 })
    expect(button().textContent).toBe('Offline · 2 pending')
    await r.unmount()
  })
})

// sync-retry-keeps-words (#1941): every exchange publishes `syncing` before its outcome (exchange in
// lib/sync.ts), so a retry from a state that needs attention must not drop its words for the bare dot.
describe('SyncStatus while a sync retries a state that needs attention', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }) })
  afterEach(() => { vi.useRealTimers() })
  const button = () => document.querySelector<HTMLElement>('[data-sync-status]')!
  const set = (patch: Partial<typeof status>) => act(() => setState(patch))
  const message = 'The server refused the exchange: bad cursor'

  for (const [settled, words] of [
    [{ state: 'error', error: message, pending: 0 }, 'Sync error'],
    [{ state: 'offline', error: null, pending: 2 }, 'Offline · 2 pending'],
    [{ state: 'limited', error: 'Storage limit reached', pending: 2 }, 'Server limit · 2 waiting'],
  ] as const) {
    it(`keeps "${words}" beside a pulsing dot through each retry`, async () => {
      const r = await render(<SyncStatus />)
      set(settled)
      expect(button().textContent).toBe(words)
      for (let retry = 0; retry < 3; retry++) {
        set({ state: 'syncing', error: null })
        expect(button().textContent).toBe(words)
        expect(button().querySelector('.animate-pulse')).toBeTruthy()
        act(() => { vi.advanceTimersByTime(PENDING_GRACE_MS * 2) })
        expect(button().textContent).toBe(words)
        set(settled)
        expect(button().textContent).toBe(words)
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
    expect(document.body.textContent).toContain(message)
    await r.unmount()
  })

  it('a retry that succeeds settles on the quiet dot', async () => {
    const r = await render(<SyncStatus />)
    set({ state: 'offline', pending: 2 })
    set({ state: 'syncing' })
    set({ state: 'idle', pending: 0, lastSyncedAt: Date.now() })
    expect(button().textContent).toBe('')
    // The next routine sync starts from synced, so it keeps the quiet dot.
    set({ state: 'syncing' })
    expect(button().textContent).toBe('')
    await r.unmount()
  })
})

// touch-sidebar-names: on touch the dot is the state; words show whole or not at all.
describe('SyncStatus words on touch', () => {
  const words = () => document.querySelector('[data-sync-status] .ui-whole')

  it('a running sync with a change pending keeps "1 pending" on touch too', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const r = await render(<SyncStatus />)
    act(() => setState({ state: 'syncing', pending: 1 }))
    act(() => { vi.advanceTimersByTime(PENDING_GRACE_MS) })
    vi.useRealTimers()
    await waitFor(() => words() !== null, 'the words')
    expect(words()!.textContent).toBe('1 pending')
    expect(words()!.className).not.toContain('pointer-coarse:hidden')
    expect(document.querySelector('[data-sync-status]')!.getAttribute('aria-label')).toMatch(/^1 pending/)
    await r.unmount()
  })

  it('a state that needs attention keeps its words where they fit whole, in a control that can narrow', async () => {
    const r = await render(<SyncStatus />)
    setState({ state: 'offline', pending: 2 })
    await waitFor(() => words() !== null, 'the words')
    expect(words()!.textContent).toBe('Offline · 2 pending')
    expect(words()!.className).not.toContain('pointer-coarse:hidden')
    const button = document.querySelector('[data-sync-status]')!
    expect(button.className).toContain('pointer-coarse:w-full')
    expect(button.parentElement!.className).toContain('pointer-coarse:min-w-11')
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
    // A tab that never synced: counted from when it opened.
    expect(syncStale('idle', null, now, now - 60_000)).toBe(false)
    expect(syncStale('idle', null, now, now - STALE_SYNC_MS - 60_000)).toBe(true)
    // States that already say what is wrong keep their own words.
    for (const state of ['error', 'offline', 'unauthenticated', 'locked', 'restricted', 'limited']) expect(syncStale(state, now - 3_600_000, now)).toBe(false)
  })

  it('the dot leaves "Synced" for a named warning after an hour without a sync', async () => {
    setState({ state: 'idle', error: null, pending: 0, lastSyncedAt: Date.now() - 3_600_000 })
    const r = await render(<SyncStatus />)
    const button = r.container.querySelector<HTMLElement>('[data-sync-status]')!
    await waitFor(() => button.textContent!.startsWith('Not synced since'), 'the stale words')
    expect(button.querySelector('.bg-warning')).toBeTruthy()
    expect(button.getAttribute('aria-label')).toMatch(/^Not synced since/)
    await r.unmount()
  })
})
