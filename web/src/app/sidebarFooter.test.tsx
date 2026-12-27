// @vitest-environment happy-dom
// The sidebar footer is one row (OpenSpec change quiet-sidebar, design D5, app-shell
// "Compact sidebar on a desktop"): the account menu (Settings, Help, Keyboard
// shortcuts, Sign out), the assistant, notifications and collapse. A healthy sync shows
// nothing; one that needs attention is a line above the row (quiet-sidebar-end).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { applyOps, createTask, resetDeviceId } from '../lib/ops'
import { setCurrentUserId } from '../lib/sharing'
import { startTracking } from '../lib/timeEntries'
import { breakSession, startSession } from '../lib/focus/session'
import { FOCUS_DEFAULTS } from '../lib/focus/prefs'
import type { User } from '../lib/types'
import { click, key, render, spokenText, type, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { navigate } from './router'
import { Shell } from './Shell'
import { Sidebar } from './Sidebar'
import { SidebarFooter } from './SidebarFooter'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const long = { ...user, name: 'Alexandra Konstantinopoulou' } as User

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

// The bell shows once a notification has reached the device (bell-when-needed D1).
const aNotice = () => db.notifications.put({ id: 'n1', kind: 'assigned', createdAt: 1, readAt: 1,
  payload: { assigneeId: 'u1', actorId: 'bob', actorName: 'Bob', taskId: 't1', taskTitle: 'T', projectId: null, projectName: '', at: 1 } } as never)
const account = (root: ParentNode = document) => root.querySelector<HTMLButtonElement>('[data-account-menu]')!
const items = () => [...document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')]

describe('one footer row', () => {
  it('Footer names: the account menu button is the name; each icon has its name; the menu items carry their shortcuts', async () => {
    await aNotice()
    const r = await render(<SidebarFooter route={{ view: 'inbox' }} user={user} collapsed={false} onShortcuts={() => {}} onAssistant={() => {}} onSignOut={() => {}} />)
    await waitFor(() => !!r.container.querySelector('[data-footer-icons] [data-notifications]'), 'the footer')
    const row = r.container.querySelector('[data-footer-icons]')!
    expect(r.container.querySelectorAll('[data-footer-icons]')).toHaveLength(1)
    expect(account(row).getAttribute('aria-label')).toBeNull()
    expect(spokenText(account(row))).toBe('Ada')
    expect(account(row).getAttribute('aria-haspopup')).toBe('menu')
    const names = [...row.querySelectorAll('button')].slice(1).map((b) => b.getAttribute('aria-label') ?? '')
    expect(names[0]).toBe('Assistant')
    expect(names[1]).toBe('Notifications')
    // A healthy sync shows nothing (sync-indicator-attention); the toggle is in the page header now (precision-shell D2).
    expect(names).toHaveLength(2)
    expect(row.querySelector('[data-sync-status]')).toBeNull()
    // The row ends the sidebar: no name, no version (quiet-sidebar-end).
    expect(row.nextElementSibling).toBeNull()
    expect(r.container.textContent).not.toMatch(/OpenTodo/)
    await click(account(row))
    await waitFor(() => items().length > 0)
    expect(items().map((b) => b.getAttribute('data-menu-label'))).toEqual(['Settings', 'Help', "Something isn't working", 'Keyboard shortcuts', 'Sign out'])
    expect(items().map((b) => b.getAttribute('aria-keyshortcuts'))).toEqual(['g s', 'g ?', null, '?', null])
    expect(document.querySelector('[data-help-button]')).not.toBeNull()
    expect(document.querySelector('[data-feedback-button]')).not.toBeNull()
    expect(document.querySelector('[data-shortcuts-button]')).not.toBeNull()
    expect(document.querySelector('[role="menu"] [role="separator"]')).not.toBeNull()
    await r.unmount()
  })

  it('the account control is current while Settings, Import or Help is open', async () => {
    for (const view of ['settings', 'import', 'help', 'inbox'] as const) {
      const r = await render(<SidebarFooter route={{ view } as never} user={user} collapsed={false} />)
      expect(account(r.container).getAttribute('aria-current')).toBe(view === 'inbox' ? null : 'page')
      await r.unmount()
    }
  })

  it('Narrow sidebar: a long name truncates, every icon button stays at least 32 px, nothing wraps', async () => {
    const r = await render(<div style={{ width: '15rem' }}><SidebarFooter route={{ view: 'inbox' }} user={long} collapsed={false} onAssistant={() => {}} /></div>)
    await waitFor(() => !!r.container.querySelector('[data-footer-icons]'), 'the footer')
    const row = r.container.querySelector('[data-footer-icons]')!
    expect(row.className).not.toContain('flex-wrap')
    expect(row.className).not.toContain('flex-col')
    // The name truncates, but the account control keeps room for its avatar (large text, German).
    expect(account(row).className).toContain('min-w-10')
    expect(account(row).className).toContain('flex-1')
    expect(account(row).querySelector('.truncate')?.textContent).toBe('Alexandra Konstantinopoulou')
    // On touch the name shows whole or not at all (touch-sidebar-names): the box that hides it when it does not fit.
    expect(account(row).querySelector('.truncate')!.className).toContain('ui-whole')
    expect(account(row).querySelector('.ui-whole > span')?.textContent).toBe('Alexandra Konstantinopoulou')
    expect(spokenText(account(row))).toBe('Alexandra Konstantinopoulou')
    for (const b of [...row.querySelectorAll('button.ui-btn--icon')]) expect(b.className).toMatch(/ui-btn--(sm|md)/)
    await r.unmount()
  })

  it('the icon rail stacks the avatar and the bell, and Search is at the rail\'s top, not here (sidebar-room D3)', async () => {
    await aNotice()
    const r = await render(<SidebarFooter route={{ view: 'inbox' }} user={user} collapsed />)
    await waitFor(() => !!r.container.querySelector('[data-footer-icons] [data-notifications]'), 'the rail footer')
    const row = r.container.querySelector('[data-footer-icons]')!
    expect(row.className).toContain('flex-col')
    expect(account(row).getAttribute('aria-label')).toBe('Account menu for Ada')
    expect(row.querySelector('[data-palette-button]')).toBeNull()
    expect(row.querySelector('[data-notifications]')).not.toBeNull()
    // Expanding is the sidebar's edge toggle (sidebar-edge-toggle D2), not a footer button.
    expect(row.querySelector('[data-sidebar-collapse]')).toBeNull()
    await r.unmount()
  })
})

describe('Help and sign out from the account menu', () => {
  it('Help from the account menu, g ? and the palette all open Help', async () => {
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!account())
    await click(account())
    await waitFor(() => items().length > 0)
    await click(document.querySelector<HTMLElement>('[data-help-button]')!)
    await waitFor(() => location.pathname === '/help')
    expect(account().getAttribute('aria-current')).toBe('page')
    navigate({ view: 'inbox' })
    await waitFor(() => location.pathname !== '/help')
    await waitFor(() => account().getAttribute('aria-current') === null, 'the Inbox, Help no longer current')
    ;(document.activeElement as HTMLElement | null)?.blur()
    await key(document.body, 'g')
    await key(document.body, '?', { shiftKey: true })
    await waitFor(() => location.pathname === '/help')
    navigate({ view: 'inbox' })
    await waitFor(() => location.pathname !== '/help')
    await click(document.querySelector<HTMLElement>('[data-palette-button]')!)
    const input = await (async () => { await waitFor(() => !!document.querySelector('[role="dialog"] input')); return document.querySelector<HTMLInputElement>('[role="dialog"] input')! })()
    await type(input, 'Open Help')
    await waitFor(() => !!document.querySelector('[role="dialog"] [role="option"][aria-selected="true"]')?.textContent?.includes('Help'), 'Open Help first in the palette')
    await key(input, 'Enter')
    await waitFor(() => location.pathname === '/help')
    await r.unmount()
  })

  it('Sign out from the sidebar: the confirmation opens on Cancel, Escape returns to the account control, confirming signs out', async () => {
    const out = vi.fn()
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} onSignOut={out} />)
    await waitFor(() => !!account(r.container), 'the account control')
    await click(account(r.container))
    await waitFor(() => items().length > 0)
    await click(document.querySelector<HTMLElement>('[data-sign-out-button]')!)
    await waitFor(() => !!document.querySelector('[data-testid="confirm-dialog"]'))
    expect(document.querySelector('[data-testid="confirm-dialog"]')!.textContent).toContain('Sign out of this device?')
    await waitFor(() => document.activeElement?.textContent === 'Cancel')
    await key(document.activeElement!, 'Escape')
    await waitFor(() => !document.querySelector('[data-testid="confirm-dialog"]'))
    await waitFor(() => document.activeElement === account(r.container))
    expect(out).not.toHaveBeenCalled()
    await click(account(r.container))
    await waitFor(() => items().length > 0)
    await click(document.querySelector<HTMLElement>('[data-sign-out-button]')!)
    await waitFor(() => !!document.querySelector('[data-testid="confirm-dialog"]'))
    const confirm = [...document.querySelectorAll<HTMLButtonElement>('[data-testid="confirm-dialog"] button')].find((b) => b.textContent === 'Sign out')!
    await click(confirm)
    await waitFor(() => out.mock.calls.length === 1)
    await r.unmount()
  })
})

// sidebar-v2 D6: the running entry is a pill in the footer's one row, in place of the name.
describe('the running pill', () => {
  const rows = (root: ParentNode) => [...root.querySelector('[data-sidebar-footer]')!.children].filter((c) => !c.classList.contains('sr-only'))
  const start = async () => {
    await setCurrentUserId('u1')
    const id = await createTask({ title: 'Write the report' })
    return startTracking(id, { now: Date.now() - 65 * 60000 })
  }

  it('Pill in the row: one row in both states, "Tracking 1:05 · Write the report" and "Stop", the menu named by the person', async () => {
    const r = await render(<SidebarFooter route={{ view: 'inbox' }} user={user} collapsed={false} />)
    await waitFor(() => !!r.container.querySelector('[data-footer-icons]'), 'the footer')
    expect(rows(r.container)).toHaveLength(1)
    const height = account(r.container).className.match(/\bmin-h-\S+/g)
    await start()
    await waitFor(() => !!r.container.querySelector('[data-tracking-indicator]'))
    expect(rows(r.container)).toHaveLength(1)
    const row = r.container.querySelector('[data-footer-icons]')!
    expect(row.contains(r.container.querySelector('[data-tracking-indicator]'))).toBe(true)
    expect(r.container.querySelector('[data-tracking-open]')!.getAttribute('aria-label')).toBe('Tracking 1:05 · Write the report')
    expect(r.container.querySelector('[data-tracking-stop]')!.getAttribute('aria-label')).toBe('Stop')
    // The pill takes the name's place; the menu keeps the person's name and its height.
    expect(account(row).querySelector('.truncate')).toBeNull()
    expect(account(row).getAttribute('aria-label')).toBe('Ada')
    expect(account(row).className.match(/\bmin-h-\S+/g)).toEqual(height)
    expect(r.container.querySelector('[data-tracking-open]')!.className).toContain('min-h-8')
    await r.unmount()
  })

  it('Rail: the time alone, the title in its tooltip, Open and Stop in a menu', async () => {
    await start()
    await aNotice()
    const r = await render(<SidebarFooter route={{ view: 'inbox' }} user={user} collapsed />)
    await waitFor(() => !!r.container.querySelector('[data-tracking-open]'))
    const pill = r.container.querySelector<HTMLButtonElement>('[data-tracking-open]')!
    expect(pill.textContent).toBe('1:05')
    expect(pill.getAttribute('aria-label')).toBe('Tracking 1:05 · Write the report')
    await click(pill)
    await waitFor(() => items().length > 0)
    expect(items().map((b) => b.getAttribute('data-menu-label'))).toEqual(['Open the tracked task', 'Stop'])
    await r.unmount()
  })

  it('A Focus break takes the name\'s place in the same row, and not on the Focus screen (focus-break-visible)', async () => {
    await setCurrentUserId('u1')
    const id = await createTask({ title: 'Write the report' })
    await startSession(id, FOCUS_DEFAULTS, Date.now() - 10 * 60000)
    await breakSession(FOCUS_DEFAULTS, Date.now() - 30_000)
    const r = await render(<SidebarFooter route={{ view: 'inbox' }} user={user} collapsed={false} />)
    await waitFor(() => !!r.container.querySelector('[data-break-pill]'), 'the break pill')
    expect(rows(r.container)).toHaveLength(1)
    expect(r.container.querySelector('[data-footer-icons]')!.contains(r.container.querySelector('[data-break-pill]'))).toBe(true)
    // The name gives way; the menu keeps the person's name.
    expect(account(r.container).querySelector('.truncate')).toBeNull()
    expect(account(r.container).getAttribute('aria-label')).toBe('Ada')
    await r.unmount()
    const f = await render(<SidebarFooter route={{ view: 'focus' }} user={user} collapsed={false} />)
    await waitFor(() => !!account(f.container)?.querySelector('.truncate'), 'the name on Focus')
    expect(f.container.querySelector('[data-break-pill]')).toBeNull()
    await f.unmount()
  })

  it('Stopped on another device: the pill leaves on sync without a reload and the name returns', async () => {
    const entry = await start()
    const r = await render(<SidebarFooter route={{ view: 'inbox' }} user={user} collapsed={false} />)
    await waitFor(() => !!r.container.querySelector('[data-tracking-indicator]'))
    expect(account(r.container).querySelector('.truncate')).toBeNull()
    await applyOps([{ id: 'remote-stop', entity: 'time_entry', entityId: entry, field: 'ended_at', value: Date.now(), ts: Date.now() + 10_000_000, device: 'phone' }])
    await waitFor(() => !r.container.querySelector('[data-tracking-indicator]'))
    expect(account(r.container).querySelector('.truncate')?.textContent).toBe('Ada')
    expect(spokenText(account(r.container))).toBe('Ada')
    await r.unmount()
  })
})
