// @vitest-environment happy-dom
// Group headers (OpenSpec change ux-overhaul, task-list-presentation "Group
// headers" and "Empty groups"): one header for date, section and project groups,
// collapsed per device; empty generated groups and an empty "No section" are not
// shown; a section with only completed tasks keeps its header with a reveal.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { completeTask, createProject, createTask, resetDeviceId } from '../lib/ops'
import { createLabel } from '../lib/labels'
import { setListDisplay } from '../lib/listDisplay'
import { createSection } from '../lib/sections'
import { click, render, mockFetch, noPublicLinks, spokenText, visibleText, waitFor } from '../ui/test-utils'
import { resetCollapsedGroups } from './collapsedGroups'
import { TaskListView } from './TaskListView'

// The project header asks the server for its public links.
beforeEach(() => mockFetch(noPublicLinks))
afterEach(() => { vi.unstubAllGlobals() })

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  resetCollapsedGroups()
})
afterEach(() => {
  vi.useRealTimers()
  resetCollapsedGroups()
})

const headers = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('[data-group-header]')]

describe('generated groups', () => {
  it('Upcoming shows one shared header per date with a count, no empty groups, and collapses per device', async () => {
    await createTask({ title: 'Dentist', due: { date: '2026-10-15' } })
    await createTask({ title: 'Taxes', due: { date: '2026-10-20' } })
    await createTask({ title: 'Audit', due: { date: '2026-10-20' } })
    const r = await render(<TaskListView route={{ view: 'upcoming' }} />)
    await waitFor(() => r.container.textContent!.includes('Taxes'))
    expect(headers(r.container)).toHaveLength(2)
    expect(headers(r.container).map((h) => visibleText(h.querySelector('[data-group-count]')!))).toEqual(['1', '2'])
    expect(headers(r.container).map((h) => spokenText(h.querySelector('[data-group-count]')!))).toEqual(['1 open task', '2 open tasks'])
    expect(headers(r.container).every((h) => h.querySelector('h2'))).toBe(true)

    await click(headers(r.container)[0].querySelector('[data-group-toggle]')!)
    const dentistRow = (root: ParentNode) => [...root.querySelectorAll('[data-task-id]')].some((e) => e.textContent!.includes('Dentist'))
    await waitFor(() => headers(r.container)[0].getAttribute('data-collapsed') === 'true' && !dentistRow(r.container), 'the group collapsed')
    // A closed day of Upcoming keeps its first titles on its bar (#2203).
    expect(headers(r.container)[0].querySelector('[data-day-summary]')!.textContent).toBe('Dentist')
    expect(r.container.textContent).toContain('Taxes')
    expect(headers(r.container)[0].getAttribute('data-collapsed')).toBe('true')
    expect(JSON.parse(localStorage.getItem('ot.groups.collapsed')!)).toEqual(['upcoming:2026-10-15'])
    await r.unmount()

    // Still collapsed when the view is opened again on this device.
    const again = await render(<TaskListView route={{ view: 'upcoming' }} />)
    await waitFor(() => again.container.textContent!.includes('Taxes'))
    expect(dentistRow(again.container)).toBe(false)
    expect(headers(again.container)[0].getAttribute('data-collapsed')).toBe('true')
    await click(headers(again.container)[0].querySelector('[data-group-toggle]')!)
    await waitFor(() => dentistRow(again.container))
    await again.unmount()
  })

  it('Earlier is quiet (calm-precise-desktop D2): one group line, the dates in the danger tone, nothing else red', async () => {
    await createTask({ title: 'Late', due: { date: '2026-10-10' } })
    await createTask({ title: 'Later still', due: { date: '2026-10-11' } })
    await createTask({ title: 'Older', due: { date: '2026-10-12' } })
    await createTask({ title: 'Now', due: { date: '2026-10-14' } })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => r.container.textContent!.includes('Now'))
    const earlier = headers(r.container).find((h) => h.textContent?.includes('Earlier'))!
    const label = earlier.querySelector('[data-group-label]')!
    expect(label.className).toContain('text-muted')
    expect(label.className).not.toContain('uppercase')
    expect(earlier.className).toContain('border-b')
    expect(earlier.className).not.toContain('bg-raised')
    // The DOM keeps the word's case for assistive technology.
    expect(label.textContent).toBe('Earlier')
    // The count is a plain faint figure apart from the label (calm-precise-desktop D2), never red.
    const count = earlier.querySelector('[data-group-count]')!
    expect(count.className).toContain('text-faint')
    expect(count.className).not.toMatch(/danger|warning/)
    expect(earlier.querySelector('[class*="text-danger"]')).toBeNull()
    const section = r.container.querySelector('[data-group="earlier"]')!
    expect([...section.querySelectorAll('[data-date]')].every((d) => d.className.includes('text-danger'))).toBe(true)
    expect(section.querySelectorAll('[data-date]').length).toBe(3)
    // The two actions are always visible, not revealed on hover.
    const actions = earlier.querySelector('[data-group-actions]')!
    expect(actions.getAttribute('data-group-actions')).toBe('always')
    expect(actions.className).not.toContain('hover-reveal')
    expect(actions.textContent).toContain('Move all to today')
    expect(actions.textContent).toContain('Reschedule…')
    await r.unmount()
  })

  it('a generated group is uppercase and a project the user named keeps its case', async () => {
    const home = await createProject({ name: 'Home chores' })
    const label = await createLabel({ name: 'errand' })
    await createTask({ title: 'Stamps', labels: [label] })
    await createTask({ title: 'Bins', labels: [label], project_id: home })
    const r = await render(<TaskListView route={{ view: 'label', id: label }} />)
    await waitFor(() => r.container.textContent!.includes('Bins'))
    const kinds = Object.fromEntries([...r.container.querySelectorAll('[data-group-label]')].map((l) => [l.textContent, l.getAttribute('data-group-label')]))
    expect(kinds['Home chores']).toBe('named')
    expect(kinds.Inbox).toBe('named')
    const named = r.container.querySelector('[data-group-label="named"]')!
    expect(named.className).not.toContain('uppercase')
    await r.unmount()
  })
})

describe('sections', () => {
  it('hides an empty "No section" and keeps a completed-only section as "n completed" with Show', async () => {
    const home = await createProject({ name: 'Home' })
    const backlog = await createSection(home, 'Backlog')
    const done = await createSection(home, 'Done')
    await createTask({ title: 'Quotes', project_id: home, section_id: backlog })
    const old = await createTask({ title: 'Old', project_id: home, section_id: done })
    await completeTask(old)
    // The section offers them only while the project hides its Completed group (completed-everywhere D2).
    await setListDisplay({ kind: 'project', id: home }, { showCompleted: false })

    const r = await render(<TaskListView route={{ view: 'project', id: home }} />)
    await waitFor(() => r.container.textContent!.includes('Quotes') && headers(r.container).length >= 2)
    expect(r.container.textContent).not.toContain('No section')
    const names = headers(r.container).map((h) => h.querySelector('h2, h3')?.textContent?.replace(/\d+ open tasks?$/, ''))
    expect(names.some((n) => n?.startsWith('Backlog'))).toBe(true)
    const doneHeader = headers(r.container).find((h) => h.textContent?.includes('Done'))!
    expect(doneHeader.querySelector('[data-group-note]')?.textContent).toContain('1 completed')
    expect(r.container.textContent).not.toContain('Old')

    await click(doneHeader.querySelector('[data-reveal-completed]')!)
    await waitFor(() => r.container.querySelector('[data-revealed-completed]') !== null)
    expect(r.container.querySelector('[data-revealed-completed]')?.textContent).toContain('Old')
    expect(doneHeader.querySelector('[data-reveal-completed]')?.textContent).toBe('Hide')
    await r.unmount()
  })
})
