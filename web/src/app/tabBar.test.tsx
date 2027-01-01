// @vitest-environment happy-dom
// The phone tab bar (OpenSpec change ux-overhaul, app-shell "Phone navigation"):
// Inbox, Today, Upcoming and Search below 768 px (precision-phone D3; the drawer opens
// from the top bar's menu button), two taps to any primary view, hidden while a sheet
// or the task page is open, 44 px tabs above the bottom safe area.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { applyOps, createProject, createTask, resetDeviceId, updateProject } from '../lib/ops'
import type { User } from '../lib/types'
import { click, key, render, minWidthPx, type, waitFor } from '../ui/test-utils'
import { createNote } from '../lib/noteOps'
import { applyCatalog } from '../lib/i18n/catalog'
import { t } from '../lib/i18n'
import fr from '../locales/fr.json'
import { noteViewOf } from './NotesEditor'
import { openTaskPanel, resetPanel } from './panel'
import { frameActions, setFrameOut, setFrameState } from './nativeFrame'
import { navigate, NOTES_VIEW_KEY } from './router'
import { Shell } from './Shell'


const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
let width = 390
const original = window.matchMedia

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= width, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  navigate({ view: 'inbox' })
})
afterEach(() => { window.matchMedia = original; vi.unstubAllGlobals(); width = 390 })

const bar = () => document.querySelector('[data-tab-bar]')
const tab = (id: string) => document.querySelector<HTMLButtonElement>(`[data-tab="${id}"]`)!

describe('the tab bar', () => {
  it('offers Inbox, Today, Upcoming and Projects as icons, marks the current view in the accent on a pill and is at least 44 px tall', async () => {
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => document.querySelectorAll('[data-tab]').length === 4, 'the tab bar')
    expect([...document.querySelectorAll('[data-tab]')].map((t) => t.textContent)).toEqual(['Inbox', 'Today', 'Upcoming', 'Projects'])
    // The names are for assistive technology only (calm-mobile D2).
    for (const l of document.querySelectorAll('[data-tab-label]')) expect(l.className).toContain('sr-only')
    expect(tab('inbox').getAttribute('aria-current')).toBe('page')
    expect(tab('inbox').className).toContain('text-accent')
    expect(tab('inbox').className).toContain('bg-raised')
    expect(tab('today').className).not.toContain('text-accent')
    expect(tab('today').getAttribute('aria-current')).toBeNull()
    // 56 px, important: the touch rule that makes a button at least 44 px would replace it.
    for (const t of document.querySelectorAll('[data-tab]')) expect(t.className).toContain('min-h-14!')
    // On touch a tab and the add button show their own pressed colour (touch-pressed-states).
    for (const t of document.querySelectorAll('[data-tab]')) expect(t.className).toContain('press-selected')
    expect(document.querySelector('[data-add-button]')!.className).toContain('press-accent-hover')
    // It floats 8 px above the bottom safe area (phone-modern-look D1).
    expect(bar()!.className).toContain('bottom-[calc(0.5rem+var(--safe-bottom))]')
    expect(bar()!.className).toContain('md:hidden')
    // The content column leaves room for the bar.
    expect(document.querySelector('main')!.getAttribute('data-phone-chrome')).toBe('true')
    await r.unmount()
  })

  it('follows the sidebar destination order, with Projects last', async () => {
    await applyOps([{ id: 'o1', entity: 'user_prefs', entityId: 'me', field: 'sidebar_order', value: 'upcoming,today,inbox,calendar', ts: Date.now(), device: 'laptop' }] as never)
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => [...document.querySelectorAll('[data-tab]')].map((t) => t.getAttribute('data-tab')).join() === 'upcoming,today,inbox,projects', 'the reordered tabs')
    expect([...document.querySelectorAll('[data-tab]')].map((t) => t.textContent)).toEqual(['Upcoming', 'Today', 'Inbox', 'Projects'])
    await r.unmount()
  })

  it('gives a long name its short tab word and keeps the full name elsewhere (#2267)', async () => {
    applyCatalog('fr', 'fr', fr as Record<string, string>)
    try {
      const r = await render(<Shell user={user} onLogout={() => {}} />)
      await waitFor(() => document.querySelectorAll('[data-tab]').length === 4, 'the tab bar')
      expect([...document.querySelectorAll('[data-tab-label]')].map((t) => t.textContent)).toEqual(['Réception', 'Aujourd’hui', 'À venir', 'Projets'])
      expect(t('Inbox')).toBe('Boîte de réception')
      await r.unmount()
    } finally {
      applyCatalog('en', 'en', {})
    }
  })

  it('Today opens Today without the drawer; the bar\'s menu button opens the sidebar as a drawer; Search on the page\'s bar opens the palette', async () => {
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!bar(), 'the tab bar')
    await click(tab('today'))
    await waitFor(() => location.pathname === '/today' && tab('today').getAttribute('aria-current') === 'page', 'Today open')
    expect(location.pathname).toBe('/today')
    expect(tab('today').getAttribute('aria-current')).toBe('page')
    const aside = document.querySelector('aside[data-sidebar]')!
    expect(aside.className).toContain('-translate-x-full')
    expect(tab('more' as string)).toBeNull()
    const menu = () => document.querySelector<HTMLButtonElement>('[data-phone-header] button[aria-label="Open menu"]')
    await waitFor(() => !!menu(), 'the header\'s menu button')
    await click(menu()!)
    await waitFor(() => document.querySelector('aside[data-sidebar]')!.className.includes('translate-x-0'), 'the drawer open')
    expect(document.querySelector('aside[data-sidebar]')!.className).toContain('translate-x-0')
    await click(document.querySelector<HTMLElement>('.bg-scrim')!)
    await waitFor(() => document.querySelector('aside[data-sidebar]')!.className.includes('-translate-x-full'), 'the drawer closed')
    expect(tab('search')).toBeNull()
    await click(tab('projects'))
    await waitFor(() => location.pathname === '/projects' && tab('projects').getAttribute('aria-current') === 'page', 'Projects open')
    await click(tab('today'))
    const search = () => document.querySelector<HTMLButtonElement>('[data-phone-header] [data-bar-search]')
    await waitFor(() => !!search(), 'Search on the page\'s bar')
    await click(search()!)
    await waitFor(() => !!document.querySelector('[data-testid="command-palette"]'))
    // A sheet is open: the bar and the add button are gone.
    expect(bar()).toBeNull()
    expect(document.querySelector('[data-add-button]')).toBeNull()
    await key(document.querySelector('input[aria-label="Search tasks, projects and commands"]')!, 'Escape')
    await waitFor(() => !!bar())
    await r.unmount()
  })

  it('hides on the task page and comes back on the list (task-full-page)', async () => {
    const id = await createTask({ title: 'Open me' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!bar(), 'the tab bar')
    expect(bar()).toBeTruthy()
    await act(async () => { openTaskPanel(id) })
    await waitFor(() => !bar() && location.pathname === `/task/${id}`)
    expect(document.querySelector('main')!.getAttribute('data-phone-chrome')).toBeNull()
    await act(async () => { navigate({ view: 'inbox' }) })
    await waitFor(() => !!bar())
    await r.unmount()
  })

  it('keeps the tab bar on Settings but not the add button, which would cover the ends of its rows', async () => {
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-add-button]'), 'the add button')
    await act(async () => { navigate({ view: 'settings' }) })
    await waitFor(() => !document.querySelector('[data-add-button]'), 'the add button gone')
    expect(bar()).toBeTruthy()
    // No button, no room kept for it at the end of the page (phone-fab-scroll-room).
    const content = document.querySelector('#content')!
    expect(content.hasAttribute('data-add-room')).toBe(false)
    expect(content.className).not.toContain('pb-(--add-room)')
    await act(async () => { navigate({ view: 'inbox' }) })
    await waitFor(() => !!document.querySelector('[data-add-button]'), 'the add button back')
    expect(content.getAttribute('data-add-room')).toBe('true')
    await r.unmount()
  })

  it('leaves the add button out of Import, whose form fields it would cover', async () => {
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-add-button]'), 'the add button')
    await act(async () => { navigate({ view: 'import' }) })
    await waitFor(() => !document.querySelector('[data-add-button]'), 'the add button gone')
    await act(async () => { navigate({ view: 'settings', section: 'data' }) })
    expect(document.querySelector('[data-add-button]')).toBeNull()
    await act(async () => { navigate({ view: 'today' }) })
    await waitFor(() => !!document.querySelector('[data-add-button]'), 'the add button back')
    await r.unmount()
  })

  it('is not rendered from 768 px', async () => {
    width = 1024
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('main'), 'the shell')
    // Rendered for the stylesheet to hide (md:hidden); the shell adds no bottom padding there.
    expect(document.querySelector('main')!.className).toContain('md:!pb-0')
    // Nor does the content column: the hidden bar measures as the whole window, so its room
    // left a page that fills the column (the calendar's Day and Week) 0 px tall (1.11.0).
    expect(document.querySelector<HTMLElement>('#content')!.style.paddingBottom).toBe('')
    await r.unmount()
    width = 390
  })
})

// The bar and the add button while the list scrolls (calm-steady-bar).
describe('the tab bar while the list scrolls', () => {
  let reduce = false
  beforeEach(() => {
    reduce = false
    window.matchMedia = ((q: string) => ({
      matches: /prefers-reduced-motion/.test(q) ? reduce : minWidthPx(q) <= width, media: q, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
  })
  afterEach(() => { vi.restoreAllMocks() })
  const content = () => document.querySelector<HTMLElement>('#content')!
  // Once the shell is up, setTimeout is faked so the test moves the clock itself (the
  // teardown puts real timers back; IndexedDB settles on setImmediate, which stays real).
  async function renderScrolling() {
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!bar() && !!document.querySelector('#content'), 'the tab bar')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    return r
  }
  const elapse = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  // Dispatched inside act, so React commits the bar's new state before this returns
  // (outside act the update was left to the scheduler and could land after the assertion).
  async function scrollTo(y: number) {
    const el = content()
    Object.defineProperty(el, 'scrollHeight', { value: 3000, configurable: true })
    Object.defineProperty(el, 'clientHeight', { value: 600, configurable: true })
    el.scrollTop = y
    await act(async () => { el.dispatchEvent(new Event('scroll')) })
  }
  const add = () => document.querySelector('[data-add-button]')!

  it('keeps the bar and the add button in place while the list scrolls (calm-steady-bar)', async () => {
    const r = await renderScrolling()
    await scrollTo(60)
    await scrollTo(300)
    await elapse(1000)
    expect(bar()!.hasAttribute('data-minimised')).toBe(false)
    expect(tab('today').className).toContain('min-h-14')
    expect(add().hasAttribute('data-away')).toBe(false)
    expect(add().className).not.toContain('translate-y')
    await r.unmount()
  })

  it('the room under the content follows the bar (#1908)', async () => {
    // The bar's box as the browser lays it out: 56 px tabs on a touch screen, 34 px of safe area.
    // Only the observers watching the bar are called back, as a browser would.
    const observers: { cb: () => void; targets: Element[] }[] = []
    vi.stubGlobal('ResizeObserver', class {
      entry: { cb: () => void; targets: Element[] }
      constructor(cb: () => void) { this.entry = { cb, targets: [] }; observers.push(this.entry) }
      observe(el: Element) { this.entry.targets.push(el) }
      unobserve() {}
      disconnect() { this.entry.targets = [] }
    })
    // Restored by the describe's afterEach, also when an assertion fails half-way.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const h = this.hasAttribute('data-tab-bar') ? 56 + 1 + 34 : 0
      // The bar floats: the room is measured from its top to the bottom of the screen.
      const top = h ? innerHeight - h : 0
      return { height: h, width: 0, top, left: 0, right: 0, bottom: top + h, x: 0, y: 0, toJSON() {} } as DOMRect
    })
    const room = () => document.documentElement.style.getPropertyValue('--tab-bar-h')
    const resized = async () => { await act(async () => { observers.filter((o) => o.targets.includes(bar()!)).forEach((o) => o.cb()) }) }
    const r = await renderScrolling()
    expect(document.querySelector<HTMLElement>('#content')!.style.paddingBottom).toContain('var(--tab-bar-h')
    expect(room()).toBe('91px')
    await scrollTo(60)
    await resized()
    expect(room()).toBe('91px')
    await r.unmount()
    // Without the bar the shell falls back to its full height again.
    expect(room()).toBe('')
  })

  it('a bar that is not drawn takes no room (the calendar\'s Day and Week on a computer)', async () => {
    // Hidden from 48 rem up, the bar's box is empty at the top of the screen: that is no room, not the whole height.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ height: 0, width: 0, top: 0, left: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON() {} }) as DOMRect)
    const r = await renderScrolling()
    expect(document.documentElement.style.getPropertyValue('--tab-bar-h')).toBe('0px')
    await r.unmount()
  })

  it('the task page keeps both hidden, as a sheet did', async () => {
    const id = await createTask({ title: 'Read' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!bar(), 'the tab bar')
    await act(async () => { openTaskPanel(id) })
    await waitFor(() => bar() === null && location.pathname === `/task/${id}`, 'the task page')
    expect(bar()).toBeNull()
    expect(document.querySelector('[data-add-button]')).toBeNull()
    await r.unmount()
  })

  it('on the Notes page the add button starts a note (notes-home: the one add of that phone screen)', async () => {
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await act(async () => { navigate({ view: 'notes' }) })
    const add = () => document.querySelector<HTMLElement>('[data-add-button]')
    await waitFor(() => add()?.getAttribute('aria-label') === 'New note', 'the New note button')
    await act(async () => { add()!.click() })
    await waitFor(() => location.pathname === '/notes' && location.search === '?new=1' || location.pathname.startsWith('/notes/'), 'a new note started')
    await r.unmount()
  })

  it.each([false, true])('hides add while editing and keeps the note on Back offline (source: %s)', async (source) => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    // The List's add opens a new note; on a phone the Stream's add writes in its composer instead (notes-stream D2).
    localStorage.setItem(NOTES_VIEW_KEY, 'list')
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await act(async () => { navigate({ view: 'notes' }) })
    const add = () => document.querySelector<HTMLButtonElement>('[data-add-button]')!
    await waitFor(() => add()?.getAttribute('aria-label') === 'New note')
    await click(add())
    await waitFor(() => !!document.querySelector('.notes-editor[contenteditable="true"]'))
    expect(document.activeElement).toBe(document.querySelector('textarea[data-note-title-field]'))
    const id = location.pathname.split('/').at(-1)!
    expect(add()).toBeNull()
    expect(bar()).toBeTruthy()
    expect(document.querySelector('#content')!.hasAttribute('data-add-room')).toBe(false)
    if (source) {
      const editor = document.querySelector<HTMLElement>('.notes-editor[contenteditable="true"]')!
      await act(async () => { editor.focus() })
      await key(editor, 'M', { code: 'KeyM', keyCode: 77, ctrlKey: true, shiftKey: true })
      await waitFor(() => !!document.querySelector('textarea[data-notes-source]'))
      await type(document.querySelector<HTMLTextAreaElement>('textarea[data-notes-source]')!, 'The final sentence')
    }
    // Leave before the 400 ms save timers: unmount must retain both fields.
    const title = document.querySelector<HTMLTextAreaElement>('[data-note-title-field]')!
    await act(async () => { title.focus() })
    await type(title, 'Test note')
    await act(async () => {
      if (!source) {
        const view = noteViewOf(document.querySelector('.notes-editor[contenteditable="true"]')!)!
        view.dispatch(view.state.tr.insertText('The final sentence'))
      }
      document.querySelector<HTMLElement>('[data-page-back]')!.click()
    })
    await waitFor(() => location.pathname === '/notes' && add()?.getAttribute('aria-label') === 'New note')
    await waitFor(async () => (await db.notes.get(id))?.description === 'The final sentence')
    expect((await db.notes.get(id))?.title).toBe('Test note')
    expect(await db.notes.count()).toBe(1)
    expect(add().querySelector('[data-icon="plus"]')).toBeTruthy()
    // Reopening uses that same note, with its pending edits retained offline.
    await act(async () => { navigate({ view: 'notes', id }) })
    await waitFor(() => document.querySelector('.notes-editor[contenteditable="true"]')?.textContent === 'The final sentence')
    expect(document.querySelector<HTMLTextAreaElement>('[data-note-title-field]')!.value).toBe('Test note')
    expect(add()).toBeNull()
    await click(document.querySelector('[data-page-back]')!)
    expect(location.pathname).toBe('/notes')
    expect(await db.notes.count()).toBe(1)
    await click(add())
    await waitFor(() => location.pathname.startsWith('/notes/') && location.pathname !== `/notes/${id}`)
    await waitFor(() => document.activeElement === document.querySelector('textarea[data-note-title-field]'))
    expect(await db.notes.count()).toBe(2)
    await r.unmount()
  })

  it('hides add on a read-only note without enabling editing or creating a note', async () => {
    const project = await createProject({ name: 'Shared' })
    const id = await createNote({ title: 'Read only', description: 'Kept', project_id: project })
    await db.memberships.put({ projectId: project, role: 'viewer', ownerId: 'other', members: [] })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await act(async () => { navigate({ view: 'notes', id }) })
    await waitFor(() => !!document.querySelector(`[data-note-page="${id}"] [data-note-title-field]`))
    expect(document.querySelector('textarea[data-note-title-field]')).toBeNull()
    expect(document.querySelector('.notes-editor[contenteditable="true"]')).toBeNull()
    expect(document.querySelector('[data-add-button]')).toBeNull()
    await click(document.querySelector('[data-page-back]')!)
    expect(location.pathname).toBe('/notes')
    expect(await db.notes.count()).toBe(1)
    expect((await db.notes.get(id))?.description).toBe('Kept')
    await r.unmount()
  })

  it('hides the New note plus for a daily note and keeps Back', async () => {
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await act(async () => { navigate({ view: 'notes', day: '2026-11-27' }) })
    await waitFor(() => !!document.querySelector('[data-page-back]'))
    expect(document.querySelector('[data-add-button]')).toBeNull()
    expect(bar()).toBeTruthy()
    await click(document.querySelector('[data-page-back]')!)
    await waitFor(() => document.querySelector('[data-add-button]')?.getAttribute('aria-label') === 'New note')
    await r.unmount()
  })
})

// Hosted in the native frame (native-chrome-android D3): the app draws the tab bar, the add
// button and Back; the page leaves them out and answers the frame's taps.
describe('hosted in the native frame', () => {
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({
      matches: /prefers-reduced-motion/.test(q) ? false : minWidthPx(q) <= width, media: q, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
  })
  afterEach(() => { setFrameState({ available: false, setting: false, hosted: false, insetBottom: 0 }); vi.useRealTimers() })

  it('hides the native add action on open notes and restores it on Notes', async () => {
    const id = await createNote({ title: 'Kept' })
    const chrome: { shown: boolean; minimised: boolean; add: boolean }[] = []
    const off = setFrameOut({ chrome: (c) => void chrome.push(c), setting: () => {} })
    setFrameState({ available: true, setting: true, hosted: true, insetBottom: 64 })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await act(async () => { navigate({ view: 'notes' }) })
    await waitFor(() => chrome.at(-1)?.add === true)
    for (const route of [{ view: 'notes', id }, { view: 'notes', day: '2026-12-08' }] as const) {
      await act(async () => { navigate(route) })
      await waitFor(() => chrome.at(-1)?.add === false)
      expect(chrome.at(-1)?.shown).toBe(true)
      expect(document.querySelector('#content')!.hasAttribute('data-add-room')).toBe(false)
    }
    await act(async () => { navigate({ view: 'notes' }) })
    await waitFor(() => chrome.at(-1)?.add === true)
    off()
    await r.unmount()
  })

  it('keeps the native sheet out of a reusable list, whose add suggests its ticked items (#3602)', async () => {
    const shop = await createProject({ name: 'Shopping' })
    await updateProject(shop, { reusable: true })
    const work = await createProject({ name: 'Work' })
    const chrome: { addTask?: boolean }[] = []
    const off = setFrameOut({ chrome: (c) => void chrome.push(c), setting: () => {} })
    setFrameState({ available: true, setting: true, hosted: true, insetBottom: 64 })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await act(async () => { navigate({ view: 'project', id: work }) })
    await waitFor(() => chrome.at(-1)?.addTask === true, 'the native sheet on a list')
    await act(async () => { navigate({ view: 'project', id: shop }) })
    await waitFor(() => chrome.at(-1)?.addTask === false, 'the web sheet on a reusable list')
    await act(async () => { navigate({ view: 'today' }) })
    off()
    await r.unmount()
  })

  it('leaves out its tab bar and add button, keeps the room the native bar takes, and answers its taps', async () => {
    const chrome: { shown: boolean; minimised: boolean; add: boolean; addTask?: boolean; projects?: boolean }[] = []
    const offOut = setFrameOut({ chrome: (c) => void chrome.push(c), setting: () => {} })
    setFrameState({ available: true, setting: true, hosted: true, insetBottom: 64 })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('#content') && frameActions() !== null, 'the hosted shell')
    expect(bar()).toBeNull()
    expect(document.querySelector('[data-add-button]')).toBeNull()
    expect(document.documentElement.style.getPropertyValue('--tab-bar-h')).toBe('64px')


    // The page's scroll leaves the frame's bar and add button in place (calm-steady-bar).
    const el = document.querySelector<HTMLElement>('#content')!
    Object.defineProperty(el, 'scrollHeight', { value: 3000, configurable: true })
    Object.defineProperty(el, 'clientHeight', { value: 600, configurable: true })
    el.scrollTop = 80
    await act(async () => { el.dispatchEvent(new Event('scroll')) })
    // On a list the add button adds a task, so the frame may open its own sheet (native-quick-add D4);
    // Search is in the page's header, so the frame's bar ends with Projects (calm-mobile D2).
    expect(chrome[0]).toEqual({ shown: true, minimised: false, add: true, addTask: true, projects: true })
    expect(chrome.at(-1)).toEqual({ shown: true, minimised: false, add: true, addTask: true, projects: true })
    await act(async () => { frameActions()!.tab('today', false) })
    await waitFor(() => location.pathname === '/today', 'Today open')
    await act(async () => { frameActions()!.tab('projects', false) })
    await waitFor(() => location.pathname === '/projects', 'Projects open')
    await act(async () => { frameActions()!.openQuickAdd() })
    await waitFor(() => !!document.querySelector('[role="dialog"]'), 'quick add open')
    await key(document.querySelector('[role="dialog"]')!, 'Escape')
    await waitFor(() => !document.querySelector('[role="dialog"]'), 'quick add closed')
    // Native search's Search and commands: the command bar opens with its text (native-search D3).
    await act(async () => { frameActions()!.tab('search', false, 'new label') })
    await waitFor(() => document.querySelector<HTMLInputElement>('[role="dialog"] input')?.value === 'new label', 'the bar with the text')
    await key(document.querySelector('[role="dialog"]')!, 'Escape')
    await waitFor(() => !document.querySelector('[role="dialog"]'), 'the bar closed')

    // Native screens off: the page draws its own chrome again.
    await act(async () => { setFrameState({ available: true, setting: false, hosted: false, insetBottom: 0 }) })
    await waitFor(() => !!bar(), 'the web tab bar back')
    expect(frameActions()).toBeNull()
    offOut()
    await r.unmount()
  })

  it('leaves out its own sidebar beside the native tablet frame\'s, and keeps the page usable (native-tablet-android D1)', async () => {
    width = 1024
    setFrameState({ available: true, setting: true, hosted: true, insetBottom: 0, sidebar: true })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-app-frame]'), 'the page')
    expect(document.querySelector('#sidebar')).toBeNull()
    expect(document.querySelector('[data-app-frame]')!.hasAttribute('inert')).toBe(false)
    await act(async () => { setFrameState({ available: true, setting: true, hosted: true, insetBottom: 0 }) })
    await waitFor(() => !!document.querySelector('#sidebar'), 'the web sidebar back')
    await r.unmount()
  })

  it('keeps the page clear of the frame\'s rail when it is drawn under it (#3622)', async () => {
    width = 1024
    setFrameState({ available: true, setting: true, hosted: true, insetBottom: 0, sidebar: true, insetStart: 96 })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-app-frame]'), 'the page')
    expect((document.querySelector('[data-app-frame]') as HTMLElement).style.marginInlineStart).toBe('96px')
    await act(async () => { setFrameState({ available: true, setting: true, hosted: true, insetBottom: 0, sidebar: true }) })
    expect((document.querySelector('[data-app-frame]') as HTMLElement).style.marginInlineStart).toBe('')
    await r.unmount()
  })
})
