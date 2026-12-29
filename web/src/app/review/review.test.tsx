// @vitest-environment happy-dom
// The weekly review on screen (OpenSpec change stats-and-review, tasks 3.2, 3.3):
// the review's keyboard path, finishing, archiving offline and the sidebar marker.
// Statistics has its own tests in statsView.test.tsx (stats-dashboard).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { createProject, createTask, resetDeviceId, REVIEW_DEFAULTS, setTaskCompleted } from '../../lib/ops'
import { closeDay } from '../../lib/review'
import type { User } from '../../lib/types'
import { click, flush, key, render, type, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { navigate } from '../router'
import { Shell } from '../Shell'
import { Sidebar } from '../Sidebar'
import { setMethodMode } from '../../lib/method/mode'
import { HINTS_KEY, setShortcutHints } from '../../lib/shortcutHints'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', createdAt: 0 } as User
const NOW = new Date(2026, 9, 14, 12, 0) // Wednesday 14 October 2026

let fetchSpy: ReturnType<typeof vi.fn>
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  fetchSpy = vi.fn(async () => new Response('{}', { status: 404 }))
  vi.stubGlobal('fetch', fetchSpy)
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})


const stepTitle = () => document.querySelector<HTMLElement>('#review-step-title')
const currentStep = () => document.querySelector('[data-progress-step][aria-current="step"]')?.getAttribute('data-progress-step')

describe('Weekly review', () => {
  it('edits a due note without leaving Notes or dropping it from the review count', async () => {
    for (const [id, days] of [['a', 1], ['b', 10]] as const) {
      const ts = NOW.getTime() - days * 86_400_000
      await db.notes.put({ id, title: `Note ${id}`, description: id === 'a' ? Array.from({ length: 40 }, (_, i) => `Paragraph ${i + 1}`).join('\n\n') : 'Short note', project_id: null, labels: [], position: 0, created_at: ts, deleted_at: null,
        _clock: { title: { ts, device: 'd' }, description: { ts, device: 'd' } } } as never)
    }
    navigate({ view: 'review', step: 'notes' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-resurface-card="a"]'))
    const scroller = document.querySelector<HTMLElement>('[data-resurface-body-scroll]')!
    expect(scroller.textContent).toContain('Paragraph 40')
    expect(scroller.querySelector('.resurface-preview')).not.toBeNull()
    const tools = document.querySelector('[data-resurface-tools]')!
    expect(scroller.tabIndex).toBe(0)
    expect(document.querySelector('[data-review-notes]')).not.toBeNull()
    for (const selector of ['[data-resurface-title-row]', '[data-decision="keep"]', '[data-decision="task"]', '[data-decision="shelve"]', '[data-review-nav]']) {
      expect(scroller.contains(document.querySelector(selector))).toBe(false)
    }
    scroller.scrollTop = 120
    await click(document.querySelector('[data-resurface-open]')!)
    await waitFor(() => !!scroller.querySelector('.notes-editor'))
    expect(document.querySelector('[data-resurface-body-scroll]')).toBe(scroller)
    expect(scroller.scrollTop).toBe(120)
    expect(document.querySelector('[data-resurface-tools]')).toBe(tools)
    expect(scroller.querySelector('.notes-corner')).toBeNull()
    const title = document.querySelector<HTMLTextAreaElement>('[data-note-title-field]')!
    await type(title, 'Updated note')
    await waitFor(async () => (await db.notes.get('a'))?.title === 'Updated note')
    await key(title, ']')
    expect(currentStep()).toBe('notes')
    expect(location.pathname).toBe('/review/notes')
    expect(document.querySelector('[data-progress-step="notes"]')!.textContent).toContain('2 left')
    expect(document.querySelector('[data-resurface-card="a"]')).not.toBeNull()
    await act(async () => {
      for (const event of ['pointerdown', 'pointerup']) {
        document.body.dispatchEvent(new PointerEvent(event, { bubbles: true, pointerType: 'mouse', pointerId: 1, isPrimary: true, button: 0 }))
      }
    })
    await waitFor(() => document.querySelector('[data-resurface-open]')?.textContent === 'Updated note')
    expect(document.querySelector('[data-progress-step="notes"]')!.textContent).toContain('2 left')
    expect(document.querySelector('[data-resurface-body-scroll]')).toBe(scroller)
    await click(document.querySelector('[data-decision="keep"]')!)
    await waitFor(() => !!document.querySelector('[data-resurface-card="b"]'))
    await waitFor(() => document.querySelector('[data-progress-step="notes"]')!.textContent!.includes('1 left'))
    const nextScroller = document.querySelector<HTMLElement>('[data-resurface-body-scroll]')!
    expect(nextScroller).not.toBe(scroller)
    expect(nextScroller.scrollTop).toBe(0)
    expect(nextScroller.textContent).toContain('Short note')
    await click(nextScroller.querySelector('[data-resurface-text]')!)
    await waitFor(() => !!nextScroller.querySelector('.notes-editor'))
    // Sibling margins include hidden picker/error nodes and leave a trailing
    // gap; flex gap only separates visible children of the inline editor.
    const frame = nextScroller.querySelector('.notes-frame')!
    expect(frame.classList.contains('flex')).toBe(true)
    expect(frame.classList.contains('flex-col')).toBe(true)
    expect(frame.classList.contains('gap-1')).toBe(true)
    expect(frame.classList.contains('space-y-1')).toBe(false)
    expect(currentStep()).toBe('notes')
    expect(location.pathname).toBe('/review/notes')
    await r.unmount()
  })

  it('keyboard path: g r, ] to Projects, q adds a next action and r marks the project reviewed', async () => {
    await createTask({ title: 'Unsorted idea' })
    const garage = await createProject({ name: 'Garage' })
    const sweep = await createTask({ title: 'Sweep', project_id: garage })
    await setTaskCompleted(sweep, true)
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Unsorted idea'))
    await key(document.body, 'g')
    await key(document.body, 'r')
    await waitFor(() => !!stepTitle())
    // It opens on the first unfinished step, the Inbox of Get clear, with focus on its title.
    expect(currentStep()).toBe('clear')
    expect(document.querySelector('[data-review-position]')!.textContent).toBe('Step 1 of 8 · Get clear')
    expect(document.activeElement).toBe(stepTitle())
    for (let i = 0; i < 5; i++) await key(document.activeElement!, ']')
    expect(currentStep()).toBe('projects')
    expect(stepTitle()!.textContent).toBe('Projects')
    expect(document.activeElement).toBe(stepTitle())
    await waitFor(() => !!document.querySelector('[data-walk-card]'))
    expect(document.querySelector('[data-walk-card]')!.textContent).toContain('Garage')
    expect(document.querySelector('[data-walk-card]')!.textContent).toContain('No next action')
    await key(document.activeElement!, 'q')
    await waitFor(() => !!document.querySelector('[role="dialog"] textarea'))
    const input = document.querySelector<HTMLTextAreaElement>('[role="dialog"] textarea')!
    await type(input, 'Buy shelf brackets')
    await act(async () => { input.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(() => document.querySelector('[data-walk-next]')?.textContent === 'Buy shelf brackets')
    const added = (await db.tasks.toArray()).find((t) => t.title === 'Buy shelf brackets')!
    expect(added.project_id).toBe(garage)
    await key(document.body, 'r')
    await waitFor(() => !!document.querySelector('[data-walk-summary]'))
    expect((await db.prefs.get(garage))?.reviewed_at).toBe(NOW.getTime())
    await r.unmount()
  })

  it('g Shift+S opens Statistics', async () => {
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('main h1'), 'the Inbox')
    await key(document.body, 'g')
    await key(document.body, 'S', { shiftKey: true })
    await waitFor(() => location.pathname === '/stats' && !!document.querySelector('[data-period-chooser]'))
    await r.unmount()
  })

  it('finishing writes the review op, shows the time and returns focus to the step', async () => {
    navigate({ view: 'review' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!stepTitle())
    // Nothing to do: every step is done, the all-clear card says so and holds Finish review; the header has none (header-diet).
    expect(r.container.querySelector('[data-review-all-clear]')!.textContent).toContain('Every step is done')
    expect(r.container.querySelector('[data-page-header]')!.textContent).not.toContain('Finish review')
    const finish = r.container.querySelector<HTMLButtonElement>('[data-review-all-clear] [data-review-finish-all]')!
    expect(finish.className).toContain('primary')
    await act(async () => finish.click())
    await waitFor(() => !!r.container.querySelector('[data-testid="review-finished"]'))
    expect((await db.review.get('me'))?.completed_at).toBe(NOW.getTime())
    const queued = (await db.outbox.toArray()).filter((o) => o.entity === 'review')
    expect(queued.map((o) => [o.entityId, o.field, o.value])).toEqual([['me', 'completed_at', NOW.getTime()]])
    expect(document.activeElement).toBe(stepTitle())
    expect(r.container.querySelector('[data-review-all-clear]')!.textContent).toContain('See you next week')
    await r.unmount()
  })

  it('archiving offline from the walk archives at once and queues the op', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
    const garage = await createProject({ name: 'Garage' })
    navigate({ view: 'review', step: 'projects' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-walk-card]'))
    expect(currentStep()).toBe('projects')
    await act(async () => document.querySelector<HTMLButtonElement>('[data-walk-action="archive"]')!.click())
    await waitFor(() => !document.querySelector('[data-walk-card]'))
    expect((await db.projects.get(garage))!.archived).toBe(true)
    expect((await db.outbox.toArray()).some((o) => o.entity === 'project' && o.entityId === garage && o.field === 'archived' && o.value === true)).toBe(true)
    await r.unmount()
  })
})

describe('Weekly review stepper', () => {
  it('a circle in the progress opens its step; [ and the Back button go back; Next names the next step', async () => {
    await createTask({ title: 'Unsorted idea' })
    navigate({ view: 'review' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => currentStep() === 'clear')
    const someday = document.querySelector<HTMLButtonElement>('[data-progress-step="someday"]')!
    expect(someday.textContent).toBe('Get creative: Someday, done')
    expect(document.querySelector('[data-progress-step="clear"]')!.textContent).toBe('Get clear: Inbox, 1 left')
    await act(async () => someday.click())
    expect(currentStep()).toBe('someday')
    expect(document.querySelector('[data-review-position]')!.textContent).toBe('Step 8 of 8 · Get creative')
    expect(document.activeElement).toBe(stepTitle())
    // The last step offers Finish review instead of Next.
    expect(document.querySelector('[data-review-next]')).toBeNull()
    expect(document.querySelector('[data-review-finish]')).not.toBeNull()
    await key(document.activeElement!, '[')
    expect(currentStep()).toBe('ahead')
    await act(async () => document.querySelector<HTMLButtonElement>('[data-review-back]')!.click())
    expect(currentStep()).toBe('projects')
    expect(document.querySelector('[data-review-next]')!.textContent).toBe('Next: Look ahead')
    await r.unmount()
  })

  it('the first step has no Back, and ] on the last step does nothing', async () => {
    navigate({ view: 'review', step: 'clear' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => currentStep() === 'clear')
    expect(document.querySelector('[data-review-back]')).toBeNull()
    expect(document.querySelector('[data-review-next]')!.textContent).toBe('Next: Mind sweep')
    await act(async () => document.querySelector<HTMLButtonElement>('[data-progress-step="someday"]')!.click())
    await key(document.activeElement!, ']')
    expect(currentStep()).toBe('someday')
    await r.unmount()
  })

  it('finishing from the last step records the review', async () => {
    navigate({ view: 'review', step: 'someday' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => currentStep() === 'someday')
    await act(async () => document.querySelector<HTMLButtonElement>('[data-review-finish]')!.click())
    await waitFor(() => !!r.container.querySelector('[data-testid="review-finished"]'))
    expect((await db.review.get('me'))?.completed_at).toBe(NOW.getTime())
    await r.unmount()
  })
})

describe('sidebar Review entry', () => {
  it('nine days after the last review carries a due marker with a text alternative', async () => {
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: NOW.getTime() - 9 * 86_400_000, _clock: {} })
    localStorage.setItem('ot.sidebar.more', '1')
    // The inline More group (a touch screen; the desktop menu shows the marker as the item's description).
    const original = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: !/pointer:\s*fine/.test(q), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    onTestFinished(() => { window.matchMedia = original })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-review-due]')?.textContent?.includes('9 days ago'))
    // One dot, never a badge; its words are part of the entry's name (quiet-sidebar D4).
    const entry = r.container.querySelector('[data-destination="review"]')!
    expect(entry.querySelector('[data-review-due] [data-dot]')).not.toBeNull()
    expect(entry.textContent).toBe('Review, Review due · last weekly review 9 days ago')
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: NOW.getTime() - 2 * 86_400_000, _clock: {} })
    await waitFor(() => !r.container.querySelector('[data-review-due]'))
    // Nothing due: no marker, when the last review was is the entry's description.
    expect(r.container.querySelector('[data-destination="review"]')!.getAttribute('aria-description')).toBe('Last review 2 days ago')
    await r.unmount()
  })

  it('never reviewed: the marker is on the Review entry, never on the closed More group (sidebar-v2 D7)', async () => {
    localStorage.setItem('ot.sidebar.more', '1')
    const original = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: !/pointer:\s*fine/.test(q), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    onTestFinished(() => { window.matchMedia = original })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-destination="review"] [data-review-due]'))
    expect(r.container.querySelector('[data-review-due-more]')).toBeNull()
    await r.unmount()
  })
})

describe('rhythm markers (open-loops-method 5.6)', () => {
  const inline = () => {
    localStorage.setItem('ot.sidebar.more', '1')
    const original = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: !/pointer:\s*fine/.test(q), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    onTestFinished(() => { window.matchMedia = original })
  }

  it('Lists only: no marker for the Daily check or the Monthly look', async () => {
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: NOW.getTime() - 86_400_000, _clock: {} })
    inline()
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => r.container.querySelector('[data-destination="review"]')?.getAttribute('aria-description') === 'Last review yesterday')
    expect(r.container.querySelector('[data-review-due]')).toBeNull()
    expect(r.container.querySelector('[data-review-due-more]')).toBeNull()
    await r.unmount()
  })

  it('Open Loops first: the Review entry names the due Monthly look and no Daily check (fewer-destinations D5)', async () => {
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: NOW.getTime() - 86_400_000, _clock: {} })
    await setMethodMode('first')
    inline()
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-review-due]')?.textContent?.includes('the Monthly look is due'))
    expect(r.container.querySelector('[data-review-due]')!.textContent).not.toContain('weekly')
    expect(r.container.querySelector('[data-review-due]')!.textContent).not.toContain('Daily check')
    await r.unmount()
  })

  it('Open Loops first in the morning: no Daily check is offered (fewer-destinations D5)', async () => {
    await setMethodMode('first')
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-task-id], [data-empty-state]'))
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- asserts the toast stays away once the day is read
    await flush(100)
    expect(document.querySelector('[data-daily-toast]')).toBeNull()
    await r.unmount()
  })

  // Close the day (close-the-day 5.3): "Day closed" for the rest of the local day; a due marker wins.
  it('Day closed in the evening: the Review entry says "Day closed" with the time until the local date changes', async () => {
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: NOW.getTime() - 86_400_000, _clock: {} })
    inline()
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    const entry = () => r.container.querySelector('[data-destination="review"]')?.getAttribute('aria-description') ?? ''
    await waitFor(() => entry() === 'Last review yesterday')
    await act(async () => { await closeDay('', (await import('../../lib/dates')).logicalToday()) })
    await waitFor(() => /^Day closed, (12:00|12:00\sPM)$/.test(entry()))
    await r.unmount()
    vi.setSystemTime(new Date(2026, 9, 15, 9, 0))
    const next = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => next.container.querySelector('[data-destination="review"]')?.getAttribute('aria-description') === 'Last review 2 days ago')
    await next.unmount()
  })

  it('Day closed while the weekly review is due: the due marker stays and its text also says the day is closed', async () => {
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: NOW.getTime() - 9 * 86_400_000, closed_at: NOW.getTime(), _clock: {} })
    inline()
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-review-due]')?.textContent?.includes('the day is closed'))
    expect(r.container.querySelector('[data-review-due]')!.textContent).toContain('Review due · last weekly review 9 days ago; the day is closed')
    await r.unmount()
  })
})

// Issue 1935: the project walk's introduction names r, q and e. With "Show shortcut
// hints" off it says only what the step is for; on, the keys are keycaps.
describe('the project walk introduction and shortcut hints', () => {
  afterEach(() => { localStorage.removeItem(HINTS_KEY) })

  const intro = () => document.querySelector<HTMLElement>('[data-step-intro]')

  it('names no keys while hints are off', async () => {
    await createProject({ name: 'Garage' })
    navigate({ view: 'review', step: 'projects' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-walk-card]'), 'the walk')
    expect(intro()!.textContent).toBe('One project at a time: is it still alive, and is its next step clear?')
    expect(intro()!.querySelector('kbd')).toBeNull()
    await r.unmount()
  })

  it('shows r, q and e as keycaps while hints are on', async () => {
    setShortcutHints(true)
    await createProject({ name: 'Garage' })
    navigate({ view: 'review', step: 'projects' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-walk-card]'), 'the walk')
    expect([...intro()!.querySelectorAll('kbd')].map((k) => k.textContent)).toEqual(['r', 'q', 'e'])
    expect(intro()!.textContent).toBe('One project at a time: is it still alive, and is its next step clear? r marks it reviewed, q adds a next action, e sets how often it comes up.')
    await r.unmount()
  })
})

// #2257: the address follows the step, so Back from a project opened in the walk
// returns to the step the person was on. Thanks to theluckystrike for #2273.
describe('the step in the address', () => {
  it('Back from a page opened in the review returns to the same step', async () => {
    await createTask({ title: 'Unsorted idea' })
    navigate({ view: 'review' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => currentStep() === 'clear')
    await act(async () => document.querySelector<HTMLButtonElement>('[data-progress-step="projects"]')!.click())
    expect(location.pathname).toBe('/review/projects')
    expect(document.activeElement).toBe(stepTitle())
    await act(async () => navigate({ view: 'upcoming' }))
    await act(async () => history.back())
    await waitFor(() => location.pathname === '/review/projects', 'Back returns to the review')
    await waitFor(() => currentStep() === 'projects', 'the Projects step')
    await r.unmount()
  })
})
