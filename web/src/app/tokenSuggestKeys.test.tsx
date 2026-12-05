// @vitest-environment happy-dom
// The keyboard never lands on "Create project …" by accident (issue #2409): ↑ from the
// first suggestion does not wrap onto it, and narrowing the list does not leave the
// highlight on it. ↓ to the end still reaches it, so creating stays a deliberate choice.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { saveQuickAddSettings } from '../lib/nlp/settings'
import { resetDeviceId } from '../lib/ops'
import { flush, key, render, type, waitFor } from '../ui/test-utils'
import { QuickAdd } from './QuickAdd'

let n = 0
beforeEach(async () => {
  useDatabase(`token-suggest-keys-${Date.now()}-${n++}`)
  resetDeviceId()
  await db.meta.put({ key: 'userId', value: 'u-ana' })
  saveQuickAddSettings({ enabled: true, languages: null })
})

const field = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Add a task"]')!
const highlighted = () => document.querySelector('[data-token-suggestions] [aria-selected="true"]')?.getAttribute('data-suggestion') ?? null
const projects = [{ id: 'p-tax', name: 'Tax' }, { id: 'p-tea', name: 'Tea' }, { id: 'p-tennis', name: 'Tennis' }, { id: 'p-todo', name: 'ToDo' }]

async function open(line: string) {
  await type(field(), line)
  await waitFor(() => !!document.querySelector('[data-token-suggestions="project"]'), 'the projects')
}

describe('project suggestions and the keyboard', () => {
  it('↑ from the first suggestion does not wrap onto Create; Enter picks a project and creates none', async () => {
    const r = await render(<QuickAdd layout="line" placeholder="Add a task" projects={projects} labels={[]} onAdd={vi.fn()} />)
    await open('Plan week #to')
    expect(highlighted()).toBe('p-todo')
    await key(field(), 'ArrowUp')
    expect(highlighted()).toBe('p-todo')
    await key(field(), 'Enter')
    await waitFor(() => field().value.trim() === 'Plan week #ToDo', 'the project written')
    await flush()
    expect(await db.projects.count()).toBe(0)
    await r.unmount()
  })

  it('↓ to the end still reaches Create', async () => {
    const r = await render(<QuickAdd layout="line" placeholder="Add a task" projects={projects} labels={[]} onAdd={vi.fn()} />)
    await open('Plan week #to')
    await key(field(), 'ArrowDown')
    expect(highlighted()).toBe('create')
    await r.unmount()
  })

  it('with only Create on offer nothing is highlighted: Enter adds the task with the token in its title', async () => {
    const onAdd = vi.fn()
    const r = await render(<QuickAdd layout="line" placeholder="Add a task" projects={projects} labels={[]} onAdd={onAdd} />)
    await open('Rake leaves #gardn')
    expect(highlighted()).toBeNull()
    expect(field().getAttribute('aria-activedescendant')).toBeNull()
    await key(field(), 'ArrowDown')
    expect(highlighted()).toBe('create')
    await key(field(), 'ArrowUp')
    expect(highlighted()).toBeNull()
    await key(field(), 'Enter')
    await waitFor(() => onAdd.mock.calls.length > 0, 'the task added')
    expect(onAdd.mock.calls[0][0]).toMatchObject({ title: 'Rake leaves #gardn' })
    expect(onAdd.mock.calls[0][0].project_id).toBeFalsy()
    expect(await db.projects.count()).toBe(0)
    await r.unmount()
  })

  it('narrowing the list moves the highlight back to the first suggestion, not onto Create', async () => {
    const r = await render(<QuickAdd layout="line" placeholder="Add a task" projects={projects} labels={[]} onAdd={vi.fn()} />)
    await open('Plan week #t')
    await key(field(), 'ArrowDown')
    await key(field(), 'ArrowDown')
    expect(highlighted()).toBe('p-tennis')
    await open('Plan week #te')
    expect(highlighted()).toBe('p-tea')
    await r.unmount()
  })
})
