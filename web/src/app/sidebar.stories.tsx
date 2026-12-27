import type { Meta, StoryObj } from '@storybook/react-vite'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Sidebar } from './Sidebar'
import { SidebarEdgeToggle } from './SidebarEdgeToggle'
import { seedInbox, seedToday, seedTracking, seeded, storyUser, withSeed } from './stories/fixtures'
import { createProject, createTask } from '../lib/ops'
import { ALL_WORKSPACES, storeWorkspaces, switchTo } from '../lib/workspaces'
import { setBranding } from '../lib/branding'

// Core screen: the sidebar (OpenSpec change ux-overhaul, task 8.7; app-shell
// "Sidebar structure", "Resizable sidebar", "No desktop top bar"). The real
// component over a seeded database: Inbox, Today, Upcoming and Calendar on top, the
// More group, then the scrolling projects (one nested), labels and filters, and the
// one-row footer (quiet-sidebar): counts only on Inbox and Today at rest, project
// counts on hover or focus, markers as one accent dot. sidebar-v2: the brand header,
// quiet rows, group controls on hover or focus, More as a group heading, the footer
// pill and the tinted column. The clock is frozen, so the counts never move.
const meta: Meta = { title: 'Screens/Sidebar', ...withSeed(seedInbox) }
export default meta

const noop = () => {}

/** The sidebar column's colour as the shell sets it from 768 px with a fine pointer (sidebar-v2 D8); the sticky group headers read the same variable. */
const TINTED = 'bg-(--sidebar-bg) [--sidebar-bg:var(--color-sidebar)]'

/** The shell's sidebar column from 768 px: 16 rem wide, full height (tall enough here to show every group without scrolling). */
function Column({ children, width = 'w-64' }: { children: ReactNode; width?: string }) {
  return <div className={`flex h-[52rem] ${width} flex-col border-e border-default ${TINTED}`}>{children}</div>
}

/** The Inbox open on the tinted column: the brand header, the primary destinations with their counts, projects and labels. */
export const Default: StoryObj = {
  render: () => (
    <Column><Sidebar route={{ view: 'inbox' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column>
  ),
}

/** A nested project selected: its row is current and its parent is expanded. */
export const ProjectSelected: StoryObj = {
  render: () => (
    <Column><Sidebar route={{ view: 'project', id: seeded.website }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column>
  ),
}

/** Filters folded on this device (the key is set for this story only) and the scroller pulled down, so the Projects heading is stuck at the top. */
function FoldedScrolled() {
  const column = useRef<HTMLDivElement>(null)
  // Device state the sidebar reads at mount; removed again so the other stories start clean.
  try { localStorage.setItem('ot.sidebar.group.filters', '0') } catch { /* story only */ }
  useEffect(() => {
    const scroller = column.current?.querySelector<HTMLElement>('[data-sidebar-scroll]')
    if (scroller) scroller.scrollTop = 160
    return () => { try { localStorage.removeItem('ot.sidebar.group.filters') } catch { /* story only */ } }
  }, [])
  return (
    <div ref={column} className={`flex h-[32rem] w-64 flex-col border-e border-default ${TINTED}`}>
      <Sidebar route={{ view: 'inbox' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} />
    </div>
  )
}

/** A folded group (sidebar-groups): Filters closed with its count on the heading, and the Projects heading stuck at the top of a scrolled tree. */
export const FoldedAndScrolled: StoryObj = { render: () => <FoldedScrolled /> }

/** The icon rail from 1024 px (`[`): icons only, names as tooltips, groups as dividers. */
export const Collapsed: StoryObj = {
  render: () => (
    <Column width="w-14"><Sidebar route={{ view: 'today' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} collapsed /></Column>
  ),
}

/** Below 768 px the same sidebar is a drawer over a scrim, opened from the menu button or the More tab. */
export const PhoneDrawer: StoryObj = {
  render: () => (
    <div className="relative h-[52rem] overflow-hidden rounded-card border border-default bg-canvas" data-overlay>
      <div className="p-4 text-body text-muted">Inbox</div>
      <div className="absolute inset-0 bg-scrim" />
      <aside className="absolute inset-y-0 inset-s-0 flex w-64 max-w-[85vw] border-e border-default bg-(--sidebar-bg) [--sidebar-bg:var(--color-surface)]" aria-label="Navigation">
        <div className="min-w-0 flex-1"><Sidebar route={{ view: 'inbox' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></div>
      </aside>
    </div>
  ),
}

/** Favourites (sidebar-favourites): a pinned saved filter, project and label, mixed in the user's order above Projects (a pinned note is in the Notes space, notes-space D4); Labels and Filters folded on this new device. */
async function seedFavourites() {
  await seedInbox()
  const { createView } = await import('../lib/views')
  const { pin } = await import('../lib/favourites')
  seeded.deepWorkView = await createView({ name: 'Deep work', query: '@deep-work', pinned: false })
  await pin('view', seeded.deepWorkView)
  await pin('project', seeded.website)
  await pin('label', seeded.errand)
  const { createNote } = await import('../lib/noteOps')
  await pin('note', await createNote({ title: 'Wi-Fi' }))
}
export const Favourites: StoryObj = {
  ...withSeed(seedFavourites),
  render: () => (
    <Column><Sidebar route={{ view: 'view', id: seeded.deepWorkView }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column>
  ),
}

/** Quiet markers (quiet-sidebar D4, sidebar-v2 D7): the weekly review nine days old (no dot on More: it is on the Review entry inside it) and one unread notification (a dot on the bell); Website is shared: with a mouse its people mark and count show over the end of its name on hover (sidebar-room D4). */
async function seedMarkers() {
  await seedInbox()
  const { db } = await import('../lib/db')
  const { REVIEW_DEFAULTS } = await import('../lib/ops')
  await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: Date.now() - 9 * 86_400_000, _clock: {} })
  await db.memberships.put({ projectId: seeded.website, scope: `project:${seeded.website}`, role: 'editor', members: [] } as never)
  await db.notifications.put({
    id: 'story-n1', kind: 'assigned', createdAt: Date.now() - 3_600_000, readAt: null,
    payload: { assigneeId: storyUser.id, actorId: 'u-mara', actorName: 'Mara', taskId: seeded.inboxTask, taskTitle: 'Renew passport', projectId: null, projectName: '', at: Date.now() - 3_600_000 },
  } as never)
}
export const Markers: StoryObj = {
  ...withSeed(seedMarkers),
  render: () => (
    <Column><Sidebar route={{ view: 'inbox' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column>
  ),
}

/** A project row focused by keyboard (quiet-sidebar D7): its count shows while focused, and is always in its name. */
function FocusedProject() {
  const column = useRef<HTMLDivElement>(null)
  const [pending, setPending] = useState(true)
  useEffect(() => {
    let tries = 0
    const timer = setInterval(() => {
      const row = column.current?.querySelector<HTMLElement>(`[data-project-id="${seeded.work}"]`)
      if (row?.querySelector('[data-open-count]') || ++tries > 100) {
        clearInterval(timer)
        row?.focus()
        requestAnimationFrame(() => setPending(false))
      }
    }, 20)
    return () => clearInterval(timer)
  }, [])
  return (
    // data-story-pending: the visual check waits until the row is focused.
    <div ref={column} data-story-pending={pending || undefined}><Column><Sidebar route={{ view: 'inbox' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column></div>
  )
}
export const CountOnFocus: StoryObj = { ...withSeed(seedToday), render: () => <FocusedProject /> }

/** The account menu open (quiet-sidebar D5): Settings, Help and Keyboard shortcuts with their keys, then Sign out. */
function AccountMenuOpen() {
  const column = useRef<HTMLDivElement>(null)
  const [pending, setPending] = useState(true)
  useEffect(() => {
    let tries = 0
    const timer = setInterval(() => {
      const trigger = column.current?.querySelector<HTMLElement>('[data-account-menu]')
      if (trigger || ++tries > 50) {
        clearInterval(timer)
        trigger?.click()
        requestAnimationFrame(() => setPending(false))
      }
    }, 20)
    return () => clearInterval(timer)
  }, [])
  return (
    // data-story-pending: the visual check waits until the menu is open.
    <div ref={column} data-story-pending={pending || undefined}><Column><Sidebar route={{ view: 'inbox' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} onSignOut={noop} /></Column></div>
  )
}
export const AccountMenu: StoryObj = { render: () => <AccountMenuOpen /> }

/** Waits for an element in the column, acts on it, then lets the visual check run. */
function Acting({ find, act, children }: { find: (root: HTMLElement) => HTMLElement | null; act: (el: HTMLElement) => void; children: ReactNode }) {
  const column = useRef<HTMLDivElement>(null)
  const [pending, setPending] = useState(true)
  useEffect(() => {
    let tries = 0
    const timer = setInterval(() => {
      const el = column.current ? find(column.current) : null
      if (el || ++tries > 100) {
        clearInterval(timer)
        if (el) act(el)
        requestAnimationFrame(() => setPending(false))
      }
    }, 20)
    return () => clearInterval(timer)
  }, [find, act])
  // data-story-pending: the visual check waits until the action is done.
  return <div ref={column} data-story-pending={pending || undefined}>{children}</div>
}

const edgeToggle = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-sidebar-edge][aria-expanded="true"]')
/**
 * The sidebar toggle on its edge (sidebar-edge-toggle D2, D3), from 1024 px: on the expanded
 * sidebar it shows on hover or focus (focused here); on the icon rail it always shows.
 */
export const EdgeToggle: StoryObj = {
  // The toggle exists from 1024 px only: no 375 px capture.
  tags: ['desktop-only'],
  render: () => (
    <Acting find={edgeToggle} act={(el) => el.focus()}>
      <div className="flex gap-48">
        <aside data-sidebar id="story-sidebar" className="relative"><Column><Sidebar route={{ view: 'inbox' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column>
          <SidebarEdgeToggle collapsed={false} onToggle={noop} controls="story-sidebar" /></aside>
        <aside data-sidebar id="story-rail" className="relative"><Column width="w-14"><Sidebar route={{ view: 'inbox' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} collapsed /></Column>
          <SidebarEdgeToggle collapsed onToggle={noop} controls="story-rail" /></aside>
      </div>
    </Acting>
  ),
}

const projectsAll = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-sidebar-group="Projects"] [data-group-actions] button')
const focus = (el: HTMLElement) => el.focus()
/** Group controls on focus (sidebar-v2 D5): hidden by opacity at rest, shown while the header has the pointer or focus; here the All action of Projects is focused. */
export const HoverControls: StoryObj = {
  ...withSeed(seedToday),
  render: () => <Acting find={projectsAll} act={focus}><Column><Sidebar route={{ view: 'inbox' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column></Acting>,
}

/** A running entry (sidebar-v2 D6): the pill takes the name's place in the footer's one row, with Stop inside it. */
export const RunningEntry: StoryObj = {
  ...withSeed(seedTracking),
  render: () => <Column><Sidebar route={{ view: 'today' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column>,
}

const moreHeading = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-sidebar-more-menu] button[aria-haspopup="menu"]')
const open = (el: HTMLElement) => el.click()
/** More as a group heading (sidebar-v2 D7), open while Someday is the current place: the review-due dot is on the Review entry. */
export const MoreGroup: StoryObj = {
  ...withSeed(seedMarkers),
  render: () => <Acting find={moreHeading} act={open}><Column><Sidebar route={{ view: 'someday' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column></Acting>,
}

/** The Notes space (notes-space D1, habits-space D1): the switch on Notes with its name and the other spaces as icons, All notes, two pinned notes in their order and the projects holding notes (notes-atlas D3); the lazy groups are awaited. */
async function seedNotesSpace() {
  await seedInbox()
  const { createNote } = await import('../lib/noteOps')
  const { pin } = await import('../lib/favourites')
  await pin('note', await createNote({ title: 'Wi-Fi' }))
  await pin('note', await createNote({ title: 'Packing list' }))
  const home = await createProject({ name: 'Home', color: 'orange' })
  for (const title of ['Meeting with the architect', 'Trip to Lisbon', 'Book notes']) await createNote({ title, project_id: home })
}
const notesRecent = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-testid="sidebar-notes-collections"]')
export const NotesSpace: StoryObj = {
  ...withSeed(seedNotesSpace),
  render: () => <Acting find={notesRecent} act={noop}><Column><Sidebar route={{ view: 'notes' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column></Acting>,
}

/** The Habits space (habits-space D5): the switch on Habits, the Habits item, Morning with Run done today, This Evening with Read due, and the folded Graduated group. */
async function seedHabitsSpace() {
  await seedInbox()
  const { setHabitsOn } = await import('../lib/habitPrefs')
  const { completeTask, updateTask } = await import('../lib/ops')
  const { todayISO } = await import('../lib/dates')
  await setHabitsOn(true)
  const habit = async (title: string, extra: Record<string, unknown>) => {
    const id = await createTask({ title, due: { date: todayISO() }, recurrence: 'every day' })
    await updateTask(id, { habit: true, ...extra })
    return id
  }
  await completeTask(await habit('Run', { day_part: 'morning' }), { today: todayISO() })
  await habit('Stretch for ten minutes after the run', { day_part: 'morning' })
  await habit('Read', { evening: true })
  await habit('Water the plants', {})
  await habit('Floss', { habit_graduated_at: 1 })
}
const habitsGroups = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-testid="sidebar-habits-graduated"]')
export const HabitsSpace: StoryObj = {
  ...withSeed(seedHabitsSpace),
  render: () => <Acting find={habitsGroups} act={noop}><Column><Sidebar route={{ view: 'habits' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column></Acting>,
}

// ---- workspaces (OpenSpec change workspaces, task 5.8) ----

/** Two workspaces: Personal (the seeded Inbox) and Family with one project; the device is in Family. */
async function seedWorkspaces(): Promise<void> {
  await seedInbox()
  const me = { userId: storyUser.id, name: storyUser.name, role: 'owner' as const }
  await storeWorkspaces([
    { id: 'ws-personal', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: storyUser.id, members: [me], groups: [] },
    { id: 'ws-family', name: 'Family', icon: 'house', color: '#22c55e', default: false, role: 'owner', ownerId: storyUser.id,
      members: [me, { userId: 'u-bob', name: 'Bob Okafor', role: 'member' }], groups: [{ id: 'g-adults', name: 'Adults', members: [storyUser.id, 'u-bob'] }] },
  ])
  await switchTo('ws-family')
  const house = await createProject({ name: 'House' })
  await createTask({ title: 'Fix the gutter', project_id: house })
  await createTask({ title: 'Buy a birthday present' })
}

/** The header as the workspace control (workspaces D6, sidebar-brand-and-row-grid D1): the current workspace's picture and name, no new row. */
export const WorkspaceControl: StoryObj = {
  ...withSeed(seedWorkspaces),
  render: () => <Column><Sidebar route={{ view: 'inbox' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column>,
}

/** All workspaces (all-workspaces D8): the stacked mark, "All workspaces", and Today, Upcoming and Calendar only. */
export const AllWorkspaces: StoryObj = {
  ...withSeed(async () => { await seedWorkspaces(); await switchTo(ALL_WORKSPACES) }),
  render: () => <Column><Sidebar route={{ view: 'today' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column>,
}

// Only once the seeded workspaces are loaded (the trigger names the current one, Family):
// opened earlier, the menu has no rows yet and focus lands on New workspace.
const workspaceTrigger = (root: HTMLElement) => {
  const el = root.querySelector<HTMLElement>('[data-workspace-trigger]')
  return el?.querySelector('[data-workspace-name]')?.textContent === 'Family' ? el : null
}
const press = (el: HTMLElement) => el.click()
/** The switcher open: the workspaces with their Inbox and Today counts, the current one checked, New workspace and Manage workspaces. */
export const SwitcherOpen: StoryObj = {
  ...withSeed(seedWorkspaces),
  render: () => (
    <Acting find={workspaceTrigger} act={press}>
      <Column><Sidebar route={{ view: 'inbox' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column>
    </Acting>
  ),
}

/** One workspace (the account never created one): the header shows the picture "P" and Personal on one line; the brand line ends the sidebar. */
export const OneWorkspace: StoryObj = {
  ...withSeed(async () => {
    await seedInbox()
    await storeWorkspaces([{ id: 'ws-personal', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: storyUser.id, members: [], groups: [] }])
  }),
  render: () => <Column><Sidebar route={{ view: 'inbox' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column>,
}

/** The instance's name for one story, put back when the story unmounts (branding is device state shared by every story). */
function Branded({ name, children }: { name: string; children: ReactNode }) {
  useState(() => { setBranding({ name }); return name })
  useEffect(() => () => setBranding(undefined), [])
  return <>{children}</>
}

/** One workspace on a branded instance with a long name: the header shows the workspace; the brand line ends with the instance's name, cut if it must be, and the version. */
export const OneWorkspaceBranded: StoryObj = {
  ...withSeed(async () => {
    await seedInbox()
    await storeWorkspaces([{ id: 'ws-personal', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: storyUser.id, members: [], groups: [] }])
  }),
  render: () => (
    <Branded name="Acme Family Tasks Server">
      <Column><Sidebar route={{ view: 'inbox' }} user={storyUser} onSearch={noop} onAddTask={noop} onShortcuts={noop} /></Column>
    </Branded>
  ),
}
