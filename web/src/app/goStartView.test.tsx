// @vitest-environment happy-dom
// `g` then `Shift+V` opens the start view (OpenSpec change start-view-key-next-date,
// keyboard-shortcuts "Go to the start view").
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { resetDeviceId } from '../lib/ops'
import { keysOf, SHORTCUTS } from '../lib/shortcuts'
import type { User } from '../lib/types'
import { createView, setStartView } from '../lib/views'
import { key, render, waitFor } from '../ui/test-utils'
import { commands, type PaletteContext } from './palette/registry'
import { resetPanel } from './panel'
import { navigate } from './router'
import { Shell } from './Shell'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  history.replaceState(null, '', '/')
})
afterEach(() => { vi.unstubAllGlobals(); resetPanel() })

const press = async () => {
  ;(document.activeElement as HTMLElement | null)?.blur()
  await key(document.body, 'g')
  await key(document.body, 'V', { shiftKey: true })
}

describe('go to the start view', () => {
  it('is registered as g Shift+V in the Go section', () => {
    expect(SHORTCUTS.find((s) => s.id === 'go.start')).toMatchObject({ keys: ['g Shift+V'], section: 'go', scope: 'global' })
    expect(keysOf('go.start')).toBeTruthy()
  })

  it('is offered in the palette with its keys', () => {
    const ctx: PaletteContext = { route: { view: 'inbox' }, user, today: '2026-12-28', list: null, filterQuery: null, query: '', vimEnabled: false, showShortcuts: () => {}, focusQuickAdd: () => false }
    expect(commands(ctx).find((c) => c.id === 'go:start')).toMatchObject({ label: 'Go to start view', shortcut: keysOf('go.start') })
  })

  it('opens a saved start view from another screen', async () => {
    const id = await createView({ name: 'Soon', query: 'p1' })
    await setStartView(`view:${id}`)
    navigate({ view: 'settings' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => location.pathname.startsWith('/settings'), 'Settings')
    await press()
    await waitFor(() => location.pathname === `/views/${id}`, 'the saved view')
    await r.unmount()
  })

  it('opens a built-in start view', async () => {
    await setStartView('today')
    navigate({ view: 'upcoming' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => location.pathname === '/upcoming', 'Upcoming')
    await press()
    await waitFor(() => location.pathname === '/today', 'Today')
    await r.unmount()
  })
})
