// @vitest-environment happy-dom
// The phone saying each thing once (OpenSpec change phone-ease): Up next only with a choice,
// no empty state under a done briefing, Upcoming's brief briefing, distinct quick days,
// the one-line subtasks head and the project's members by name (D7).
import 'fake-indexeddb/auto'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { addDaysISO, distinctChoices, logicalToday } from '../lib/dates'
import { createProject, createTask, resetDeviceId, setTaskCompleted } from '../lib/ops'
import type { Project, Task, User } from '../lib/types'
import { minWidthPx, render, waitFor } from '../ui/test-utils'
import { BriefingText } from '../app/Briefing'
import { resetPanel } from '../app/panel'
import { navigate } from '../app/router'
import { Shell } from '../app/Shell'
import { resetTaskTrail } from '../app/taskTrail'
import { Subtasks } from '../app/task-detail/Subtasks'
import { ProjectHeader } from '../app/ProjectHeader'
import { pageBar } from '../ui/patterns/pageBar'
import { TodayGlance } from './components/TodayGlance'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const original = window.matchMedia
const today = logicalToday()
const task = (id: string, extra: Partial<Task> = {}) => ({ id, title: id, completed_at: null, due: { date: today }, ...extra }) as unknown as Task

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  resetTaskTrail()
  window.matchMedia = ((q: string) => ({
    matches: q.includes('min-width') ? minWidthPx(q) <= 390 : false, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { window.matchMedia = original; vi.unstubAllGlobals() })

describe('Today and Upcoming (D1 to D3)', () => {
  it('shows Up next only while two open tasks or more are listed', async () => {
    const one = await render(<TodayGlance listed={[task('a')]} all={[]} late={0} today={today} onLate={() => {}} />)
    expect(one.container.querySelector('[data-glance="next"]')).toBeNull()
    expect(one.container.querySelector('[data-glance="done"]')).not.toBeNull()
    await one.unmount()
    const two = await render(<TodayGlance listed={[task('a'), task('b')]} all={[]} late={0} today={today} onLate={() => {}} />)
    expect(two.container.querySelector('[data-glance="next"]')).not.toBeNull()
    await two.unmount()
  })

  it('a done Today shows its briefing and no empty state under it', async () => {
    const id = await createTask({ title: 'Renew passport', due: { date: today } })
    await setTaskCompleted(id, true)
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-phone-list="today"] [data-briefing="done"]'), 'the done briefing')
    expect(document.querySelector('[data-phone-empty]')).toBeNull()
    await r.unmount()
  })

  it('a project with no tasks of its own leads with its sub-projects, with no empty state above them (#3180)', async () => {
    const home = await createProject({ name: 'Home' })
    await createProject({ name: 'Garden', parent_id: home })
    navigate({ view: 'project', id: home })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-phone-list="project"] [data-sub-projects]'), 'the Sub-projects group')
    expect(document.querySelector('[data-phone-empty]')).toBeNull()
    await r.unmount()
    const leaf = await createProject({ name: 'Errands' })
    navigate({ view: 'project', id: leaf })
    const again = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-phone-empty]'), 'a leaf project keeps its empty state')
    await again.unmount()
  })

  it('a brief Upcoming briefing keeps its lead and what stands out, nothing about room or tomorrow', () => {
    const text = (brief: boolean, facts: { kind: 'full'; dates: string[] }[]) => {
      const div = document.createElement('div')
      div.innerHTML = renderToStaticMarkup(<BriefingText brief={brief} briefing={{ mode: 'upcoming', count: 20, facts, tomorrow: { count: 2, first: { id: 'p', title: 'Call the plumber', time: '09:30' } } }} />)
      return div.textContent
    }
    expect(text(true, [])).toBe('20 tasks in the next seven days.')
    expect(text(true, [{ kind: 'full', dates: ['2026-10-23'] }])).not.toContain('Tomorrow')
    expect(text(false, [])).toContain('Every day still has room.')
  })
})

describe('details said once (D4, D5)', () => {
  it('leaves out a quick choice whose day an earlier one has', () => {
    const sunday = '2026-11-29'
    const monday = addDaysISO(sunday, 1)
    const choices = [
      { id: 'today', date: sunday }, { id: 'tomorrow', date: monday },
      { id: 'weekend', date: sunday }, { id: 'next-week', date: monday }, { id: 'someday', date: 'someday' as const },
    ]
    expect(distinctChoices(choices).map((c) => c.id)).toEqual(['today', 'tomorrow', 'someday'])
  })

  it('hides the subtasks bar and percentage below 768 px and keeps the heading on one line', async () => {
    const parent = task('p')
    const r = await render(<Subtasks task={parent} items={[task('a', { completed_at: 1 }), task('b'), task('c')]} progress={{ done: 1, total: 3 }} readOnly={false} boxed onToggle={() => {}} />)
    expect(r.container.querySelector('[data-subtask-count]')!.textContent).toBe('1 of 3')
    expect(r.container.querySelector('[data-subtask-progress]')!.className).toContain('max-md:hidden')
    expect(r.container.querySelector('[data-subtask-percent]')!.className).toContain('max-md:hidden')
    expect(r.container.querySelector('[data-subtasks-head] h3')!.className).toContain('whitespace-nowrap')
    await r.unmount()
  })
})

describe('a project on a phone (D7)', () => {
  it('names its members\' count and leaves out the person\'s own role', async () => {
    const project = { id: 'home', name: 'Home', color: '#22c55e', position: 1, archived: false, parent_id: null, created_at: 0, deleted_at: null, _clock: {} } as Project
    await db.projects.put(project)
    const member = (id: string, role: string) => ({ userId: id, name: id, email: `${id}@example.com`, role })
    await db.memberships.put({ projectId: 'home', role: 'owner', ownerId: 'u1', members: [member('u1', 'owner'), member('u2', 'editor'), member('u3', 'viewer')] } as never)
    const r = await render(<ProjectHeader project={project} userId="u1" phone={{ slots: null, groups: [] }} />)
    // On a phone the line goes to the page bar (ux-fixes-phone).
    await waitFor(() => String(pageBar()?.subtitle ?? '').includes('3 members'), 'the members')
    expect(String(pageBar()?.subtitle)).not.toMatch(/owner/i)
    await r.unmount()
  })
})
