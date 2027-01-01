// @vitest-environment happy-dom
// The sidebar scrolls as one (OpenSpec changes ux-overhaul and sidebar-small-screens,
// app-shell "Sidebar structure"): the workspace row is pinned at the top, the account
// at the bottom, and the destinations, views, projects and labels share one scroller.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setDestinationShown, setPromoted, setSidebarScheduleShown } from '../lib/appearance'
import { rememberCalendarMode } from '../lib/calendarMode'
import { db } from '../lib/db'
import { ensureFeedBaselines } from '../lib/feed'
import { createLabel } from '../lib/labels'
import { setCollapsedProjects } from '../lib/projects'
import { createView } from '../lib/views'
import { applyOps, createProject, createTask, resetDeviceId } from '../lib/ops'
import { setCurrentUserId } from '../lib/sharing'
import type { Membership, Op, User } from '../lib/types'
import { click, flush, key, render, spokenText, type, visibleText, waitFor, minWidthPx } from '../ui/test-utils'
import { setMethodMode } from '../lib/method/mode'
import { REVIEW_DEFAULTS } from '../lib/ops'
import { resetPanel } from './panel'
import { navigate } from './router'
import { sidebarFind } from './signals'
import { Shell } from './Shell'
import { Sidebar } from './Sidebar'
import budget from './budget.json'
import { resetSidebarLayout, setSidebarWidth, sidebarLayout, toggleSidebarCollapsed } from './sidebarLayout'


const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User

// happy-dom reports a 1024 px window with a fine pointer (the desktop sidebar). A touch
// screen (sidebar-compact-desktop): pointer queries answer coarse, widths as before.
const realMatchMedia = window.matchMedia
function touchScreen() {
  window.matchMedia = ((q: string) => {
    const matches = /pointer:\s*fine/.test(q) ? false : /pointer:\s*coarse/.test(q) ? true : realMatchMedia.call(window, q).matches
    return { matches, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }
  }) as typeof window.matchMedia
}
afterEach(() => { window.matchMedia = realMatchMedia })

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  resetSidebarLayout()
  resetPanel()
})
afterEach(() => { vi.unstubAllGlobals(); resetSidebarLayout() })

/** Labels and Filters start folded on a new device (sidebar-favourites D5): open them as a device that stored it. */
function openGroups(...ids: ('labels' | 'filters')[]) {
  for (const id of ids) localStorage.setItem(`ot.sidebar.group.${id}`, '1')
}


// The bell shows once a notification has reached the device (bell-when-needed D1).
const aNotice = () => db.notifications.put({ id: 'n1', kind: 'assigned', createdAt: 1, readAt: 1,
  payload: { assigneeId: 'u1', actorId: 'bob', actorName: 'Bob', taskId: 't1', taskTitle: 'T', projectId: null, projectName: '', at: 1 } } as never)

describe('one scroller', () => {
  it('everything between the workspace row and the footer scrolls as one, the destinations included (sidebar-small-screens, issue 2193)', async () => {
    for (let i = 0; i < 40; i++) await createProject({ name: `Project ${i}` })
    await createLabel({ name: 'errand' })
    openGroups('labels')
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    await waitFor(() => r.container.textContent!.includes('Project 39') && r.container.textContent!.includes('errand'))
    const side = r.container.querySelector('[data-sidebar]')!
    const scrollers = [...side.querySelectorAll('*')].filter((el) => /\boverflow-y-auto\b/.test(el.className))
    expect(scrollers).toHaveLength(1)
    const scroller = scrollers[0]
    expect(scroller.getAttribute('data-sidebar-scroll')).not.toBeNull()
    // Labels are not nested in the Projects list and share the one scroller.
    const labels = side.querySelector('nav[aria-label="Labels"]')!
    expect(labels).toBeTruthy()
    expect(scroller.contains(labels)).toBe(true)
    expect(side.querySelector('nav[aria-label="Projects"]')!.contains(labels)).toBe(false)
    // On a desktop More is a menu among the primary destinations (sidebar-compact-desktop), and both scroll with the groups:
    // many promoted destinations on a short screen never leave the projects without room.
    expect(side.querySelector('nav[data-sidebar-primary] [data-sidebar-more-menu]')).not.toBeNull()
    expect(scroller.contains(side.querySelector('nav[data-sidebar-primary]'))).toBe(true)
    const inbox = [...side.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith('Inbox'))!
    expect(scroller.contains(inbox)).toBe(true)
    // Pinned ends: the workspace row and the account row are outside the scroller.
    const account = side.querySelector('[data-account-menu]')!
    expect(account.textContent).toContain('Ada')
    expect(scroller.contains(side.querySelector('[data-sidebar-header]'))).toBe(false)
    expect(scroller.contains(account)).toBe(false)
    expect(side.querySelector('[data-sidebar-footer]')!.contains(account)).toBe(true)
    await r.unmount()
  })
})

const primaryOf = (root: ParentNode) => [...root.querySelectorAll('nav[data-sidebar-primary] [data-sidebar-item]')].map((b) => b.getAttribute('data-destination'))
const moreOf = (root: ParentNode) => root.querySelector('[data-testid="sidebar-more"]')!
const moreItems = (root: ParentNode) => [...moreOf(root).querySelectorAll('[data-sidebar-item]')].map((b) => b.getAttribute('data-destination'))
const moreToggle = (root: ParentNode) => moreOf(root).querySelector<HTMLButtonElement>('button[aria-expanded]')!

describe('primary destinations and More (ux-overhaul 4.1)', () => {
  // The inline More group is the touch layout (sidebar-compact-desktop); the desktop menu is tested below.
  beforeEach(touchScreen)

  it('on a touch screen the More group scrolls with the groups, so opening it on a short phone screen cannot squeeze the scroller away (sidebar-drawer-scroll)', async () => {
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    await waitFor(() => !!r.container.querySelector('[data-testid="sidebar-more"] button[aria-expanded]'), 'the More group')
    expect(r.container.querySelector('[data-sidebar-scroll]')!.contains(moreOf(r.container))).toBe(true)
    expect(r.container.querySelector('[data-sidebar-more-menu]')).toBeNull()
    await r.unmount()
  })

  // fewer-destinations D7: six primary destinations in every mode, within the interface budget.
  it('shows Inbox, Today, Upcoming, Anytime, Calendar and Views, then a closed More group; Updates only once a project is shared', async () => {
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-testid="sidebar-more"] button[aria-expanded]'), 'the More group')
    expect(primaryOf(r.container)).toEqual(['inbox', 'today', 'upcoming', 'anytime', 'day', 'views'])
    expect(primaryOf(r.container).length).toBeLessThanOrEqual(budget.MAX_PRIMARY_DESTINATIONS)
    expect(moreToggle(r.container).getAttribute('aria-expanded')).toBe('false')
    expect(moreItems(r.container)).toEqual([])
    await click(moreToggle(r.container))
    expect(moreItems(r.container)).toEqual(['completed', 'review', 'stats', 'focus', 'places', 'nearby', 'rules', 'trash', 'filter'])
    expect(localStorage.getItem('ot.sidebar.more')).toBe('1')
    // A shared project brings Updates; Assigned to me is a built-in view on the Views page now.
    await db.memberships.put({ projectId: 'p1', role: 'editor', ownerId: 'alice', members: [] } as Membership)
    await waitFor(() => moreItems(r.container).includes('feed'))
    expect(moreItems(r.container)).toEqual(['completed', 'review', 'stats', 'focus', 'feed', 'places', 'nearby', 'rules', 'trash', 'filter'])
    await r.unmount()
  })

  it('More has no Habits entry, and a promoted Habits from before is not primary (habits-space D6)', async () => {
    await db.userPrefs.put({ id: 'me', sidebar_destinations: 'habits', habits: 'on' } as never)
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-space-switch] [data-segment="habits"]'), 'the Habits space in the switch')
    await click(moreToggle(r.container))
    expect(moreItems(r.container)).not.toContain('habits')
    expect(primaryOf(r.container)).not.toContain('habits')
    expect((await db.userPrefs.get('me'))?.sidebar_destinations).toBe('habits')
    await r.unmount()
  })

  it('hidden default-primary destinations leave primary and appear in More (sidebar-hide-all-items, #3292)', async () => {
    await setDestinationShown(null, 'anytime', false)
    await setDestinationShown(await db.userPrefs.get('me'), 'views', false)
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !primaryOf(r.container).includes('anytime') && !primaryOf(r.container).includes('views'), 'Anytime and Views hidden')
    expect(primaryOf(r.container)).toEqual(['inbox', 'today', 'upcoming', 'day'])
    await click(moreToggle(r.container))
    expect(moreItems(r.container).slice(0, 2)).toEqual(['anytime', 'views'])
    await setDestinationShown(await db.userPrefs.get('me'), 'anytime', true)
    await waitFor(() => primaryOf(r.container).includes('anytime'), 'Anytime restored')
    expect(primaryOf(r.container)).toEqual(['inbox', 'today', 'upcoming', 'anytime', 'day'])
    await r.unmount()
  })

  it('a promoted destination leaves More for the primary list, and Calendar opens the mode last used', async () => {
    await setPromoted(null, 'completed', true)
    rememberCalendarMode('week')
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => primaryOf(r.container).includes('completed'))
    expect(primaryOf(r.container)).toEqual(['inbox', 'today', 'upcoming', 'anytime', 'week', 'views', 'completed'])
    await click(moreToggle(r.container))
    expect(moreItems(r.container)).not.toContain('completed')
    // Day and Week are one active item.
    await r.rerender(<Sidebar route={{ view: 'day' }} user={user} />)
    await waitFor(() => r.container.querySelector('[data-destination="week"]')?.getAttribute('aria-current') === 'page', 'Week current on the day view')
    // Anytime in full and by First task per project are one destination.
    await r.rerender(<Sidebar route={{ view: 'anytime', first: true }} user={user} />)
    await waitFor(() => r.container.querySelector('[data-destination="anytime"]')?.getAttribute('aria-current') === 'page', 'Anytime current on its next actions')
    await r.unmount()
  })

  it('Review promoted (GitHub issue 3074): among the primary items with its due marker', async () => {
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: Date.now() - 9 * 86_400_000, _clock: {} })
    await setPromoted(null, 'review', true)
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => primaryOf(r.container).includes('review'), 'Review primary')
    expect(primaryOf(r.container)).toEqual(['inbox', 'today', 'upcoming', 'anytime', 'day', 'views', 'review'])
    await waitFor(() => !!r.container.querySelector('nav[data-sidebar-primary] [data-destination="review"] [data-review-due]'), 'the due marker')
    await click(moreToggle(r.container))
    expect(moreItems(r.container)).not.toContain('review')
    await r.unmount()
  })

  it('Places that left the sidebar (fewer-destinations): stored promotions of Loop home, Next, Anytime and Someday are ignored and kept in the row; a promoted Someday is a favourite', async () => {
    await applyOps([{ id: 'x1', entity: 'user_prefs', entityId: 'me', field: 'sidebar_destinations', value: 'loop,next,anytime,someday,loop-of-the-future', ts: 5, device: 'laptop' } as Op])
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-favourite="list:someday"]'), 'Someday among the favourites')
    expect(primaryOf(r.container)).toEqual(['inbox', 'today', 'upcoming', 'anytime', 'day', 'views'])
    await click(moreToggle(r.container))
    for (const gone of ['loop', 'next', 'someday', 'waiting']) expect(moreItems(r.container)).not.toContain(gone)
    expect((await db.userPrefs.get('me'))?.sidebar_destinations).toBe('loop,next,anytime,someday,loop-of-the-future')
    await r.unmount()
  })

  it('Open Loops first keeps the same six destinations; the stored order still applies', async () => {
    await applyOps([
      { id: 'm1', entity: 'user_prefs', entityId: 'me', field: 'method_mode', value: 'first', ts: Date.now() + 1000, device: 'laptop' },
      { id: 'o1', entity: 'user_prefs', entityId: 'me', field: 'sidebar_order', value: 'today,inbox,someday,upcoming,calendar', ts: Date.now() + 1000, device: 'laptop' },
    ] as Op[])
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => primaryOf(r.container)[0] === 'today')
    expect(primaryOf(r.container)).toEqual(['today', 'inbox', 'upcoming', 'day', 'anytime', 'views'])
    expect((await db.userPrefs.get('me'))?.sidebar_order).toBe('today,inbox,someday,upcoming,calendar')
    await r.unmount()
  })

  it('carries the unread count on Updates, never on the More header (sidebar-v2 D7)', async () => {
    await setCurrentUserId('alice')
    await db.memberships.put({ projectId: 'p1', role: 'editor', ownerId: 'alice', members: [] } as Membership)
    await ensureFeedBaselines(1000)
    const byBob: Op[] = [
      { id: 'o1', entity: 'task', entityId: 'task-1', field: 'project_id', value: 'p1', ts: 2000, device: 'bob', actor: 'bob' },
      { id: 'o2', entity: 'task', entityId: 'task-1', field: 'title', value: 'Buy milk', ts: 2000, device: 'bob', actor: 'bob' },
      { id: 'o3', entity: 'task', entityId: 'task-1', field: 'created_at', value: 2000, ts: 2000, device: 'bob', actor: 'bob' },
    ]
    await applyOps(byBob)
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-testid="sidebar-more"] button[aria-expanded]'), 'the More group')
    expect(moreOf(r.container).querySelector('[data-unread-count]')).toBeNull()
    await click(moreToggle(r.container))
    await waitFor(() => moreOf(r.container).querySelector('[data-destination="feed"] [data-unread-count]') !== null)
    expect(moreOf(r.container).querySelector('[data-destination="feed"] [data-unread-count]')?.getAttribute('data-unread-count')).toBe('1')
    expect(moreOf(r.container).querySelector('button[aria-expanded] [data-unread-count]')).toBeNull()
    // Closed again, with the count loaded: still nothing on the header.
    await click(moreToggle(r.container))
    await waitFor(() => moreItems(r.container).length === 0, 'More closed')
    expect(moreOf(r.container).querySelector('[data-unread-count]')).toBeNull()
    await r.unmount()
  })
})

describe('unread changes on a project row (quiet-unread D3)', () => {
  it('shows a dot, not a count', async () => {
    await setCurrentUserId('alice')
    const id = await createProject({ name: 'Groceries' })
    await db.memberships.put({ projectId: id, role: 'editor', ownerId: 'alice', members: [] } as Membership)
    await ensureFeedBaselines(1000)
    await applyOps(['Milk', 'Eggs'].flatMap((title, i): Op[] => [
      { id: `${i}a`, entity: 'task', entityId: `t${i}`, field: 'project_id', value: id, ts: 2000 + i * 10_000, device: 'bob', actor: 'bob' },
      { id: `${i}b`, entity: 'task', entityId: `t${i}`, field: 'title', value: title, ts: 2000 + i * 10_000, device: 'bob', actor: 'bob' },
      { id: `${i}c`, entity: 'task', entityId: `t${i}`, field: 'created_at', value: 2000, ts: 2000 + i * 10_000, device: 'bob', actor: 'bob' },
    ]))
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    const row = () => r.container.querySelector(`[data-project-id="${id}"]`)
    await waitFor(() => !!row()?.querySelector('[data-unread]'), 'the dot')
    expect(row()?.querySelector('[data-unread-count]')).toBeNull()
    expect(spokenText(row()!)).toContain('Unread changes')
    await r.unmount()
  })
})

describe('the desktop sidebar (sidebar-compact-desktop)', () => {
  const menuItems = () => [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].map((b) => b.getAttribute('data-menu-label'))
  const moreButton = (root: ParentNode) => root.querySelector<HTMLButtonElement>('[data-sidebar-more-menu] button[aria-haspopup="menu"]')!

  it('opens More as a menu from a group-style heading; a chosen item navigates; the review due marker is on Review (sidebar-v2 D7)', async () => {
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!moreButton(r.container), 'the More menu button')
    expect(r.container.querySelector('[data-testid="sidebar-more"]')).toBeNull()
    const trigger = moreButton(r.container)
    expect(trigger.getAttribute('aria-label')).toBeNull()
    // A group heading: the label alone, no icon and no marker, even with the review due.
    expect(trigger.textContent).toBe('More')
    expect(trigger.className).toContain('uppercase')
    expect(trigger.querySelector('[data-icon="ellipsis"]')).toBeNull()
    expect(trigger.querySelector('[data-dot]')).toBeNull()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    await click(trigger)
    // The review state arrives on its own: wait for its marker on the Review entry.
    await waitFor(() => menuItems().length > 0 && !!document.querySelector('[data-menu-label="Review"]')?.textContent?.includes('Review due'), 'the More menu with Review due')
    expect(menuItems()).toEqual(['Completed', 'Review', 'Statistics', 'Focus', 'Locations', 'Nearby', 'Routines', 'Trash', 'New view'])
    // Never reviewed: the dot and the words are on the Review entry.
    const reviewItem = document.querySelector('[data-menu-label="Review"]')!
    expect(reviewItem.textContent).toContain('Review due')
    expect(reviewItem.querySelector('[data-menu-marker] [data-dot]')).not.toBeNull()
    await click(document.querySelector<HTMLElement>('[data-menu-label="Completed"]')!)
    await waitFor(() => window.location.pathname === '/completed')
    expect(document.querySelector('[role="menu"]')).toBeNull()
    // While a More destination is open, the More heading is marked as the current place.
    await r.rerender(<Sidebar route={{ view: 'completed' }} user={user} />)
    expect(moreButton(r.container).getAttribute('aria-current')).toBe('true')
    await r.unmount()
  })

  it('hiding Anytime and Views moves them into the desktop More menu, where clicking navigates and marks More current (sidebar-hide-all-items, #3292)', async () => {
    await setDestinationShown(null, 'anytime', false)
    await setDestinationShown(await db.userPrefs.get('me'), 'views', false)
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !primaryOf(r.container).includes('anytime') && !primaryOf(r.container).includes('views'), 'hidden from primary')
    expect(primaryOf(r.container)).toEqual(['inbox', 'today', 'upcoming', 'day'])
    await click(moreButton(r.container))
    await waitFor(() => menuItems().includes('Anytime') && menuItems().includes('Views'), 'shown in desktop More menu')
    await click(document.querySelector<HTMLElement>('[data-menu-label="Anytime"]')!)
    await waitFor(() => window.location.pathname === '/anytime')
    await r.rerender(<Sidebar route={{ view: 'anytime' }} user={user} />)
    expect(moreButton(r.container).getAttribute('aria-current')).toBe('true')
    await setDestinationShown(await db.userPrefs.get('me'), 'anytime', true)
    await waitFor(() => primaryOf(r.container).includes('anytime'), 'Anytime restored to primary')
    // Hiding the bottom Schedule box removes it completely instead of only collapsing it (#3292).
    expect(r.container.querySelector('[data-sidebar-schedule]')).not.toBeNull()
    await setSidebarScheduleShown(await db.userPrefs.get('me'), false)
    await waitFor(() => r.container.querySelector('[data-sidebar-schedule]') === null, 'Schedule box hidden')
    await setSidebarScheduleShown(await db.userPrefs.get('me'), true)
    await waitFor(() => r.container.querySelector('[data-sidebar-schedule]') !== null, 'Schedule box restored')
    await r.unmount()
  })

  it('puts Search beside the name; the footer is one row with the account menu, the bell and collapse', async () => {
    await aNotice()
    const r = await render(<Sidebar route={{ view: 'help' }} user={user} onSearch={() => {}} onShortcuts={() => {}} />)
    await waitFor(() => !!r.container.querySelector('[data-palette-button]') && !!r.container.querySelector('[data-sidebar-footer] [data-footer-icons] [data-notifications]'), 'the header and footer')
    const search = r.container.querySelector('[data-palette-button]')!
    expect(search.getAttribute('aria-label')).toBe('Search and commands')
    expect(search.getAttribute('aria-keyshortcuts')).toBe('Control+K Meta+K')
    expect(r.container.querySelector('[data-sidebar-footer]')!.contains(search)).toBe(false)
    const row = r.container.querySelector('[data-sidebar-footer] [data-footer-icons]')!
    const names = [...row.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))
    expect(names).toEqual(expect.arrayContaining(['Notifications']))
    // The toggle moved to the page header (precision-shell D2); the footer keeps it only on the collapsed rail.
    expect(names).not.toContain('Collapse sidebar')
    // Help and Keyboard shortcuts are in the account menu now; the account control is current on Help.
    expect(row.querySelector('[data-help-button]')).toBeNull()
    expect(row.querySelector('[data-account-menu]')?.getAttribute('aria-current')).toBe('page')
    await r.unmount()
  })

  it('on a phone the footer is the same one row (no full-width Help row), and the rail keeps Search at the top, above Add task (sidebar-room D3)', async () => {
    const original = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} onSearch={() => {}} />)
      await waitFor(() => !!r.container.querySelector('[data-sidebar-footer] [data-account-menu]'), 'the footer')
      expect(r.container.querySelector('[data-sidebar-footer] [data-help-button]')).toBeNull()
      expect(r.container.querySelectorAll('[data-sidebar-footer] [data-footer-icons]')).toHaveLength(1)
      expect(r.container.querySelector('[data-sidebar-footer] [data-account-menu]')).not.toBeNull()
      await r.unmount()
    } finally { window.matchMedia = original }
    const rail = await render(<Sidebar route={{ view: 'inbox' }} user={user} onSearch={() => {}} onAddTask={() => {}} collapsed />)
    await waitFor(() => !!rail.container.querySelector('[data-sidebar-header] [data-palette-button]') && !!rail.container.querySelector('[data-account-menu]'), 'the rail')
    expect(rail.container.querySelector('[data-sidebar-footer] [data-palette-button]')).toBeNull()
    const top = [...rail.container.querySelectorAll('[data-sidebar-header] [data-add-task-button], [data-sidebar-header] [data-palette-button]')]
    expect(top.map((e) => e.hasAttribute('data-add-task-button') ? 'add' : 'search')).toEqual(['search', 'add'])
    expect(rail.container.querySelector('[data-account-menu]')?.getAttribute('aria-label')).toBe('Account menu for Ada')
    await rail.unmount()
  })

  it('the Notes space has no Add task in the header: the workspace control and Search only (sidebar-room)', async () => {
    const r = await render(<Sidebar route={{ view: 'notes' }} user={user} onSearch={() => {}} onAddTask={() => {}} />)
    await waitFor(() => !!r.container.querySelector('[data-sidebar-header] [data-palette-button]'), 'the header')
    expect(r.container.querySelector('[data-add-task-button]')).toBeNull()
    expect(r.container.querySelector('[data-sidebar-header] [data-palette-button]')).not.toBeNull()
    // Add task's place stays, empty, so Search is where it is in the Tasks space.
    const slot = r.container.querySelector('[data-sidebar-header] [data-add-slot]')!
    expect(slot.getAttribute('aria-hidden')).toBe('true')
    expect(slot.className).toContain('ui-btn--sm')
    expect(r.container.querySelector('[data-sidebar-header] [data-palette-button]')!.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await r.unmount()
  })

  it('shows no Filters or Labels group while there is nothing in it, and brings each back with its first item', async () => {
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-sidebar-group="Projects"]'), 'the groups')
    const groups = () => [...r.container.querySelectorAll('[data-sidebar-group]')].map((g) => g.getAttribute('data-sidebar-group'))
    expect(groups()).toEqual(['Projects'])
    expect(r.container.textContent).not.toContain('Save a filter')
    expect(r.container.textContent).not.toContain('No labels yet')
    await createView({ name: 'Errands', query: 'today', pinned: false })
    await waitFor(() => groups().includes('Views'))
    await createLabel({ name: 'errand' })
    await waitFor(() => groups().includes('Labels'))
    // The order is Projects, Labels, Filters (sidebar-favourites D5); an unpinned filter adds no Favourites group.
    expect(groups()).toEqual(['Projects', 'Labels', 'Views'])
    await r.unmount()
  })

  it('rows are 32 px with a fine pointer and keep 36 px for touch; the scroller has the thin scrollbar and fade markers', async () => {
    await createProject({ name: 'Home' })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector('[data-project-id]') !== null)
    const cls = r.container.querySelector('[data-destination="inbox"]')!.className
    expect(cls).toContain('min-h-9')
    expect(cls).toContain('pointer-fine:min-h-8')
    expect(r.container.querySelector('[data-sidebar-scroll]')!.classList.contains('ui-scroller')).toBe(true)
    await r.unmount()
  })
})

describe('resize and collapse (ux-overhaul 4.9)', () => {
  it('keeps the width between 15 and 22.5 rem in half-rem steps, per device', () => {
    expect(sidebarLayout()).toEqual({ width: 16, collapsed: false })
    setSidebarWidth(10)
    expect(sidebarLayout().width).toBe(15)
    setSidebarWidth(30)
    expect(sidebarLayout().width).toBe(22.5)
    setSidebarWidth(16.3)
    expect(sidebarLayout().width).toBe(16.5)
    expect(localStorage.getItem('ot.sidebar.width')).toBe('16.5')
    toggleSidebarCollapsed()
    expect(sidebarLayout().collapsed).toBe(true)
    expect(localStorage.getItem('ot.sidebar.collapsed')).toBe('1')
    toggleSidebarCollapsed()
    expect(sidebarLayout().collapsed).toBe(false)
  })

  it('collapsed to icons, the rail keeps every destination with its name for assistive technology and no group headings', async () => {
    await createProject({ name: 'Home' })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} collapsed />)
    await waitFor(() => r.container.querySelector('[data-project-id]') !== null)
    expect(r.container.querySelector('[data-sidebar-collapsed]')).toBeTruthy()
    expect(primaryOf(r.container)).toEqual(['inbox', 'today', 'upcoming', 'anytime', 'day', 'views'])
    const inbox = r.container.querySelector('[data-destination="inbox"]')!
    expect(inbox.querySelector('.sr-only')?.textContent).toBe('Inbox')
    expect(inbox.querySelector('[data-count]')).toBeNull()
    expect(r.container.textContent).not.toContain('Projects')
    expect(r.container.textContent).not.toContain('OpenTodo')
    await r.unmount()
  })

  it('[ toggles the rail from 1024 px and the separator resizes with the arrow keys', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    const original = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: /64rem/.test(q), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      navigate({ view: 'inbox' })
      const r = await render(<Shell user={user} onLogout={() => {}} />)
      await waitFor(() => document.querySelector('aside[data-sidebar]') !== null)
      const aside = () => document.querySelector('aside[data-sidebar]')!
      expect(aside().getAttribute('data-sidebar-width')).toBe('16')
      const sep = document.querySelector('[role="separator"][aria-label="Resize sidebar"]')!
      expect(sep.getAttribute('aria-valuenow')).toBe('16')
      await key(sep, 'ArrowRight')
      await waitFor(() => aside().getAttribute('data-sidebar-width') === '16.5')
      await key(sep, 'End')
      await waitFor(() => aside().getAttribute('data-sidebar-width') === '22.5')

      await key(document.body, '[')
      await waitFor(() => aside().getAttribute('data-sidebar-width') === 'collapsed')
      expect(document.querySelector('[role="separator"][aria-label="Resize sidebar"]')).toBeNull()
      await key(document.body, '[')
      await waitFor(() => aside().getAttribute('data-sidebar-width') === '22.5')
      // The toggle sits on the sidebar's edge, not in the page header (sidebar-edge-toggle D2).
      const edge = () => aside().querySelector<HTMLButtonElement>('button[data-sidebar-edge]')!
      expect(document.querySelector('[data-page-header] [data-sidebar-toggle]')).toBeNull()
      expect([edge().getAttribute('aria-label'), edge().getAttribute('aria-expanded'), edge().getAttribute('aria-controls')]).toEqual(['Hide sidebar', 'true', aside().id])
      await click(edge())
      await waitFor(() => aside().getAttribute('data-sidebar-width') === 'collapsed')
      expect([edge().getAttribute('aria-label'), edge().getAttribute('aria-expanded')]).toEqual(['Show sidebar', 'false'])
      await click(edge())
      await waitFor(() => aside().getAttribute('data-sidebar-width') === '22.5')
      // The calendar keeps [ for its range.
      navigate({ view: 'day' })
      await waitFor(() => !!document.querySelector('[data-day-header]'), 'the day view')
      const shown = () => document.querySelector('[data-day-header]')?.getAttribute('data-day-header')
      const before = shown()
      await key(document.body, '[')
      // The calendar took the key: it moved to the previous day.
      await waitFor(() => shown() !== before, 'the calendar to move back a day')
      expect(aside().getAttribute('data-sidebar-width')).toBe('22.5')
      await r.unmount()
    } finally {
      window.matchMedia = original
    }
  })
})

describe('children read as children (ux-feedback-2 D6)', () => {
  it('16 px per level, guide lines beside every descendant (decoration only), 6 px after an expanded root, the path as a tooltip', async () => {
    const work = await createProject({ name: 'Work' })
    const client = await createProject({ name: 'Client A', parent_id: work })
    const q4 = await createProject({ name: 'Q4 launch', parent_id: client })
    const hiring = await createProject({ name: 'Hiring', parent_id: work })
    const home = await createProject({ name: 'Home' })
    await setCollapsedProjects(new Set())
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    await waitFor(() => !!r.container.querySelector(`[data-project-row="${q4}"]`))
    const rowOf = (id: string) => r.container.querySelector<HTMLElement>(`[data-project-row="${id}"]`)!
    expect([work, client, q4, hiring, home].map((id) => rowOf(id).style.paddingInlineStart)).toEqual(['0rem', '1rem', '2rem', '1rem', '0rem'])
    expect([work, client, q4, hiring, home].map((id) => rowOf(id).querySelectorAll('[data-guide-line]').length)).toEqual([0, 1, 2, 1, 0])
    for (const line of r.container.querySelectorAll('[data-guide-line]')) expect(line.getAttribute('aria-hidden')).toBe('true')
    // Hiring ends Work's subtree: 6 px before Home; other rows are 2 px apart.
    expect(rowOf(hiring).className).toContain('mb-1.5')
    expect(rowOf(client).className).toContain('mb-0.5')
    expect(r.container.querySelector(`[data-project-id="${q4}"]`)!.getAttribute('title')).toBe('Work › Client A › Q4 launch')
    expect(r.container.querySelector(`[data-project-id="${work}"]`)!.hasAttribute('title')).toBe(false)
    await r.unmount()
  })

  it('Guide lines stop at the capped indentation on a deep tree', async () => {
    let parent: string | null = null
    const ids: string[] = []
    for (const name of ['L0', 'L1', 'L2', 'L3', 'L4']) { parent = await createProject({ name, parent_id: parent }); ids.push(parent) }
    await setCollapsedProjects(new Set())
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    await waitFor(() => !!r.container.querySelector(`[data-project-row="${ids[4]}"]`))
    const deepest = r.container.querySelector<HTMLElement>(`[data-project-row="${ids[4]}"]`)!
    expect(deepest.querySelectorAll('[data-guide-line]').length).toBe(3)
    expect(deepest.style.paddingInlineStart).toBe('3rem')
    expect(r.container.querySelector(`[data-project-id="${ids[4]}"]`)!.getAttribute('title')).toBe('L0 › L1 › L2 › L3 › L4')
    await r.unmount()
  })
})

// ---- sidebar-groups: collapsible groups, tree defaults, find in the sidebar ----

/** Thirty projects in nine roots, as the exploration seeded them. */
async function seedTree(): Promise<Record<string, string>> {
  const ids: Record<string, string> = {}
  const add = async (name: string, parent?: string) => { ids[name] = await createProject({ name, parent_id: parent ? ids[parent] : null }) }
  await add('Work'); await add('Website launch', 'Work'); await add('Design', 'Website launch'); await add('Content', 'Website launch')
  await add('Q4 planning', 'Work'); await add('Hiring', 'Work'); await add('Backend engineer', 'Hiring'); await add('Designer', 'Hiring')
  await add('Customer calls', 'Work'); await add('Acme', 'Customer calls'); await add('Globex', 'Customer calls')
  await add('Home'); await add('Kitchen renovation', 'Home'); await add('Garden', 'Home'); await add('Car', 'Home')
  await add('Health'); await add('Running', 'Health'); await add('Finances'); await add('Taxes 2026', 'Finances'); await add('Investments', 'Finances')
  await add('Reading list'); await add('Side project'); await add('Docs', 'Side project'); await add('Mobile app', 'Side project')
  await add('Travel'); await add('Lisbon in May', 'Travel'); await add('Family'); await add('School', 'Family'); await add('Birthdays', 'Family'); await add('Someday maybe')
  return ids
}
const projectRows = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('[data-project-id]')].map((b) => b.querySelector('.truncate')?.textContent ?? '')
const groupOf = (root: ParentNode, title: string) => root.querySelector(`[data-sidebar-group="${title}"]`)!
const headingOf = (root: ParentNode, title: string) => groupOf(root, title).querySelector<HTMLButtonElement>('button[aria-expanded]')!
const menuItem = (label: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.includes(label))!

describe('collapsible groups (sidebar-groups 1.2)', () => {
  it('Filters folds with its count on the heading, remembers it on the device, and keeps its All action', async () => {
    await createProject({ name: 'Home' })
    for (let i = 1; i <= 6; i++) await createView({ name: `Filter ${i}`, query: 'p1', pinned: true })
    openGroups('filters')
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelectorAll('[data-view-id]').length === 6)
    expect(groupOf(r.container, 'Views').querySelector('[data-group-count]')).toBeNull()
    await click(headingOf(r.container, 'Views'))
    await waitFor(() => r.container.querySelectorAll('[data-view-id]').length === 0, 'Views folded')
    expect(r.container.querySelectorAll('[data-view-id]')).toHaveLength(0)
    expect(groupOf(r.container, 'Views').querySelector('[data-group-count]')?.textContent).toBe('6')
    expect(headingOf(r.container, 'Views').textContent).toContain('Views')
    expect(localStorage.getItem('ot.sidebar.group.filters')).toBe('0')
    // Projects starts right under the folded heading; the All action still works.
    expect(groupOf(r.container, 'Projects').querySelector('[data-project-id]')).not.toBeNull()
    await click(groupOf(r.container, 'Views').querySelector('button[aria-label="All views"]')!)
    expect(location.pathname).toBe('/views')
    await r.unmount()
    const again = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!again.container.querySelector('[data-sidebar-group="Views"] button[aria-expanded]'), 'the Views heading')
    expect(again.container.querySelectorAll('[data-view-id]')).toHaveLength(0)
    expect(headingOf(again.container, 'Views').getAttribute('aria-expanded')).toBe('false')
    // Other devices are not told: nothing synced, only localStorage.
    expect(await db.outbox.count()).toBeGreaterThan(0)
    expect((await db.outbox.toArray()).some((o) => JSON.stringify(o).includes('ot.sidebar'))).toBe(false)
    await again.unmount()
  })

  it('every group folds; a folded group takes one line, and adding a label reopens Labels', async () => {
    await createProject({ name: 'Home' })
    await createLabel({ name: 'errand' })
    openGroups('labels')
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector('[data-label-row]') !== null)
    for (const g of ['Projects', 'Labels']) await click(headingOf(r.container, g))
    await waitFor(() => r.container.querySelector('[data-project-id]') === null && r.container.querySelector('[data-label-row]') === null, 'both groups folded')
    expect(r.container.querySelector('[data-project-id]')).toBeNull()
    expect(r.container.querySelector('[data-label-row]')).toBeNull()
    expect(groupOf(r.container, 'Projects').querySelector('[data-group-count]')?.textContent).toBe('1')
    expect(groupOf(r.container, 'Labels').querySelector('[data-group-count]')?.textContent).toBe('1')
    await click(groupOf(r.container, 'Labels').querySelector('button[aria-label="New label"]')!)
    await waitFor(() => headingOf(r.container, 'Labels').getAttribute('aria-expanded') === 'true', 'Labels reopened')
    expect(headingOf(r.container, 'Labels').getAttribute('aria-expanded')).toBe('true')
    expect(r.container.querySelector('[data-label-row]')).not.toBeNull()
    await r.unmount()
  })
})

describe('tree defaults and bulk toggles (sidebar-groups 2.2)', () => {
  it('a new device shows the roots only with subtree counts; Collapse all and Expand all; navigation reveals only the ancestors', async () => {
    const ids = await seedTree()
    await createTask({ title: 'Mock-ups', project_id: ids.Designer })
    await createTask({ title: 'Plan', project_id: ids.Work })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelectorAll('[data-project-id]').length === 9)
    expect(projectRows(r.container)).toEqual(['Work', 'Home', 'Health', 'Finances', 'Reading list', 'Side project', 'Travel', 'Family', 'Someday maybe'])
    // "Work" counts its whole subtree while collapsed (the counts follow the tasks, read on their own).
    await waitFor(() => r.container.querySelector(`[data-project-id="${ids.Work}"] [data-count]`)?.textContent === '2')
    // Expand all, then Collapse all, from the Projects header menu.
    await click(groupOf(r.container, 'Projects').querySelector('button[aria-label="Add or fold projects"]')!)
    await waitFor(() => !!menuItem('Expand all'))
    await click(menuItem('Expand all'))
    await waitFor(() => r.container.querySelectorAll('[data-project-id]').length === 30)
    expect(r.container.querySelector(`[data-project-id="${ids.Work}"] [data-count]`)?.textContent).toBe('1')
    await click(groupOf(r.container, 'Projects').querySelector('button[aria-label="Add or fold projects"]')!)
    await waitFor(() => !!menuItem('Collapse all'))
    await click(menuItem('Collapse all'))
    await waitFor(() => r.container.querySelectorAll('[data-project-id]').length === 9)
    // Opening a nested project (the palette, a link) expands its ancestors and nothing else.
    await r.rerender(<Sidebar route={{ view: 'project', id: ids.Designer }} user={user} />)
    await waitFor(() => r.container.querySelector(`[data-project-id="${ids.Designer}"]`) !== null)
    expect(projectRows(r.container)).toEqual(['Work', 'Website launch', 'Q4 planning', 'Hiring', 'Backend engineer', 'Designer', 'Customer calls', 'Home', 'Health', 'Finances', 'Reading list', 'Side project', 'Travel', 'Family', 'Someday maybe'])
    await r.unmount()
  })

  // sort-projects-by-name (issue 1956): the top-level projects, once, from the Projects header menu.
  it('Sort by name orders the top-level projects naturally, once', async () => {
    for (const name of ['10 Lee', 'beta', '2 Kim']) await createProject({ name })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => projectRows(r.container).length === 3)
    await click(groupOf(r.container, 'Projects').querySelector('button[aria-label="Add or fold projects"]')!)
    await waitFor(() => !!menuItem('Sort by name'))
    await click(menuItem('Sort by name'))
    await waitFor(() => projectRows(r.container).join() === '2 Kim,10 Lee,beta', 'the projects in name order')
    await createProject({ name: '1 Ito' })
    await waitFor(() => projectRows(r.container).join() === '2 Kim,10 Lee,beta,1 Ito', 'a new project still goes last')
    await r.unmount()
  })

  it('offers no Sort by name with fewer than two top-level projects the user may move', async () => {
    await createProject({ name: 'Mine' })
    const shared = await createProject({ name: 'Shared' })
    await db.memberships.put({ projectId: shared, scope: `project:${shared}`, role: 'editor', members: [] } as unknown as Membership)
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => projectRows(r.container).length === 2)
    await click(groupOf(r.container, 'Projects').querySelector('button[aria-label="Add or fold projects"]')!)
    await waitFor(() => !!menuItem('Expand all'))
    expect(menuItem('Sort by name')).toBeFalsy()
    await r.unmount()
  })

  it('a shared project whose other members all left has no shared mark (#4104)', async () => {
    const alone = await createProject({ name: 'Garden' })
    await db.memberships.put({ projectId: alone, role: 'owner', ownerId: 'u1', members: [{ userId: 'u1', name: 'Ada', email: 'ada@example.com', role: 'owner' }] } as unknown as Membership)
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-sidebar-item]') && spokenText(r.container).includes('Garden'), 'the project row')
    expect(r.container.querySelector('[data-shared-mark]')).toBeNull()
    expect(spokenText(r.container)).not.toContain('Shared project')
    await r.unmount()
  })

  it('the shared mark keeps \'Shared project\' in the row\'s name, outside the trail (sidebar-room D4)', async () => {
    const shared = await createProject({ name: 'Home renovation' })
    await db.memberships.put({ projectId: shared, scope: `project:${shared}`, role: 'editor', members: [] } as unknown as Membership)
    await createTask({ title: 'Quotes', project_id: shared })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-shared-mark]') && !!r.container.querySelector('[data-row-trail] [data-count]'), 'the shared mark and the count')
    const mark = r.container.querySelector<HTMLElement>('[data-shared-mark]')!
    const row = mark.closest('[data-sidebar-item]')!
    expect(spokenText(row)).toContain('Shared project')
    expect(spokenText(row)).toContain('1 open task')
    // The mark and the count are in the trail; the words are not, so the name keeps them whatever the trail shows.
    const trail = row.querySelector('[data-row-trail]')!
    expect(trail.contains(mark)).toBe(true)
    expect(trail.querySelector('.sr-only')).toBeNull()
    await r.unmount()
  })

  it('a project row\'s end lays over the name with a mouse: menu and trail take no width, show on hover, focus, an open menu and the current row (sidebar-room D4)', async () => {
    const pid = await createProject({ name: 'Home renovation with a rather long project name' })
    await createTask({ title: 'Quotes', project_id: pid })
    const r = await render(<Sidebar route={{ view: 'project', id: pid }} user={user} />)
    await waitFor(() => !!r.container.querySelector(`[data-project-row="${pid}"] [data-row-trail] [data-count]`), 'the row')
    const li = r.container.querySelector(`[data-project-row="${pid}"]`)!
    expect(li.classList.contains('ui-room-row')).toBe(true)
    expect(li.querySelector('button[aria-haspopup]')!.className).toContain('ui-room-menu')
    // The trail governs the count: it is not a reveal of its own.
    expect(li.querySelector('[data-row-trail] [data-count]')!.className).not.toContain('ui-reveal')
    const css = (await import('../index.css?raw')).default.replace(/\s+/g, ' ')
    const from = css.indexOf('The row\'s end over the name (sidebar-room D4)')
    const block = css.slice(from, css.indexOf('/* Every count on (sidebar-polish D2)', from))
    expect(block).toContain('@media (hover: hover) and (pointer: fine) {')
    expect(block).toContain('.ui-room-menu { position: absolute;')
    expect(block).toContain('.ui-room-trail { position: absolute;')
    expect(block).toContain('.ui-room-row:is(:hover, :focus-within, :has(.ui-room-menu[aria-expanded="true"])) .ui-room-trail, [aria-current="page"] > .ui-room-trail:not([data-empty]) { opacity: 1; }')
    // Opacity only: the menu stays in the Tab order and the accessibility tree.
    expect(block).not.toMatch(/display: none|visibility: hidden/)
    await r.unmount()
  })

  it('every count on keeps the swap row, not the room row', async () => {
    const pid = await createProject({ name: 'Work' })
    await createTask({ title: 'A', project_id: pid })
    const { setSidebarCounts } = await import('../lib/appearance')
    await setSidebarCounts('all')
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector(`[data-project-row="${pid}"] [data-count]`)?.classList.contains('ui-swap-count') === true, 'the swap count')
    const li = r.container.querySelector(`[data-project-row="${pid}"]`)!
    expect(li.classList.contains('ui-swap-row')).toBe(true)
    expect(li.classList.contains('ui-room-row')).toBe(false)
    expect(li.querySelector('[data-row-trail]')).toBeNull()
    await r.unmount()
  })

  it('a device that already stored a collapse state keeps it', async () => {
    const ids = await seedTree()
    await setCollapsedProjects(new Set([ids.Home]))
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelectorAll('[data-project-id]').length > 9)
    expect(projectRows(r.container)).toContain('Designer')
    expect(projectRows(r.container)).not.toContain('Garden')
    await r.unmount()
  })
})

describe('find in the sidebar (sidebar-groups 3.2)', () => {
  const field = (root: ParentNode) => root.querySelector<HTMLInputElement>('input[aria-label="Find in the sidebar"]')
  const opener = (root: ParentNode) => root.querySelector<HTMLButtonElement>('button[aria-label="Find in the sidebar"]')!

  it('narrows the tree to the match and its ancestors; Enter opens the first match', async () => {
    const ids = await seedTree()
    await createLabel({ name: 'errand' })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelectorAll('[data-project-id]').length === 9)
    expect(field(r.container)).toBeNull()
    await click(opener(r.container))
    await waitFor(() => field(r.container) !== null)
    expect(document.activeElement).toBe(field(r.container))
    await type(field(r.container)!, 'des')
    await waitFor(() => projectRows(r.container).length === 5)
    expect(projectRows(r.container)).toEqual(['Work', 'Website launch', 'Design', 'Hiring', 'Designer'])
    expect(r.container.querySelector('[data-sidebar-group="Labels"]')).toBeNull()
    expect(r.container.querySelector('[data-find-active]')?.getAttribute('data-project-id')).toBe(ids.Design)
    await key(field(r.container)!, 'ArrowDown')
    expect(r.container.querySelector('[data-find-active]')?.getAttribute('data-project-id')).toBe(ids.Designer)
    await key(field(r.container)!, 'Enter')
    expect(location.pathname).toBe(`/project/${ids.Designer}`)
    expect(field(r.container)).toBeNull()
    await r.unmount()
  })

  it('matches across groups and hides groups without matches', async () => {
    await createProject({ name: 'Home' })
    await createLabel({ name: 'waiting' })
    await createView({ name: 'Waiting for', query: '@waiting', pinned: true })
    openGroups('labels', 'filters')
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector('[data-view-id]') !== null && r.container.querySelector('[data-label-row]') !== null)
    await click(opener(r.container))
    await waitFor(() => field(r.container) !== null)
    await type(field(r.container)!, 'wait')
    await waitFor(() => r.container.querySelectorAll('[data-project-id]').length === 0)
    // Projects keeps its header (it holds the field's opener) but lists nothing.
    expect(groupOf(r.container, 'Projects')).toBeTruthy()
    expect(r.container.querySelectorAll('[data-view-id]')).toHaveLength(1)
    expect(r.container.querySelectorAll('[data-label-row]')).toHaveLength(1)
    expect(groupOf(r.container, 'Labels')).toBeTruthy()
    expect(groupOf(r.container, 'Views')).toBeTruthy()
    await type(field(r.container)!, 'zzz')
    await waitFor(() => r.container.querySelector('[role="status"]')?.textContent === 'Nothing matches.')
    await r.unmount()
  })

  it('Escape clears, restores a collapsed group and returns focus to the opener', async () => {
    await createProject({ name: 'Home' })
    await createLabel({ name: 'errand' })
    openGroups('labels')
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector('[data-label-row]') !== null)
    await click(headingOf(r.container, 'Labels'))
    await waitFor(() => r.container.querySelector('[data-label-row]') === null, 'Labels folded')
    expect(r.container.querySelector('[data-label-row]')).toBeNull()
    await click(opener(r.container))
    await waitFor(() => field(r.container) !== null)
    await type(field(r.container)!, 'err')
    await waitFor(() => r.container.querySelector('[data-label-row]') !== null)
    expect(localStorage.getItem('ot.sidebar.group.labels')).toBe('0')
    await key(field(r.container)!, 'Escape')
    await waitFor(() => field(r.container) === null, 'the field closed')
    expect(field(r.container)).toBeNull()
    expect(r.container.querySelector('[data-label-row]')).toBeNull()
    expect(headingOf(r.container, 'Labels').getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(opener(r.container))
    await r.unmount()
  })

  it('g / opens the field from the shell, expanding the icon rail first', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    const original = window.matchMedia
    // A 1024 px window: the sidebar is a column that folds to the icon rail.
    window.matchMedia = ((q: string) => ({ matches: q.includes('min-width') && minWidthPx(q) <= 1024, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      await createProject({ name: 'Home' })
      navigate({ view: 'inbox' })
      toggleSidebarCollapsed()
      const r = await render(<Shell user={user} onLogout={() => {}} />)
      await waitFor(() => document.querySelector('aside[data-sidebar]')?.getAttribute('data-sidebar-width') === 'collapsed')
      // The shell's shortcuts listen once the page is on screen.
      await waitFor(() => !!document.querySelector('[data-list-page]'), 'the Inbox page')
      await key(document.body, 'g')
      await key(document.body, '/')
      await waitFor(() => document.querySelector('input[aria-label="Find in the sidebar"]') !== null)
      expect(document.querySelector('aside[data-sidebar]')?.getAttribute('data-sidebar-width')).toBe('16')
      await waitFor(() => document.activeElement === document.querySelector('input[aria-label="Find in the sidebar"]'))
      await r.unmount()
    } finally {
      window.matchMedia = original
    }
  })
})

describe('find in the drawer and the budget (sidebar-groups 3.4)', () => {
  it('on a phone the drawer opens the field, and choosing a match closes the drawer and opens the destination', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    const original = window.matchMedia
    // Nothing matches: below 768 px, a coarse pointer is not needed for the drawer.
    window.matchMedia = ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      const work = await createProject({ name: 'Work' })
      const hiring = await createProject({ name: 'Hiring', parent_id: work })
      const designer = await createProject({ name: 'Designer', parent_id: hiring })
      navigate({ view: 'inbox' })
      const r = await render(<Shell user={user} onLogout={() => {}} />)
      await waitFor(() => document.querySelector('aside[data-sidebar]') !== null)
      const aside = () => document.querySelector('aside[data-sidebar]')!
      expect(aside().className).toContain('-translate-x-full')
      // The phone header's menu button opens the drawer.
      const menu = () => document.querySelector<HTMLElement>('[data-phone-header] button[aria-label="Open menu"]')
      await waitFor(() => !!menu(), 'the header\'s menu button')
      await click(menu()!)
      await waitFor(() => aside().className.includes('translate-x-0'))
      // The palette command (and `g /`) open the field inside the drawer.
      sidebarFind.request('open')
      await waitFor(() => document.querySelector('input[aria-label="Find in the sidebar"]') !== null)
      const field = document.querySelector<HTMLInputElement>('input[aria-label="Find in the sidebar"]')!
      expect(aside().querySelector('[data-sidebar-scroll]')!.contains(field)).toBe(true)
      await type(field, 'desi')
      await waitFor(() => document.querySelector(`[data-project-id="${designer}"]`) !== null)
      await key(field, 'Enter')
      await waitFor(() => location.pathname === `/project/${designer}`)
      await waitFor(() => aside().className.includes('-translate-x-full'))
      await r.unmount()
    } finally {
      window.matchMedia = original
    }
  })

  it('the find field adds no scroller: the sidebar still scrolls as one', async () => {
    for (let i = 0; i < 20; i++) await createProject({ name: `Project ${i}` })
    await createLabel({ name: 'errand' })
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    await waitFor(() => r.container.textContent!.includes('Project 19'))
    await click(r.container.querySelector('button[aria-label="Find in the sidebar"]')!)
    await waitFor(() => r.container.querySelector('input[aria-label="Find in the sidebar"]') !== null)
    await type(r.container.querySelector<HTMLInputElement>('input[aria-label="Find in the sidebar"]')!, 'project 1')
    await waitFor(() => r.container.querySelectorAll('[data-project-id]').length === 11, 'the matches for "project 1"')
    const scrollers = [...r.container.querySelectorAll('*')].filter((el) => /\boverflow-y-auto\b/.test(el.className))
    expect(scrollers).toHaveLength(1)
    expect(scrollers[0].contains(r.container.querySelector('[data-sidebar-find]'))).toBe(true)
    await r.unmount()
  })
})

describe('favourites (sidebar-favourites 2.2, 2.3, 3.2)', () => {
  const favRows = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('[data-favourite-row]')].map((row) => {
    const name = row.querySelector('[data-sidebar-item] .truncate')?.textContent ?? ''
    const n = row.querySelector('[data-sidebar-item] [data-count]')?.textContent
    return n ? `${name} ${n}` : name
  })
  const groups = (root: ParentNode) => [...root.querySelectorAll('[data-sidebar-group]')].map((g) => g.getAttribute('data-sidebar-group'))

  it('Mixed kinds in order: each with its own count, Move up from the menu, and each row opens its view', async () => {
    const { pin } = await import('../lib/favourites')
    const site = await createProject({ name: 'Website launch' })
    const design = await createProject({ name: 'Design', parent_id: site })
    for (let i = 0; i < 4; i++) await createTask({ title: `Site ${i}`, project_id: site, priority: 1 })
    await createTask({ title: 'Mock-ups', project_id: design })
    const errand = await createLabel({ name: 'errand' })
    for (let i = 0; i < 3; i++) await createTask({ title: `Errand ${i}`, labels: [errand] })
    const deep = await createView({ name: 'Deep work', query: 'p1', pinned: false })
    await pin('project', site)
    await pin('view', deep)
    await pin('label', errand)
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => favRows(r.container).length === 3)
    // The Website launch count is its whole subtree's (5), whatever the tree's fold state.
    await waitFor(() => favRows(r.container).join('|') === 'Website launch 5|Deep work 4|errand 3')
    expect(groups(r.container)).toEqual(['Favourites', 'Projects', 'Labels', 'Views'])
    // Move "Deep work" to the top from its menu in the Favourites group.
    const deepRow = r.container.querySelector(`[data-favourite-row="view:${deep}"]`)!
    await click(deepRow.querySelector('button[aria-label="Menu for view Deep work"]')!)
    await waitFor(() => !!menuItem('Move up'))
    await click(menuItem('Move up'))
    await waitFor(() => favRows(r.container).join('|') === 'Deep work 4|Website launch 5|errand 3')
    // Its position among the saved filters is unchanged: only the preference was written.
    expect((await db.outbox.toArray()).filter((o) => o.entity === 'view' && o.field === 'position')).toHaveLength(1)
    await click(r.container.querySelector(`[data-favourite="label:${errand}"]`)!)
    expect(location.pathname).toBe(`/label/${errand}`)
    await click(r.container.querySelector(`[data-favourite="view:${deep}"]`)!)
    expect(location.pathname).toBe(`/views/${deep}`)
    await click(r.container.querySelector(`[data-favourite="project:${site}"]`)!)
    expect(location.pathname).toBe(`/project/${site}`)
    // Alt+↓ moves a row by keyboard and keeps the focus on it.
    const row = r.container.querySelector<HTMLElement>(`[data-favourite="view:${deep}"]`)!
    row.focus()
    await key(row, 'ArrowDown', { altKey: true })
    await waitFor(() => favRows(r.container)[1] === 'Deep work 4')
    await waitFor(() => document.activeElement?.getAttribute('data-favourite') === `view:${deep}`)
    await r.unmount()
  })

  it('Pinned item removed: an archive on another device takes it out without a reload, a restore brings it back', async () => {
    const { pin } = await import('../lib/favourites')
    const garden = await createProject({ name: 'Garden' })
    await pin('project', garden)
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => favRows(r.container).includes('Garden'))
    const ts = Date.now() + 10_000
    await applyOps([{ id: 'x1', entity: 'project', entityId: garden, field: 'archived', value: true, ts, device: '~other' } as unknown as Op])
    await waitFor(() => r.container.querySelector('[data-sidebar-group="Favourites"]') === null)
    await applyOps([{ id: 'x2', entity: 'project', entityId: garden, field: 'archived', value: false, ts: ts + 1, device: '~other' } as unknown as Op])
    await waitFor(() => favRows(r.container).includes('Garden'))
    await r.unmount()
  })

  it('Pinned offline: a pinned label shows at once, is queued for sync and survives a reload', async () => {
    const errand = await createLabel({ name: 'errand' })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector('[data-sidebar-group="Labels"]') !== null)
    // Labels is folded on this new device: open it, then pin from the row's menu.
    await click(headingOf(r.container, 'Labels'))
    await waitFor(() => r.container.querySelector('[data-label-row]') !== null)
    await db.outbox.clear()
    await click(r.container.querySelector('[data-label-row] button[aria-label="Menu for label errand"]')!)
    await waitFor(() => !!document.querySelector('[data-action="pin"]'))
    await click(document.querySelector<HTMLElement>('[data-action="pin"]')!)
    await waitFor(() => favRows(r.container).includes('errand'))
    expect((await db.outbox.toArray()).map((o) => `${o.entity}.${o.field}`)).toEqual(['user_prefs.favourites'])
    await r.unmount()
    const again = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => favRows(again.container).includes('errand'))
    expect(again.container.querySelector(`[data-favourite="label:${errand}"]`)).not.toBeNull()
    await again.unmount()
  })

  it('a new device folds Labels and Filters, a stored state wins, and Filters lists an unpinned filter', async () => {
    await createProject({ name: 'Home' })
    await createLabel({ name: 'errand' })
    await createView({ name: 'Later', query: 'p4', pinned: false })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector('[data-sidebar-group="Views"]') !== null)
    expect(headingOf(r.container, 'Labels').getAttribute('aria-expanded')).toBe('false')
    expect(headingOf(r.container, 'Views').getAttribute('aria-expanded')).toBe('false')
    expect(headingOf(r.container, 'Projects').getAttribute('aria-expanded')).toBe('true')
    expect(groupOf(r.container, 'Views').querySelector('[data-group-count]')?.textContent).toBe('1')
    expect(r.container.querySelector('[data-sidebar-group="Favourites"]')).toBeNull()
    await r.unmount()
    openGroups('filters')
    const again = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => again.container.querySelector('[data-view-id]') !== null)
    expect(again.container.querySelector('[data-view-id] .truncate')?.textContent).toBe('Later')
    expect(headingOf(again.container, 'Labels').getAttribute('aria-expanded')).toBe('false')
    await again.unmount()
  })

  it('the Projects header has an All action that opens the All projects page', async () => {
    await createProject({ name: 'Home' })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector('[data-project-id]') !== null)
    await click(groupOf(r.container, 'Projects').querySelector('button[aria-label="All projects"]')!)
    expect(location.pathname).toBe('/projects')
    await r.unmount()
  })
})

describe('quiet sidebar (quiet-sidebar 1.2-1.4, 2.1)', () => {
  const DAY = 86_400_000
  const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  /** The numbers a sighted person sees at rest: visible counts, not quiet or hidden ones (a hover reveal, or a project row's trail off the current row, sidebar-room D4). */
  const visibleNumbers = (root: Element) => [...root.querySelectorAll<HTMLElement>('[data-count], [data-group-count], [data-label-row] [data-open-count]')]
    .filter((el) => !el.closest('.sr-only') && !el.classList.contains('ui-reveal') && !el.closest('[data-sidebar-item]:not([aria-current="page"]) [data-row-trail]'))
    .map((el) => `${el.closest('[data-destination]')?.getAttribute('data-destination') ?? el.closest('[data-sidebar-group]')?.getAttribute('data-sidebar-group')}:${el.textContent}`)
  async function seedAccount() {
    const site = await createProject({ name: 'Website launch' })
    for (let i = 0; i < 5; i++) await createTask({ title: `Site ${i}`, project_id: site })
    for (let i = 0; i < 3; i++) await createTask({ title: `Inbox ${i}` })
    for (let i = 0; i < 2; i++) await createTask({ title: `Today ${i}`, project_id: site, due: { date: localDate() } })
    const errand = await createLabel({ name: 'errand' })
    await createLabel({ name: 'home' })
    await createLabel({ name: 'calls' })
    for (let i = 0; i < 3; i++) await createTask({ title: `Errand ${i}`, labels: [errand] })
    await createView({ name: 'Waiting', query: '@errand', pinned: false })
    await createView({ name: 'Work tomorrow', query: 'p4', pinned: false })
    return { site, errand }
  }

  it('Default sidebar and only two numbers at rest: Inbox and Today, plus the folded Labels and Filters headers', async () => {
    const { site } = await seedAccount()
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector('[data-destination="today"] [data-count]')?.textContent === '2')
    await waitFor(() => r.container.querySelector(`[data-project-id="${site}"] [data-count]`)?.textContent === '7')
    expect(headingOf(r.container, 'Projects').getAttribute('aria-expanded')).toBe('true')
    expect(headingOf(r.container, 'Labels').getAttribute('aria-expanded')).toBe('false')
    expect(headingOf(r.container, 'Views').getAttribute('aria-expanded')).toBe('false')
    expect(r.container.querySelector('[data-sidebar-group="Favourites"]')).toBeNull()
    expect(visibleNumbers(r.container)).toEqual(['inbox:6', 'today:2', 'Labels:3', 'Views:2'])
    expect(r.container.querySelector('[data-destination="upcoming"] [data-count]')).toBeNull()
    // Inbox carries its count in its name too.
    expect(spokenText(r.container.querySelector('[data-destination="inbox"]')!)).toBe('Inbox, 6 open tasks')
    await r.unmount()
  })

  it('Count on hover: a project count is quiet until hover or focus, and always in the name; nothing visible at rest', async () => {
    const { site } = await seedAccount()
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector(`[data-project-id="${site}"] [data-count]`)?.textContent === '7')
    const row = r.container.querySelector(`[data-project-id="${site}"]`)!
    // In the row's trail, shown on hover and focus over the end of the name (sidebar-room D4).
    expect(row.querySelector('[data-row-trail] [data-count]')).not.toBeNull()
    expect(row.querySelector('[data-open-count]')!.getAttribute('data-open-count')).toBe('7')
    expect(spokenText(row)).toBe('Website launch, 7 open tasks')
    // Focus does not change what is read; the reveal is styling only (no re-render, no layout change).
    ;(row as HTMLElement).focus()
    await flush()
    expect(spokenText(row)).toBe('Website launch, 7 open tasks')
    await r.unmount()
  })

  it('Rolled-up count when collapsed: the description names the sub-projects', async () => {
    const home = await createProject({ name: 'Home' })
    const garden = await createProject({ name: 'Garden', parent_id: home })
    for (let i = 0; i < 2; i++) await createTask({ title: `H${i}`, project_id: home })
    for (let i = 0; i < 3; i++) await createTask({ title: `G${i}`, project_id: garden })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector(`[data-project-id="${home}"] [data-open-count]`)?.getAttribute('data-open-count') === '5')
    const row = r.container.querySelector(`[data-project-id="${home}"]`)!
    expect(row.getAttribute('aria-description')).toBe('Open tasks including sub-projects')
    expect(spokenText(row)).toBe('Home, 5 open tasks')
    await r.unmount()
  })

  it('Touch screen: every project shows its count at all times', async () => {
    touchScreen()
    const { site } = await seedAccount()
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector(`[data-project-id="${site}"] [data-count]`)?.textContent === '7')
    expect(r.container.querySelector(`[data-project-id="${site}"] [data-count]`)!.classList.contains('ui-reveal')).toBe(false)
    await r.unmount()
  })

  it('filter and label rows show no number; their names carry it; a broken query keeps its error mark', async () => {
    const { errand } = await seedAccount()
    await applyOps([{ id: 'bad', entity: 'view', entityId: (await db.views.toArray()).find((v) => v.name === 'Work tomorrow')!.id, field: 'query', value: '((', ts: Date.now() + 1000, device: 'laptop' } as Op])
    openGroups('labels', 'filters')
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    const waiting = () => [...r.container.querySelectorAll('[data-view-id]')].find((b) => b.textContent?.startsWith('Waiting'))
    await waitFor(() => !!waiting()?.querySelector('[data-open-count="3"]'))
    expect(visibleText(waiting()!)).toBe('Waiting')
    expect(spokenText(waiting()!)).toBe('Waiting, 3 open tasks')
    const label = r.container.querySelector(`[data-label-row="${errand}"] [data-label-open]`)!
    await waitFor(() => !!label.querySelector('[data-open-count="3"]'))
    expect(visibleText(label)).toBe('errand')
    expect(spokenText(label)).toBe('errand, 3 open tasks')
    const broken = [...r.container.querySelectorAll('[data-view-id]')].find((b) => b.textContent?.startsWith('Work tomorrow'))!
    expect(visibleText(broken)).toBe('Work tomorrow!')
    expect(broken.querySelector('[data-open-count]')).toBeNull()
    expect(visibleNumbers(r.container).filter((n) => n.startsWith('Labels') || n.startsWith('Views'))).toEqual([])
    await r.unmount()
  })

  it('No empty groups: a first saved filter brings Filters back closed, with "Filters 1" on its header', async () => {
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-sidebar-group="Projects"]'), 'the groups')
    expect(r.container.querySelector('[data-sidebar-group="Views"]')).toBeNull()
    await createView({ name: 'Errands', query: 'today', pinned: false })
    await waitFor(() => r.container.querySelector('[data-sidebar-group="Views"]') !== null)
    expect(headingOf(r.container, 'Views').getAttribute('aria-expanded')).toBe('false')
    expect(groupOf(r.container, 'Views').querySelector('[data-group-count]')?.textContent).toBe('1')
    expect(groupOf(r.container, 'Views').querySelector('button[aria-label="All views"]')).not.toBeNull()
    await r.unmount()
  })

  it('Favourites first: a pinned project counts on hover, a pinned label and filter show no number', async () => {
    const { pin } = await import('../lib/favourites')
    const { site, errand } = await seedAccount()
    const view = (await db.views.toArray()).find((v) => v.name === 'Waiting')!.id
    await pin('project', site)
    await pin('label', errand)
    await pin('view', view)
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelectorAll('[data-favourite-row] [data-open-count]').length === 3)
    const fav = (k: string) => r.container.querySelector(`[data-favourite="${k}"]`)!
    expect(fav(`project:${site}`).querySelector('[data-count]')!.classList.contains('ui-reveal')).toBe(true)
    expect(visibleText(fav(`label:${errand}`))).toBe('errand')
    expect(visibleText(fav(`view:${view}`))).toBe('Waiting')
    expect(spokenText(fav(`label:${errand}`))).toBe('errand, 3 open tasks')
    await r.unmount()
  })

  it('Every count on (sidebar-polish 2.2): project, label and view rows and their favourites show their count at rest; none at zero or on a board', async () => {
    const { pin } = await import('../lib/favourites')
    const { setSidebarCounts } = await import('../lib/appearance')
    const { site, errand } = await seedAccount()
    const empty = await createProject({ name: 'Empty' })
    const board = await createView({ name: 'Week', kind: 'dashboard', pinned: false })
    const waitingId = (await db.views.toArray()).find((v) => v.name === 'Waiting')!.id
    await pin('label', errand)
    await setSidebarCounts('all')
    openGroups('labels', 'filters')
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    const viewRow = (id: string) => r.container.querySelector(`[data-sidebar-group="Views"] [data-view-id="${id}"]`)!
    await waitFor(() => viewRow(waitingId)?.querySelector('[data-count]')?.textContent === '3', 'the view count')
    const siteRow = r.container.querySelector(`[data-project-id="${site}"]`)!
    const count = siteRow.querySelector('[data-count]')!
    expect(count.textContent).toBe('7')
    expect(count.classList.contains('ui-swap-count')).toBe(true)
    expect(count.classList.contains('ui-reveal')).toBe(false)
    expect(spokenText(siteRow)).toBe('Website launch, 7 open tasks')
    expect(r.container.querySelector(`[data-project-id="${empty}"] [data-count]`)).toBeNull()
    expect(visibleText(r.container.querySelector(`[data-label-row="${errand}"] [data-label-open]`)!)).toBe('errand3')
    expect(visibleText(r.container.querySelector(`[data-favourite="label:${errand}"]`)!)).toBe('errand3')
    expect(viewRow(board).querySelector('[data-count]')).toBeNull()
    // Completing a match updates the row without a reload.
    const match = (await db.tasks.toArray()).find((tk) => tk.title === 'Errand 0')!
    await applyOps([{ id: 'done', entity: 'task', entityId: match.id, field: 'completed_at', value: Date.now(), ts: Date.now() + 5000, device: 'phone' } as Op])
    await waitFor(() => viewRow(waitingId).querySelector('[data-count]')?.textContent === '2', 'the view count drops')
    await waitFor(() => visibleText(r.container.querySelector(`[data-favourite="label:${errand}"]`)!) === 'errand2', 'the favourite drops')
    await r.unmount()
  })

  it('Menu in the count\'s place (sidebar-polish 2.2): with every count on the row\'s menu shares the count\'s slot; the default keeps hover-reveal', async () => {
    const { setSidebarCounts } = await import('../lib/appearance')
    const { site, errand } = await seedAccount()
    openGroups('labels', 'filters')
    await setSidebarCounts('all')
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector(`[data-project-id="${site}"] [data-count]`)?.textContent === '7')
    const li = r.container.querySelector(`[data-project-row="${site}"]`)!
    expect(li.classList.contains('ui-swap-row')).toBe(true)
    const menu = li.querySelector<HTMLButtonElement>('button[aria-haspopup]')!
    expect(menu.classList.contains('ui-swap-menu')).toBe(true)
    expect(menu.classList.contains('hover-reveal')).toBe(false)
    // Keyboard reachable: the menu is a button in the Tab order after the row.
    expect(menu.tabIndex).toBe(0)
    const labelRow = r.container.querySelector(`[data-label-row="${errand}"]`)!
    expect(labelRow.classList.contains('ui-swap-row')).toBe(true)
    expect(labelRow.querySelector('button[aria-haspopup]')!.classList.contains('ui-swap-menu')).toBe(true)
    const viewMenu = r.container.querySelector('[data-sidebar-group="Views"] .ui-swap-row button[aria-haspopup]')!
    expect(viewMenu.classList.contains('ui-swap-menu')).toBe(true)
    // Back to the default: the room row's menu and its count in the trail (sidebar-room D4).
    await setSidebarCounts('today')
    await waitFor(() => !li.classList.contains('ui-swap-row'), 'the default again')
    expect(li.querySelector('button[aria-haspopup]')!.classList.contains('hover-reveal')).toBe(true)
    expect(li.querySelector('button[aria-haspopup]')!.classList.contains('ui-room-menu')).toBe(true)
    expect(li.querySelector('[data-row-trail] [data-count]')).not.toBeNull()
    await r.unmount()
  })

  it('Collapsed parent totals (sidebar-polish 2.2): a collapsed parent shows its subtree, expanded each its own', async () => {
    const { setSidebarCounts } = await import('../lib/appearance')
    const home = await createProject({ name: 'Home' })
    const garden = await createProject({ name: 'Garden', parent_id: home })
    const shed = await createProject({ name: 'Shed', parent_id: home })
    for (let i = 0; i < 2; i++) await createTask({ title: `H${i}`, project_id: home })
    for (let i = 0; i < 3; i++) await createTask({ title: `G${i}`, project_id: garden })
    for (let i = 0; i < 4; i++) await createTask({ title: `S${i}`, project_id: shed })
    await setSidebarCounts('all')
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    const shown = (id: string) => r.container.querySelector(`[data-project-id="${id}"] [data-count]`)?.textContent
    await waitFor(() => shown(home) === '9', 'the subtree total')
    await setCollapsedProjects(new Set())
    await waitFor(() => shown(home) === '2', 'its own count')
    expect(shown(garden)).toBe('3')
    expect(shown(shed)).toBe('4')
    await r.unmount()
  })

  it('Touch keeps its targets: inline More, counts without hover, one footer row of touch-size controls', async () => {
    touchScreen()
    const { site } = await seedAccount()
    await aNotice()
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} onAssistant={() => {}} />)
    await waitFor(() => r.container.querySelector(`[data-project-id="${site}"] [data-count]`)?.textContent === '7' && !!r.container.querySelector('[data-notifications]'))
    expect(r.container.querySelector('[data-testid="sidebar-more"]')).not.toBeNull()
    expect(r.container.querySelector(`[data-project-id="${site}"] [data-count]`)!.classList.contains('ui-reveal')).toBe(false)
    const row = r.container.querySelectorAll('[data-sidebar-footer] [data-footer-icons]')
    expect(row).toHaveLength(1)
    for (const b of [row[0].querySelector('[data-account-menu]')!, row[0].querySelector('[data-assistant-launcher]')!, row[0].querySelector('[data-notifications]')!]) {
      expect(b.className).toContain('touch-target')
    }
    await r.unmount()
  })

  describe('rhythm markers as one dot', () => {
    const moreButton = (root: ParentNode) => root.querySelector<HTMLButtonElement>('[data-sidebar-more-menu] button[aria-haspopup="menu"]')!

    // sidebar-v2 D7: More carries no marker; the dot and its words are on the Review entry.
    const reviewItem = () => document.querySelector('[data-menu-label="Review"]')
    it('Review due: no dot on More; one dot on the Review entry, the words in its description', async () => {
      await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: Date.now() - 9 * DAY, _clock: {} })
      const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
      await waitFor(() => !!moreButton(r.container), 'the More menu button')
      const trigger = moreButton(r.container)
      expect(visibleText(trigger)).toBe('More')
      expect(spokenText(trigger)).toBe('More')
      expect(trigger.querySelector('[data-dot]')).toBeNull()
      await click(trigger)
      await waitFor(() => !!reviewItem()?.textContent?.includes('Review due · last weekly review 9 days ago'))
      expect(reviewItem()!.querySelectorAll('[data-dot]')).toHaveLength(1)
      expect(reviewItem()!.innerHTML).not.toContain('data-hue')
      // The review is read by now, and More still carries no dot.
      expect(trigger.querySelector('[data-dot]')).toBeNull()
      await r.unmount()
    })

    it('Due in Companion: the Review entry names the Monthly look too, and a finish on another device removes its dot', async () => {
      await setMethodMode('companion')
      await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: Date.now() - 9 * DAY, monthly_at: Date.now() - 40 * DAY, _clock: {} })
      const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
      await waitFor(() => !!moreButton(r.container), 'the More menu button')
      await click(moreButton(r.container))
      await waitFor(() => !!reviewItem()?.textContent?.includes('Review due · last weekly review 9 days ago; the Monthly look is due'))
      expect(reviewItem()!.querySelector('[data-review-due]')).not.toBeNull()
      expect(moreButton(r.container).querySelector('[data-dot]')).toBeNull()
      await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: Date.now(), monthly_at: Date.now(), _clock: {} })
      await waitFor(() => !reviewItem()?.querySelector('[data-review-due]'))
      await r.unmount()
    })

    it('Lists only: no marker; the Review item in the More menu reads "Last review yesterday"', async () => {
      await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: Date.now() - DAY, _clock: {} })
      const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
      await waitFor(() => !!moreButton(r.container), 'the More menu button')
      await click(moreButton(r.container))
      await waitFor(() => !!document.querySelector('[data-menu-label="Review"]')?.textContent?.includes('Last review'), 'the Review entry with the last review')
      expect(document.querySelector('[data-menu-label="Review"]')!.textContent).toContain('Last review yesterday')
      await r.unmount()
    })

    it('Open Loops first in the morning: the Review entry is in More and names no Daily check (fewer-destinations D5)', async () => {
      await setMethodMode('first')
      await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: Date.now() - DAY, monthly_at: Date.now() - DAY, _clock: {} })
      const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
      expect(r.container.querySelector('nav[data-sidebar-primary] [data-destination="review"]')).toBeNull()
      await waitFor(() => !!moreButton(r.container), 'the More menu button')
      await click(moreButton(r.container))
      await waitFor(() => !!document.querySelector('[data-menu-label="Review"]'), 'the Review entry')
      expect(document.querySelector('[data-menu-label="Review"]')!.textContent).not.toContain('Daily check')
      await r.unmount()
    })
  })
})

// sidebar-v2 D1, D8: the header row is the brand slot; the column takes the tinted sidebar colour.
describe('the brand header and the sidebar colour', () => {
  it('Header at rest: the workspace picture and name, no app mark, search and Add task after them, one row of at most 40 px (sidebar-brand-and-row-grid, sidebar-room D1)', async () => {
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} onSearch={() => {}} onAddTask={() => {}} />)
    await waitFor(() => !!r.container.querySelector('[data-sidebar-header] [data-palette-button]'), 'the header')
    const header = r.container.querySelector('[data-sidebar-header]')!
    expect(header.querySelector('[data-workspace-mark]')).not.toBeNull()
    expect(header.querySelector('[data-brand-mark]')).toBeNull()
    expect(header.querySelector('[data-brand-wordmark]')).toBeNull()
    expect(r.container.querySelector('img')).toBeNull()
    expect(header.querySelector('[data-palette-button]')).not.toBeNull()
    // Search, then Add task at the row's end, and no Add task row under the header.
    const order = [...header.querySelectorAll('[data-workspace-mark], [data-add-task-button], [data-palette-button]')]
      .map((e) => e.hasAttribute('data-add-task-button') ? 'add' : e.hasAttribute('data-palette-button') ? 'search' : 'workspace')
    expect(order).toEqual(['workspace', 'search', 'add'])
    expect(r.container.querySelectorAll('[data-add-task-button]')).toHaveLength(1)
    // 32 px with a fine pointer (min-h-8), never wrapping: one flex row.
    expect(header.className).toContain('pointer-fine:min-h-8')
    expect(header.className).not.toContain('flex-wrap')
    await r.unmount()
  })

  it('Icon rail: the workspace picture alone, named by the workspace', async () => {
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} onSearch={() => {}} collapsed />)
    await waitFor(() => !!r.container.querySelector('[data-sidebar-header] [role="img"]'), 'the rail header')
    const header = r.container.querySelector('[data-sidebar-header]')!
    expect(header.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('Personal')
    expect(header.querySelector('[data-workspace-mark]')).not.toBeNull()
    expect(header.querySelector('[data-brand-mark]')).toBeNull()
    expect(r.container.querySelector('[data-brand-mark]')).toBeNull()
    await r.unmount()
  })

  it('Tinted column: the sidebar colour from 768 px with a fine pointer, the surface in the drawer; group headers share it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    await createProject({ name: 'Home' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('aside[data-sidebar]'), 'the sidebar')
    const aside = document.querySelector('aside[data-sidebar]')!
    expect(aside.className).toContain('md:pointer-fine:[--sidebar-bg:var(--color-sidebar)]')
    expect(aside.className).toContain('[--sidebar-bg:var(--color-surface)]')
    expect(aside.className).toContain('bg-(--sidebar-bg)')
    expect(aside.className).not.toMatch(/(^|\s)bg-canvas(\s|$)/)
    // The groups appear once the rows and the collapse state are read (motion-polish D2).
    await waitFor(() => !!document.querySelector('[data-sidebar-group-header]'))
    const header = document.querySelector('[data-sidebar-group-header]')!
    expect(header.className).toContain('bg-(--sidebar-bg,var(--color-canvas))')
    await r.unmount()
  })
})

// sidebar-v2 task 1.5: screens draw the mark from the SVG source, never the favicon file.
describe('no screen references favicon.svg', () => {
  it('every app source is free of it', () => {
    const sources = import.meta.glob<string>(['./**/*.tsx', './**/*.ts', '!./**/*.test.ts', '!./**/*.test.tsx'], { query: '?raw', import: 'default', eager: true })
    expect(Object.entries(sources).filter(([, src]) => src.includes('favicon.svg')).map(([p]) => p)).toEqual([])
  })
})

describe('the start guide entry (moments-and-onboarding 3.3)', () => {
  const guideDone = () => applyOps([{ id: 'fr', entity: 'user_prefs', entityId: 'me', field: 'first_run', value: 'done', ts: 1, device: 'x' }])
  const entry = () => document.querySelector<HTMLElement>('[data-start-guide-entry]')

  it('lists "Start guide · n of 3 done" last in More, Hide writes the preference, and a second device does not show it after sync', async () => {
    touchScreen()
    await guideDone()
    await createTask({ title: 'Call the dentist' })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await click(moreToggle(r.container))
    await waitFor(() => !!entry())
    expect(entry()!.textContent).toBe('Start guide · 1 of 3 done')
    // After the other secondary destinations; never a primary one.
    expect(moreOf(r.container).lastElementChild!.contains(entry())).toBe(true)
    expect(primaryOf(r.container)).toEqual(['inbox', 'today', 'upcoming', 'anytime', 'day', 'views'])
    await click(document.querySelector<HTMLElement>('[data-start-guide-menu]')!)
    await waitFor(() => !!document.querySelector('[role="menu"] [data-start-guide-hide]'))
    await click(document.querySelector<HTMLElement>('[role="menu"] [data-start-guide-hide]')!)
    await waitFor(() => !entry())
    const ops = (await db.outbox.toArray()).filter((o) => o.field === 'start_checklist')
    expect(ops.map((o) => o.value)).toEqual(['hidden'])
    await r.unmount()

    // A second device: the same preference arrives by sync.
    await db.delete()
    await db.open()
    resetDeviceId()
    await guideDone()
    await createTask({ title: 'On the phone' })
    await applyOps(ops.map(({ local: _local, ...op }) => op))
    const r2 = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    // More stays open on this device (remembered in localStorage): it lists its
    // destinations once the preferences are read, and the entry would be last.
    await waitFor(() => moreItems(r2.container).includes('trash'), 'the More group')
    expect(entry()).toBeNull()
    await r2.unmount()
  })

  it('in the desktop More menu: the entry with its count, then Hide; absent before the guide is finished', async () => {
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    const more = () => r.container.querySelector<HTMLButtonElement>('[data-sidebar-more-menu] button[aria-haspopup="menu"]')!
    await waitFor(() => !!more(), 'the More menu button')
    await click(more())
    await waitFor(() => !!document.querySelector('[role="menu"]'))
    expect(entry()).toBeNull()
    await key(document.querySelector('[role="menu"]')!, 'Escape')
    await guideDone()
    await click(more())
    await waitFor(() => !!entry())
    expect(entry()!.textContent).toContain('0 of 3 done')
    expect(document.querySelector('[role="menu"] [data-start-guide-hide]')).not.toBeNull()
    await r.unmount()
  })

  it('never on a demo instance', async () => {
    const { setDemo } = await import('../lib/demo')
    touchScreen()
    setDemo({ token: '', sandboxHours: { idle: 2, max: 24 }, resetsAt: 0 })
    await guideDone()
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await click(moreToggle(r.container))
    await waitFor(() => moreItems(r.container).includes('trash'), 'the More group')
    expect(entry()).toBeNull()
    setDemo(null)
    await r.unmount()
  })
})

