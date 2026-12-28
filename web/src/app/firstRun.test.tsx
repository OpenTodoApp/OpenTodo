// @vitest-environment happy-dom
// The first run (OpenSpec changes first-run, moments-and-onboarding and full-page-setup):
// a full-page setup over the app, one step at a time (Welcome, How do you work?, What
// is it for?, Turn on what you need, It's all set), stored with the account's
// preferences so a second device never shows it; it waits for the first sync and never
// opens on the demo. Sample tasks and the first-day checklist (moments-and-onboarding).
// The empty views of the lists are in task-list/listChrome.test.tsx.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The setup waits for the device's first sync; here every device has synced unless a test says otherwise.
const syncState = vi.hoisted(() => ({ lastSyncedAt: 1 as number | null }))
vi.mock('../lib/sync', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/sync')>()),
  useSyncStatus: () => ({ state: 'idle', pending: 0, lastSyncedAt: syncState.lastSyncedAt, error: null, live: false, rejected: null }),
}))
import { db } from '../lib/db'
import { setDemo } from '../lib/demo'
import { applyOps, createTask, createTasks, resetDeviceId } from '../lib/ops'
import type { WorkspaceEntry } from '../lib/types'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { click, flush, key, mockFetch, render, waitFor } from '../ui/test-utils'
import { FirstRunGuide } from './FirstRun'
import { navigate, parseRoute, useRoute } from './router'
import { HowYouWorkSection } from './method/HowYouWorkSection'
import { closeStartGuide } from '../lib/startGuide'
import { setFirstRunDone } from '../lib/userPrefs'
import { TaskListView } from './TaskListView'
import { closeHelp, useHelpRequest } from '../lib/helpRequest'
import { getStartView } from '../lib/views'
import { storeWorkspaces } from '../lib/workspaces'
import { workspaceApi } from '../lib/workspaceApi'

// A new account's default workspace starts with the core only (workspaces "Workspace features", #2746).
const core = { notes: false, habits: false, 'time-tracking': false, focus: false, routines: false, reviews: false, locations: false }
const personal: WorkspaceEntry = { id: 'w-p', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: 'u1', features: core, members: [], groups: [] }

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  syncState.lastSyncedAt = 1
  setDemo(null)
  navigate({ view: 'inbox' })
  await storeWorkspaces([personal])
  // It's all set asks the person's own server whether a supporter's badge can be added (supporting-member).
  mockFetch((method, path) => (method === 'GET' && path === '/api/v1/supporter' ? { account: '' } : undefined))
})
afterEach(() => {
  vi.unstubAllGlobals()
  closeStartGuide()
  vi.restoreAllMocks()
  vi.useRealTimers()
  setDemo(null)
})

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const all = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)]
/** The setup: a full-page dialog, never inside the list page. */
const setup = () => q('[data-setup]')
const stepOf = () => setup()?.getAttribute('data-setup')
/** The first-day sheet. */
const guide = () => q('[data-overlay="dialog"] [data-first-run]')
/**
 * The setup decides from live reads (preferences, the sync state) that announce no
 * "decided": a fixed wait on purpose, so a setup that would open late has the time
 * to, then the caller checks it did not.
 */
// eslint-disable-next-line test-hygiene/no-fixed-wait -- the setup's reads announce no "decided" (see above)
const settled = () => flush(150)
const on = (id: string) => q(`[data-feature-switch="${id}"]`)?.getAttribute('aria-checked') === 'true'
const onFeatures = () => all('[data-feature-switch]').filter((el) => el.getAttribute('aria-checked') === 'true').map((el) => el.getAttribute('data-feature-switch')).sort()
/** Continue (or Open OpenTodo), then wait for the named step. */
async function next(to?: string) {
  await click(q('[data-setup-next]')!)
  if (to) await waitFor(() => stepOf() === to, `the ${to} step`)
}
let lastHelp: string | null = null
const helpScreen = () => lastHelp
function HelpSpy() { lastHelp = useHelpRequest()?.screen ?? null; return null }
/** The Inbox with the host the Shell mounts beside it. */
const inbox = () => render(<><TaskListView route={{ view: 'inbox' }} /><FirstRunGuide /></>)
const updates = () => vi.spyOn(workspaceApi, 'update').mockImplementation(async (_id, input) => ({ ...personal, features: { ...core, ...input.features } }))

describe('full-page setup', () => {
  it('Complete the setup: Companion without the starter labels, Work with Habits too, then Open OpenTodo; a second device shows no setup', async () => {
    const update = updates()
    const r = await inbox()
    await waitFor(() => stepOf() === 'welcome')
    // A full page on the dark stage, outside the list page, which shows its empty view behind.
    expect(setup()!.getAttribute('role')).toBe('dialog')
    expect(setup()!.getAttribute('data-theme')).toBe('dark')
    expect(r.container.querySelector('[data-list-page] [data-setup]')).toBeNull()
    expect(setup()!.textContent).toContain('Welcome to OpenTodo.')
    await next('work')
    // Simple lists is preselected; pick Companion, decline the starter labels it offers.
    expect(q('[data-method-mode="lists"]')!.getAttribute('aria-checked')).toBe('true')
    await click(q('[data-method-mode="companion"]')!)
    await waitFor(() => q('[data-offer="contexts"]') !== null)
    await click(all('[data-offer="contexts"] button').find((b) => b.textContent === 'No thanks')!)
    await next('preset')
    expect((await db.userPrefs.get(USER_PREFS_ID))?.method_mode).toBe('companion')
    // Personal life is preselected; Work replaces its features.
    expect(q('[data-setup-preset-option="personal"]')!.getAttribute('aria-checked')).toBe('true')
    await click(q('[data-setup-preset-option="work"]')!)
    expect(q('[data-setup-preset-option="work"]')!.getAttribute('aria-checked')).toBe('true')
    expect(update).not.toHaveBeenCalled()
    await next('features')
    // The start's features are on, the rest off, the most-missed first, each with its line; nothing written yet.
    expect(onFeatures()).toEqual(['calendar', 'focus', 'notes', 'reviews', 'time-tracking'])
    expect(all('[data-feature-switch]').slice(0, 3).map((el) => el.getAttribute('data-feature-switch'))).toEqual(['notes', 'habits', 'routines'])
    expect(q('[data-feature-switch="routines"] [data-feature-line]')!.textContent).toBe('Rules that run steps for you')
    expect(setup()!.textContent).toContain('Turned on for Work.')
    await click(q('[data-feature-switch="habits"]')!)
    expect(on('habits')).toBe(true)
    expect(update).not.toHaveBeenCalled()
    // Continue writes the switches in one go.
    await next('done')
    expect(update).toHaveBeenCalledTimes(1)
    expect(update).toHaveBeenCalledWith('w-p', { features: { notes: true, habits: true, focus: true, reviews: true, 'time-tracking': true } })
    expect(q('[data-setup-summary]')!.textContent).toBe('Lists with method hints, with Notes, Habits, Calendar, Focus, Reviews and Time tracking. Everything can change later in Settings.')
    // The support links, each a plain link in a new tab.
    expect(all('[data-setup-support] a').map((a) => a.getAttribute('href'))).toEqual(['https://buymeacoffee.com/pixari', 'https://github.com/OpenTodoApp/OpenTodo', 'https://github.com/sponsors/pixari'])
    for (const a of all('[data-setup-support] a')) expect(a.getAttribute('target')).toBe('_blank')
    expect(q('[data-setup-skip]')).toBeNull()
    await next()
    await waitFor(() => setup() === null)
    const prefs = await db.userPrefs.get(USER_PREFS_ID)
    expect(prefs?.first_run).toBe('done')
    expect(prefs?.welcome).toBe('seen')
    expect(await db.labels.count()).toBe(0)
    await r.unmount()

    // A second device: the same ops applied to a fresh store, nothing else.
    const ops = await db.outbox.toArray()
    await db.delete()
    await db.open()
    resetDeviceId()
    await applyOps(ops.map(({ local: _local, ...op }) => op))
    const r2 = await inbox()
    await settled()
    expect(setup()).toBeNull()
    await r2.unmount()
  })

  it('Continue with the preselected choices: Simple lists and Personal life', async () => {
    const update = updates()
    const r = await inbox()
    await waitFor(() => stepOf() === 'welcome')
    await next('work')
    await next('preset')
    await next('features')
    expect(onFeatures()).toEqual(['calendar', 'habits', 'notes'])
    await next('done')
    expect((await db.userPrefs.get(USER_PREFS_ID))?.method_mode).toBe('lists')
    expect(update).toHaveBeenCalledWith('w-p', { features: { notes: true, habits: true } })
    await r.unmount()
  })

  it('Start with just the basics turns everything but the core off, and nothing changes', async () => {
    const update = updates()
    const r = await inbox()
    await waitFor(() => stepOf() === 'welcome')
    await next('work')
    await next('preset')
    await click(q('[data-setup-basics]')!)
    expect(q('[data-setup-preset-option="personal"]')!.getAttribute('aria-checked')).toBe('false')
    await next('features')
    expect(onFeatures()).toEqual(['calendar'])
    await next('done')
    expect(update).not.toHaveBeenCalled()
    expect(q('[data-setup-summary]')!.textContent).toBe('Simple lists, with Calendar. Everything can change later in Settings.')
    await r.unmount()
  })

  it('Back keeps the choices', async () => {
    const r = await inbox()
    await waitFor(() => stepOf() === 'welcome')
    await next('work')
    await next('preset')
    await click(q('[data-setup-preset-option="home"]')!)
    await click(q('[data-setup-back]')!)
    await waitFor(() => stepOf() === 'work')
    await next('preset')
    expect(q('[data-setup-preset-option="home"]')!.getAttribute('aria-checked')).toBe('true')
    await r.unmount()
  })

  it('Offline: the switches are disabled under a line saying so, Continue writes none, and the summary names what is on', async () => {
    const update = updates()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const r = await inbox()
    await waitFor(() => stepOf() === 'welcome')
    await next('work')
    await next('preset')
    await next('features')
    expect(q<HTMLButtonElement>('[data-feature-switch="habits"]')!.disabled).toBe(true)
    expect(q('[data-setup-offline]')).not.toBeNull()
    await next('done')
    expect(update).not.toHaveBeenCalled()
    expect(q('[data-setup-summary]')!.textContent).toBe('Simple lists, with Calendar. Everything can change later in Settings.')
    await r.unmount()
  })

  it('A member who cannot change the switches goes from How do you work? to It\'s all set', async () => {
    await storeWorkspaces([{ ...personal, role: 'member' }])
    const r = await inbox()
    await waitFor(() => stepOf() === 'welcome')
    expect(all('[data-setup] ol li')).toHaveLength(3)
    await next('work')
    await next('done')
    await r.unmount()
  })

  it('Open Loops first: the starter labels, and the start view left as it was', async () => {
    const r = await inbox()
    await waitFor(() => stepOf() === 'welcome')
    await next('work')
    await click(q('[data-method-mode="first"]')!)
    await waitFor(() => q('[data-offer="contexts"]') !== null)
    await click(all('[data-offer="contexts"] button').find((b) => b.textContent === 'Create them')!)
    await waitFor(() => q('[data-offer="contexts"]') === null)
    await next('preset')
    expect((await db.userPrefs.get(USER_PREFS_ID))?.method_mode).toBe('first')
    expect((await db.labels.toArray()).map((l) => l.name).sort()).toEqual(['@calls', '@computer', '@errands', '@home'])
    expect(await getStartView()).toBe('inbox')
    await r.unmount()
  })

  // Plain words (onboarding-plain-language D3, first-run "Plain words in the setup").
  it('Plain words in How do you work?: the method explained first, no jargon labels, terms explained where they show', async () => {
    const r = await inbox()
    await waitFor(() => stepOf() === 'welcome')
    await next('work')
    await click(q('[data-method-mode="first"]')!)
    await waitFor(() => q('[data-offer="contexts"]') !== null)
    const intro = q('[data-first-run-method-intro]')!
    expect(intro.textContent).toMatch(/^Open Loops is an optional way to clear your head/)
    expect(intro.compareDocumentPosition(q('[data-method-chooser]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const walker = document.createTreeWalker(setup()!, NodeFilter.SHOW_TEXT)
    const parts: string[] = []
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (!n.parentElement?.closest('[data-learn-method]')) parts.push(n.textContent ?? '')
    const text = parts.join(' ')
    for (const jargon of ['Lists only', 'Companion', 'Open Loops first', 'Places', 'the move they serve', 'Learn the method']) expect(text).not.toContain(jargon)
    if (/\bcontexts?\b/.test(text)) expect(text).toContain('A context is where or how you can do a task')
    const labels = all('[data-method-mode]').map((el) => el.querySelector('span:not([aria-hidden]) > span')?.textContent)
    expect(labels).toEqual(['Simple lists', 'Lists with method hints', 'Full Open Loops method'])
    expect(q('[data-learn-method]')!.textContent).toBe('What is Open Loops?')
    await r.unmount()
  })

  it('Learn before choosing opens the method overview and keeps the step', async () => {
    const r = await render(<><TaskListView route={{ view: 'inbox' }} /><FirstRunGuide /><HelpSpy /></>)
    await waitFor(() => stepOf() === 'welcome')
    await next('work')
    await click(q('[data-learn-method]')!)
    expect(helpScreen()).toBe('method/overview')
    expect(stepOf()).toBe('work')
    closeHelp()
    await r.unmount()
  })

  it('Skip setup on the first step closes it for good and shows the Inbox\'s empty view', async () => {
    const r = await inbox()
    await waitFor(() => stepOf() === 'welcome')
    await click(q('[data-setup-skip]')!)
    await waitFor(() => setup() === null && q('[data-empty-state="inbox"]') !== null)
    const prefs = await db.userPrefs.get(USER_PREFS_ID)
    expect(prefs?.first_run).toBe('done')
    expect(prefs?.welcome).toBe('seen')
    // How you work was never written, so it reads as Simple lists.
    expect(prefs?.method_mode).toBe('')
    await r.unmount()
    const r2 = await inbox()
    await settled()
    expect(setup()).toBeNull()
    await r2.unmount()
  })

  it('Closed with Escape: Simple lists, and it never returns', async () => {
    const r = await inbox()
    await waitFor(() => stepOf() === 'welcome')
    await next('work')
    await key(q('[data-setup-next]')!, 'Escape')
    await waitFor(() => setup() === null)
    expect((await db.userPrefs.get(USER_PREFS_ID))?.first_run).toBe('done')
    expect((await db.userPrefs.get(USER_PREFS_ID))?.method_mode).toBe('')
    await r.unmount()
  })

  it('opens only on the Inbox', async () => {
    navigate({ view: 'today' })
    const r = await render(<><TaskListView route={{ view: 'today' }} /><FirstRunGuide /></>)
    await settled()
    expect(setup()).toBeNull()
    await r.unmount()
  })

  it('never opens on a demo instance', async () => {
    setDemo({ token: '', sandboxHours: { idle: 2, max: 24 }, resetsAt: 0 })
    const r = await inbox()
    await settled()
    expect(setup()).toBeNull()
    await r.unmount()
  })

  it('waits for this device\'s first sync', async () => {
    syncState.lastSyncedAt = null
    const r = await inbox()
    await settled()
    expect(setup()).toBeNull()
    await r.unmount()
  })

  it('stays away on an account already in use', async () => {
    await createTask({ title: 'Existing work' })
    const r = await inbox()
    await settled()
    expect(setup()).toBeNull()
    await r.unmount()
  })
})

/** Settings or the Inbox, whichever the route names, with the host the Shell mounts. */
function Routed() {
  const route = useRoute()
  return <>{route.view === 'inbox' ? <TaskListView route={route} /> : <HowYouWorkSection />}<FirstRunGuide /></>
}
const guideState = () => q('[data-start-guide-state]')?.textContent

describe('the Setup row in Settings', () => {
  it('Shown again from Settings: it reads Finished, opens on Welcome from the current switches, and leaving writes nothing', async () => {
    await setFirstRunDone()
    await createTask({ title: 'Older task' })
    await storeWorkspaces([{ ...personal, features: { ...core, habits: true } }])
    navigate({ view: 'settings', section: 'account' })
    const r = await render(<Routed />)
    await waitFor(() => guideState() === 'Finished')
    expect(setup()).toBeNull()
    await db.outbox.clear()
    await click(q('[data-start-guide-again]')!)
    await waitFor(() => stepOf() === 'welcome')
    expect(parseRoute(location.pathname).view).toBe('settings')
    await next('work')
    // Skip the preset: the switches are the workspace's as they are.
    await click(q('[data-setup-back]')!)
    await waitFor(() => stepOf() === 'welcome')
    await click(q('[data-setup-skip]')!)
    await waitFor(() => setup() === null)
    expect(await db.outbox.count()).toBe(0)
    await click(q('[data-start-guide-again]')!)
    await waitFor(() => stepOf() === 'welcome')
    await next('work')
    await next('preset')
    expect(all('[data-setup-preset-option][aria-checked="true"]')).toHaveLength(0)
    await next('features')
    expect(onFeatures()).toEqual(['calendar', 'habits'])
    await r.unmount()
  })

  it('Not finished yet: the row says so and its button opens the setup', async () => {
    await createTask({ title: 'Older task' })
    navigate({ view: 'settings', section: 'account' })
    const r = await render(<Routed />)
    await waitFor(() => guideState() === 'Not finished')
    await click(q('[data-start-guide-again]')!)
    await waitFor(() => stepOf() === 'welcome')
    await r.unmount()
  })
})

describe('sample tasks (moments-and-onboarding D2)', () => {
  it('Take the offer on It\'s all set: three Inbox tasks marked sample, one due today at 10:00 with 15 m, one with a subtask; no label or project; the setup closes', async () => {
    await storeWorkspaces([{ ...personal, role: 'member' }])
    const r = await inbox()
    await waitFor(() => stepOf() === 'welcome')
    await next('work')
    await next('done')
    const before = await db.outbox.count()
    await click(q('[data-setup-sample]')!)
    await waitFor(() => setup() === null)
    await waitFor(() => r.container.querySelectorAll('[data-task-id] [data-sample]').length >= 2)
    const tasks = await db.tasks.toArray()
    const top = tasks.filter((t) => !t.parent_id)
    expect(top).toHaveLength(3)
    expect(tasks.every((t) => t.sample === true && t.project_id === null)).toBe(true)
    expect(top.find((t) => t.due)).toMatchObject({ due: { date: '2026-10-14', time: '10:00' }, estimate_minutes: 15 })
    expect(top.filter((t) => t.description)).toHaveLength(1)
    expect(tasks.filter((t) => t.parent_id)).toHaveLength(1)
    expect(await db.labels.count()).toBe(0)
    expect(await db.projects.count()).toBe(0)
    expect((await db.outbox.toArray()).slice(before).some((o) => o.field === 'sample' && o.value === true)).toBe(true)
    expect((await db.userPrefs.get(USER_PREFS_ID))?.first_run).toBe('done')
    await r.unmount()
  })

  it('Offered once: after the offer was taken, a setup reopened from Settings shows no offer', async () => {
    const { createSampleTasks } = await import('../lib/sampleTasks')
    const { openStartGuide } = await import('../lib/startGuide')
    await createSampleTasks('2026-10-14')
    // The tasks are trashed later: the offer still counts as taken.
    for (const t of await db.tasks.toArray()) await db.tasks.update(t.id, { deleted_at: 1 })
    await storeWorkspaces([{ ...personal, role: 'member' }])
    openStartGuide()
    const r = await inbox()
    await waitFor(() => stepOf() === 'welcome')
    await next('work')
    await next('done')
    await settled()
    expect(q('[data-setup-sample]')).toBeNull()
    await r.unmount()
  })
})

describe('a first sync with the setup closed (#3099)', () => {
  it('reads no whole task table after each write', async () => {
    await setFirstRunDone()
    await createTasks(Array.from({ length: 200 }, (_, i) => ({ title: `Task ${i}` })))
    navigate({ view: 'today' })
    const r = await render(<FirstRunGuide />)
    await settled()
    // Every row a query's filter looks at, from here on.
    let rows = 0
    const filter = db.tasks.filter.bind(db.tasks)
    vi.spyOn(db.tasks, 'filter').mockImplementation((fn) => filter((task) => { rows++; return fn(task) }))
    for (let i = 0; i < 10; i++) await createTask({ title: `Synced ${i}` })
    await settled()
    // Ten writes that each read the table would look at over 2,000 rows.
    expect(rows).toBeLessThan(200)
    await r.unmount()
  })
})

describe('first-day checklist (moments-and-onboarding D5)', () => {
  const checklist = async () => {
    const { openFirstDay, closeStartGuide } = await import('../lib/startGuide')
    openFirstDay()
    const r = await render(<FirstRunGuide />)
    await waitFor(() => guide()?.getAttribute('data-first-run-step') === 'first-day' && q('[data-first-day-count]')!.textContent !== '\u00a0')
    return { r, done: () => [...document.querySelectorAll('[data-first-day-step][data-done]')].map((e) => e.getAttribute('data-first-day-step')), closeStartGuide }
  }

  it('Steps tick from data: a real task with a date counts for two steps; the third offers to install', async () => {
    await createTask({ title: 'Call the dentist', due: { date: '2026-10-15' } })
    const { r, done, closeStartGuide } = await checklist()
    expect(done()).toEqual(['add', 'plan'])
    expect(q('[data-first-day-count]')!.textContent).toBe('2 of 3 done')
    expect(q('[data-first-day-action="device"]')!.textContent).toBe('Install the app')
    // Nothing is written for the ticks.
    expect(await db.outbox.toArray().then((o) => o.filter((x) => x.entity === 'user_prefs'))).toEqual([])
    closeStartGuide()
    await r.unmount()
  })

  it('Samples do not count as "Add a task"; Today opened after the first real task counts for "Plan today"', async () => {
    const { createSampleTasks } = await import('../lib/sampleTasks')
    const { noteTodayOpened } = await import('../lib/firstDay')
    await createSampleTasks('2026-10-14')
    const { r, done, closeStartGuide } = await checklist()
    expect(done()).toEqual([])
    expect(q('[data-remove-samples]')).not.toBeNull()
    await createTask({ title: 'Real one' })
    await waitFor(() => done().includes('add'))
    expect(done()).toEqual(['add'])
    await noteTodayOpened()
    await waitFor(() => done().includes('plan'))
    closeStartGuide()
    await r.unmount()
  })

  it('Second device counts: a personal row written by another browser device ticks the third step', async () => {
    await createTask({ title: 'Mine', due: { date: '2026-10-15' } })
    const { r, done, closeStartGuide } = await checklist()
    expect(done()).not.toContain('device')
    await applyOps([{ id: 'p1', entity: 'user_prefs', entityId: USER_PREFS_ID, field: 'theme_mode', value: 'dark', ts: Date.now() + 1, device: '6f1c2b9e-3a4d-4e5f-8a7b-9c0d1e2f3a4b' }])
    await waitFor(() => done().includes('device'))
    expect(done()).toEqual(['add', 'plan', 'device'])
    closeStartGuide()
    await r.unmount()
  })

  it('Done: an installed app ticks the third step', async () => {
    await createTask({ title: 'Mine', due: { date: '2026-10-15' } })
    const mm = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({ matches: query.includes('standalone'), media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList)
    const { r, done, closeStartGuide } = await checklist()
    expect(done()).toEqual(['add', 'plan', 'device'])
    expect(q('[data-first-day-count]')!.textContent).toBe('3 of 3 done')
    mm.mockRestore()
    closeStartGuide()
    await r.unmount()
  })
})
