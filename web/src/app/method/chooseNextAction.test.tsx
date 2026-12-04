// @vitest-environment happy-dom
// Choosing an open task as a project's next action (OpenSpec change choose-next-action,
// #1950): the next-action field of the weekly review's project walk filters the project's
// open tasks; ↓ and Enter choose one, Enter alone still adds. (Loop home → Place left in fewer-destinations D4.)
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { createProject, createTask, parkTask, resetDeviceId, updateProject, updateTask } from '../../lib/ops'
import { createSection } from '../../lib/sections'
import { bulkToast, hideBulkToast } from '../bulk/toastStore'
import { QuickAdd } from '../QuickAdd'
import type { User } from '../../lib/types'
import { click, key, render, type, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { navigate } from '../router'
import { Shell } from '../Shell'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', createdAt: 0 } as User
const NOW = new Date(2026, 9, 14, 8, 0)

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  history.replaceState(null, '', '/')
})
afterEach(() => {
  hideBulkToast()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const options = () => [...document.querySelectorAll('[data-ticked-suggestions="next"] [role="option"] [data-suggestion-title]')].map((o) => o.textContent)
const hints = () => [...document.querySelectorAll('[data-ticked-suggestions="next"] [role="option"]')].map((o) => o.querySelector('[data-suggestion-hint]')?.textContent ?? null)
const submit = (field: HTMLInputElement | HTMLTextAreaElement) => act(async () => { field.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })

describe('Project walk: choosing an open task as the next action', () => {
  async function garage(setup?: (ids: { pid: string; brackets: string }) => Promise<void>) {
    const pid = await createProject({ name: 'Garage' })
    const measure = await createTask({ title: 'Measure wall', project_id: pid })
    const brackets = await createTask({ title: 'Buy shelf brackets', project_id: pid })
    if (setup) await setup({ pid, brackets })
    else await parkTask(brackets)
    navigate({ view: 'inbox' }, { replace: true })
    navigate({ view: 'review', step: 'projects' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => q('[data-walk-next]')?.textContent === 'Measure wall', 'the card')
    await click(q('[data-walk-action="add"]')!)
    await waitFor(() => !!q('[role="dialog"] textarea'), 'quick add')
    const input = q<HTMLTextAreaElement>('[role="dialog"] textarea')!
    await act(async () => { input.focus() })
    return { r, input, pid, measure, brackets }
  }

  it('lists the open tasks but the current next action, and choosing one makes it the next action on the card', async () => {
    const { r, input, pid, measure, brackets } = await garage()
    await key(input, 'ArrowDown')
    expect(options()).toEqual(['Buy shelf brackets'])
    await type(input, 'shelf')
    await waitFor(() => options().length === 1, 'the match')
    await key(input, 'ArrowDown')
    await key(input, 'Enter')
    await waitFor(() => q('[data-walk-next]')?.textContent === 'Buy shelf brackets', 'the chosen next action')
    expect(q('[role="dialog"]')).toBeNull()
    const [chosen, before] = [(await db.tasks.get(brackets))!, (await db.tasks.get(measure))!]
    expect(chosen.start).toBeNull()
    expect(chosen.position).toBeLessThan(before.position)
    expect(await db.tasks.where('project_id').equals(pid).count()).toBe(2)
    await waitFor(() => bulkToast()?.label === 'Next action for Garage', 'the toast')
    await r.unmount()
  })

  it('a task in a section moves just above the next action, into its section, and the row says so', async () => {
    const { r, input, brackets, measure } = await garage(async ({ pid, brackets }) => {
      const section = await createSection(pid, 'Shopping')
      await updateTask(brackets, { section_id: section })
    })
    await key(input, 'ArrowDown')
    expect(options()).toEqual(['Buy shelf brackets'])
    expect(hints()).toEqual(['No section'])
    await key(input, 'ArrowDown')
    await key(input, 'Enter')
    await waitFor(() => q('[data-walk-next]')?.textContent === 'Buy shelf brackets', 'the chosen next action')
    const chosen = (await db.tasks.get(brackets))!
    expect(chosen.section_id).toBeNull()
    expect(chosen.position).toBeLessThan((await db.tasks.get(measure))!.position)
    await r.unmount()
  })

  it('a later start is cleared, and the row says when it would have started', async () => {
    const { r, input, brackets } = await garage(async ({ brackets }) => { await updateTask(brackets, { start: '2026-12-01' }) })
    await key(input, 'ArrowDown')
    expect(options()).toEqual(['Buy shelf brackets'])
    expect(hints()[0]).toMatch(/^Starts /)
    await key(input, 'ArrowDown')
    await key(input, 'Enter')
    await waitFor(() => q('[data-walk-next]')?.textContent === 'Buy shelf brackets', 'the chosen next action')
    expect((await db.tasks.get(brackets))!.start).toBeNull()
    await r.unmount()
  })

  it('in a sequential project, a task waiting in sequence becomes the next action', async () => {
    const { r, input } = await garage(async ({ pid }) => { await updateProject(pid, { flow_mode: 'sequential' }) })
    await key(input, 'ArrowDown')
    expect(options()).toEqual(['Buy shelf brackets'])
    expect(hints()).toEqual([null])
    await key(input, 'ArrowDown')
    await key(input, 'Enter')
    await waitFor(() => q('[data-walk-next]')?.textContent === 'Buy shelf brackets', 'the chosen next action')
    await r.unmount()
  })

  it('typing new text and Enter still creates a task', async () => {
    const { r, input, pid, brackets } = await garage()
    await type(input, 'Sweep the floor')
    await waitFor(() => options().length === 0, 'no match')
    await submit(input)
    await waitFor(() => !q('[role="dialog"]'), 'the dialog closes')
    const titles = (await db.tasks.where('project_id').equals(pid).toArray()).map((t) => t.title).sort()
    expect(titles).toEqual(['Buy shelf brackets', 'Measure wall', 'Sweep the floor'])
    expect((await db.tasks.get(brackets))!.start).toBe('someday')
    await r.unmount()
  })
})

describe('quick add without choices', () => {
  it('a prefilled, focused line opens no token list on mount (the palette and the sheet)', async () => {
    const r = await render(<QuickAdd placeholder="Add" autoFocus initialValue="Call #Gar" projects={[{ id: 'p', name: 'Garage' }]} onAdd={() => {}} />)
    await waitFor(() => !!q('textarea'), 'the field')
    expect(q('textarea')!.getAttribute('aria-expanded')).toBe('false')
    expect(q('[data-token-suggestions]')).toBeNull()
    await r.unmount()
  })
})
