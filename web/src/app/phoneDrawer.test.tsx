// @vitest-environment happy-dom
// The phone drawer (OpenSpec change phone-v2, design D7): below 768 px, under a tab
// bar with Today, Inbox and Upcoming, the drawer lists only the primary destinations
// the bar lacks, then More, Favourites, Projects, Labels and Filters as 48 px rows in
// one scroller, with the account footer pinned; choosing a destination closes it.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { setMethodMode } from '../lib/method/mode'
import { createProject, resetDeviceId } from '../lib/ops'
import type { User } from '../lib/types'
import { click, key, render, minWidthPx, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { navigate } from './router'
import { Shell } from './Shell'
import { Sidebar } from './Sidebar'
import { launchRoute } from './startView'


const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const original = window.matchMedia

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  window.matchMedia = ((q: string) => ({
    matches: /pointer:\s*fine/.test(q) ? false : /pointer:\s*coarse/.test(q) ? true : minWidthPx(q) <= 390,
    media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { window.matchMedia = original; vi.unstubAllGlobals() })

// The menu button of the phone header, which every screen has below 768 px (phone-all-screens).
const menuButton = () => document.querySelector<HTMLButtonElement>('[data-phone-header] button[aria-label="Open menu"]')
const primary = () => [...document.querySelectorAll('nav[data-sidebar-primary] [data-sidebar-item]')].map((b) => b.textContent ?? '')

describe('the phone drawer at 390 px', () => {
  // fewer-destinations D7: the drawer lists what the tab bar lacks, in every mode.
  it('Anytime, Calendar and Views, and no Today, Inbox or Upcoming (the tab bar has them), in every mode', async () => {
    for (const mode of ['companion', 'first'] as const) {
      await setMethodMode(mode)
      const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
      await waitFor(() => primary().length >= 3)
      expect(primary().map((p) => p.split(',')[0])).toEqual(['Anytime', 'Calendar', 'Views'])
      await r.unmount()
    }
  })

  it('Reordered destinations (sidebar-polish 3.2): the drawer lists what the tab bar lacks in the stored order', async () => {
    const { applyOps } = await import('../lib/ops')
    await applyOps([{ id: 'o1', entity: 'user_prefs', entityId: 'me', field: 'sidebar_order', value: 'today,inbox,views,upcoming,calendar', ts: Date.now() + 1000, device: 'laptop' }] as never)
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => primary().length >= 3 && primary()[0].startsWith('Views'))
    expect(primary().map((p) => p.split(',')[0])).toEqual(['Views', 'Calendar', 'Anytime'])
    await r.unmount()
  })

  it('forty projects scroll inside the drawer while the footer stays put', async () => {
    for (let i = 0; i < 40; i++) await createProject({ name: `Project ${i}` })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => document.querySelectorAll('[data-sidebar-scroll] [data-project-id], [data-sidebar-scroll] [data-sidebar-item]').length >= 40)
    const scroller = document.querySelector('[data-sidebar-scroll]')!
    expect(scroller.className).toContain('overflow-y-auto')
    const footer = document.querySelector('[data-sidebar-footer]')!
    expect(scroller.contains(footer)).toBe(false)
    expect(footer.className).toContain('shrink-0')
    await r.unmount()
  })

  it('rows are 48 px in the drawer, at most 20 rem and 85 vw wide; Settings from the footer closes it', async () => {
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('aside[data-sidebar]') && !!menuButton(), 'the shell')
    const aside = document.querySelector('aside[data-sidebar]')!
    expect(aside.className).toContain('w-80')
    expect(aside.className).toContain('max-w-[85vw]')
    expect(aside.className).toContain('max-md:[&_[data-sidebar-item]]:min-h-12')
    // The header's menu button opens it.
    await click(menuButton()!)
    expect(aside.className).toContain('translate-x-0')
    await click(document.querySelector<HTMLButtonElement>('[data-account-menu]')!)
    await waitFor(() => !!document.querySelector('[data-settings-button]'))
    await act(async () => { document.querySelector<HTMLElement>('[data-settings-button]')!.click() })
    await waitFor(() => location.pathname.startsWith('/settings'))
    await waitFor(() => aside.className.includes('-translate-x-full'))
    await r.unmount()
  })

  it('a closed drawer is inert and out of the tab order', async () => {
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('aside[data-sidebar]') && !!menuButton(), 'the shell')
    const aside = document.querySelector('aside[data-sidebar]')!
    expect(aside.hasAttribute('inert')).toBe(true)
    expect(aside.getAttribute('aria-hidden')).toBe('true')
    expect(document.querySelector('[data-app-frame]')!.hasAttribute('inert')).toBe(false)
    await click(menuButton()!)
    await waitFor(() => !aside.className.includes('-translate-x-full'), 'the drawer open')
    expect(aside.hasAttribute('inert')).toBe(false)
    await r.unmount()
  })

  it('an open drawer takes focus, holds Tab, hides the page behind it, and Escape gives focus back to the menu button', async () => {
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!menuButton() && !!document.querySelector('[data-tab-bar]'), 'the shell with its tab bar')
    const aside = document.querySelector('aside[data-sidebar]')!
    const frame = document.querySelector('[data-app-frame]')!
    await act(async () => menuButton()!.focus())
    await click(menuButton()!)
    await waitFor(() => aside.contains(document.activeElement), 'focus in the drawer')
    expect(aside.hasAttribute('inert')).toBe(false)
    expect(frame.hasAttribute('inert')).toBe(true)
    // The tab bar and the add button leave the page while the drawer is open.
    expect(document.querySelector('[data-tab-bar]')).toBeNull()
    expect(document.querySelector('[data-add-button]')).toBeNull()
    // Tab does not leave the drawer.
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    await act(async () => { (document.activeElement ?? document.body).dispatchEvent(tab) })
    expect(aside.contains(document.activeElement)).toBe(true)
    await key(document.activeElement ?? document.body, 'Escape')
    await waitFor(() => aside.className.includes('-translate-x-full'), 'Escape closes the drawer')
    expect(aside.hasAttribute('inert')).toBe(true)
    expect(frame.hasAttribute('inert')).toBe(false)
    expect(document.activeElement).toBe(menuButton())
    await r.unmount()
  })

  it('a destination chosen in the drawer leaves Back on the page it was opened from', async () => {
    const id = await createProject({ name: 'Home' })
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    const project = () => document.querySelector<HTMLElement>(`[data-project-row="${id}"] [data-sidebar-item]`)
    await waitFor(() => !!project())
    await click(menuButton()!)
    await waitFor(() => (history.state as { overlay?: number } | null)?.overlay === 1, 'the drawer entry')
    await click(project()!)
    await waitFor(() => location.pathname === `/project/${id}` && history.state?.overlay === undefined, 'navigated over the marker')
    await act(async () => history.back())
    await waitFor(() => location.pathname === '/today', 'Back returns to Today')
    await r.unmount()
  })

  it('the menu button\'s Back closes the drawer and keeps the page', async () => {
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    const aside = () => document.querySelector<HTMLElement>('aside[data-sidebar]')!
    await waitFor(() => !!menuButton())
    await click(menuButton()!)
    await waitFor(() => (history.state as { overlay?: number } | null)?.overlay === 1, 'the drawer entry')
    await act(async () => history.back())
    await waitFor(() => aside().className.includes('-translate-x-full'), 'the drawer closed')
    expect(location.pathname).toBe('/today')
    await r.unmount()
  })
})

// android-back-opens-sidebar: the Android shell asks the page what Back on its first screen does,
// with the script of the shared fixture `root-back.json` (a cancelable event; cancelled = handled).
describe('Back on the first screen of the Android app', () => {
  const rootBack = () => !window.dispatchEvent(new CustomEvent('opentodo:root-back', { cancelable: true }))
  const androidShell = (capabilities: string[]) => { window.opentodoShell = { bridge: 1, platform: 'android', app: '1.9.0', capabilities } as never }
  afterEach(() => { delete window.opentodoShell })

  it('the first Back opens the drawer without a history entry; Back with that drawer open closes it and lets the app leave', async () => {
    androidShell(['root-back'])
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    const aside = () => document.querySelector<HTMLElement>('aside[data-sidebar]')!
    await waitFor(() => !!menuButton())
    let handled = false
    await act(async () => { handled = rootBack() })
    expect(handled).toBe(true)
    await waitFor(() => !aside().className.includes('-translate-x-full'), 'the drawer open')
    // No marker entry: the shell still cannot go back, so the next Back asks the page again.
    expect((history.state as { overlay?: number } | null)?.overlay).toBeUndefined()
    await act(async () => { handled = rootBack() })
    expect(handled).toBe(false)
    await waitFor(() => aside().className.includes('-translate-x-full'), 'the drawer closed behind the app')
    // android-back-tab-start-over: the app comes back on the start view (the Inbox here), in place of Today's entry.
    await waitFor(() => location.pathname === '/', 'the start view')
    await r.unmount()
  })

  it('opens the left-swipe drawer with a history entry so ordinary Back only closes it', async () => {
    androidShell(['root-back'])
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    const aside = () => document.querySelector<HTMLElement>('aside[data-sidebar]')!
    await waitFor(() => !!menuButton())
    let handled = false
    await act(async () => {
      handled = !window.dispatchEvent(new CustomEvent('opentodo:root-left-swipe', { cancelable: true }))
    })
    expect(handled).toBe(true)
    await waitFor(() => (history.state as { overlay?: number } | null)?.overlay === 1, 'the drawer entry')
    await act(async () => history.back())
    await waitFor(() => aside().className.includes('-translate-x-full'), 'the drawer closed')
    expect(location.pathname).toBe('/today')
    await r.unmount()
  })

  it('a shell about to leave is not held, and the page goes to the start view', async () => {
    androidShell(['root-back'])
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    const aside = () => document.querySelector<HTMLElement>('aside[data-sidebar]')!
    await waitFor(() => !!menuButton())
    let handled = true
    await act(async () => { handled = !window.dispatchEvent(new CustomEvent('opentodo:root-back', { cancelable: true, detail: { leaving: true } })) })
    expect(handled).toBe(false)
    await waitFor(() => location.pathname === '/', 'the start view')
    expect(aside().className).toContain('-translate-x-full')
    await r.unmount()
  })

  it('a shell that leaves behind a dialog keeps the page where it is', async () => {
    androidShell(['root-back'])
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!menuButton())
    const dialog = document.createElement('div')
    dialog.setAttribute('aria-modal', 'true')
    document.body.append(dialog)
    await act(async () => { window.dispatchEvent(new CustomEvent('opentodo:root-back', { cancelable: true, detail: { leaving: true } })) })
    // A start view asked for by the event would have come before this one.
    await act(async () => { await launchRoute() })
    expect(location.pathname).toBe('/today')
    dialog.remove()
    await r.unmount()
  })

  it('consumes a second left-edge gesture and stays on the current screen', async () => {
    androidShell(['root-back'])
    navigate({ view: 'inbox' })
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    const aside = () => document.querySelector<HTMLElement>('aside[data-sidebar]')!
    const leftSwipe = () => !window.dispatchEvent(new CustomEvent('opentodo:root-left-swipe', { cancelable: true }))

    try {
      await waitFor(() => !!menuButton())
      await act(async () => { expect(leftSwipe()).toBe(true) })
      await waitFor(() => (history.state as { overlay?: number } | null)?.overlay === 1, 'the drawer entry')
      await act(async () => { expect(leftSwipe()).toBe(true) })
      await waitFor(() => aside().className.includes('-translate-x-full'), 'the drawer closed')
      await waitFor(() => !(history.state as { overlay?: number } | null)?.overlay, 'the drawer entry was removed')
      expect(location.pathname).toBe('/today')

      await act(async () => history.back())
      await waitFor(() => location.pathname === '/', 'ordinary Back still reaches Inbox')
    } finally {
      await r.unmount()
    }
  })


  it('handles the Android drawer-dismiss request before ordinary Back, only while the drawer is open', async () => {
    androidShell(['root-back'])
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    const aside = () => document.querySelector<HTMLElement>('aside[data-sidebar]')!
    const accept = (event: string) => !window.dispatchEvent(new CustomEvent(event, { cancelable: true }))

    try {
      await waitFor(() => !!menuButton())
      await act(async () => { expect(accept('opentodo:close-phone-drawer')).toBe(false) })
      await act(async () => { expect(accept('opentodo:root-left-swipe')).toBe(true) })
      await waitFor(() => !aside().className.includes('-translate-x-full'), 'the drawer opened')
      await act(async () => { expect(accept('opentodo:close-phone-drawer')).toBe(true) })
      await waitFor(() => aside().className.includes('-translate-x-full'), 'the drawer closed')
      await waitFor(() => !(history.state as { overlay?: number } | null)?.overlay, 'the drawer entry was removed')
      expect(location.pathname).toBe('/today')
      await act(async () => { expect(accept('opentodo:close-phone-drawer')).toBe(false) })
    } finally {
      await r.unmount()
    }
  })


  it('the menu button\'s drawer keeps its history entry, so Back closes it as before', async () => {
    androidShell(['root-back'])
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!menuButton())
    await click(menuButton()!)
    await waitFor(() => (history.state as { overlay?: number } | null)?.overlay === 1, 'the drawer entry')
    await act(async () => history.back())
    await waitFor(() => document.querySelector('aside[data-sidebar]')!.className.includes('-translate-x-full'), 'the drawer closed')
    await r.unmount()
  })

  it('a shell without the capability, or a dialog open, keeps today\'s Back: the page does not take it', async () => {
    androidShell([])
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!menuButton())
    let handled = true
    await act(async () => { handled = rootBack() })
    expect(handled).toBe(false)
    await r.unmount()
    androidShell(['root-back'])
    const r2 = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!menuButton())
    const dialog = document.body.appendChild(Object.assign(document.createElement('div'), { role: 'dialog' }))
    dialog.setAttribute('aria-modal', 'true')
    await act(async () => { handled = rootBack() })
    expect(handled).toBe(false)
    expect(document.querySelector('aside[data-sidebar]')!.className).toContain('-translate-x-full')
    dialog.remove()
    await r2.unmount()
  })
})

// drawer-follows-finger: the drag is loaded after the first paint, the mark the app asks for is there at once.
describe('the drawer follows the Android app', () => {
  const app = (detail: object) => !window.dispatchEvent(new CustomEvent('opentodo:drawer-drag', { cancelable: true, detail }))
  const start = () => app({ phase: 'start', x: 40 })
  const marked = () => document.documentElement.hasAttribute('data-drawer-drag')
  afterEach(() => { delete window.opentodoShell })

  it('marks the page at once and takes a drag once it is loaded', async () => {
    window.opentodoShell = { bridge: 1, platform: 'android', app: '1.35.0', capabilities: ['root-back', 'drawer-drag'] } as never
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    expect(marked()).toBe(true)
    await waitFor(() => !!menuButton())
    let taken = false
    await waitFor(() => { act(() => { taken = start() }); return taken }, 'the drag loaded')
    // Without a velocity the system has decided: the drawer opens.
    act(() => { app({ phase: 'end', x: 200 }) })
    await waitFor(() => !document.querySelector('aside[data-sidebar]')!.className.includes('-translate-x-full'), 'the drawer in')
    await r.unmount()
    expect(marked()).toBe(false)
  })

  it('leaves a browser and an older app without the mark and the drag', async () => {
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!menuButton())
    expect(marked()).toBe(false)
    expect(start()).toBe(false)
    await r.unmount()
  })
})

describe('the sidebar at 1280 px', () => {
  it('stays a persistent column: neither inert nor hidden from assistive technology', async () => {
    window.matchMedia = ((q: string) => ({
      matches: /pointer:\s*fine/.test(q) ? true : /pointer:\s*coarse/.test(q) ? false : minWidthPx(q) <= 1280,
      media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('aside[data-sidebar]'), 'the shell')
    const aside = document.querySelector('aside[data-sidebar]')!
    expect(aside.hasAttribute('inert')).toBe(false)
    expect(aside.hasAttribute('aria-hidden')).toBe(false)
    expect(document.querySelector('[data-app-frame]')!.hasAttribute('inert')).toBe(false)
    await r.unmount()
  })
})

