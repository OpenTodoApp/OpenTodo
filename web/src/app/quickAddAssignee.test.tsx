// @vitest-environment happy-dom
// Quick add's `&name` (OpenSpec change quick-add-assignee): `&` lists the members of the
// list's shared project, picking one shows a chip with their name and the task is
// handed to them; a member of a project the field does not offer never matches.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../lib/db'
import { flush, render, type, waitFor } from '../ui/test-utils'
import { QuickAdd } from './QuickAdd'

const projects = [{ id: 'p-flat', name: 'Flat' }, { id: 'p-home', name: 'Home' }]
const member = (userId: string, name: string, email: string) => ({ userId, name, email, role: 'editor' as const })

beforeEach(async () => {
  localStorage.clear()
  await db.delete()
  await db.open()
  await db.memberships.put({ projectId: 'p-flat', role: 'owner', ownerId: 'u-me', members: [member('u-me', 'Alex Kim', 'alex@example.com'), member('u-van', 'Vanessa Rossi', 'vanessa@example.com')] })
  // Another workspace's shared project: not among the field's projects.
  await db.memberships.put({ projectId: 'p-other', role: 'editor', ownerId: 'u-x', members: [member('u-x', 'Xavier Stone', 'x@example.com')] })
})

async function typeAtEnd(input: HTMLTextAreaElement, text: string) {
  await type(input, text)
  await act(async () => { input.setSelectionRange(text.length, text.length); input.dispatchEvent(new Event('select', { bubbles: true })) })
  await flush()
}
const key = (input: HTMLTextAreaElement, k: string) => act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })) })
const options = () => [...document.querySelectorAll('[role="listbox"] [role="option"]')].map((o) => o.textContent ?? '')

describe('& in quick add', () => {
  it('lists the project’s members, inserts the picked one and assigns the task', async () => {
    const added: Record<string, unknown>[] = []
    const r = await render(<QuickAdd placeholder="Add a task" projects={projects} projectId="p-flat" onAdd={async (i) => { added.push(i as never) }} />)
    const input = r.container.querySelector('textarea')!
    await waitFor(async () => (await db.memberships.count()) === 2, 'memberships')
    await typeAtEnd(input, 'Take out the bins &va')
    await waitFor(() => options().length === 1, 'the member list')
    expect(options()[0]).toContain('Vanessa Rossi')
    await key(input, 'Enter')
    await waitFor(() => !!r.container.querySelector('[data-chip="assignee"]'), 'the assignee chip')
    expect(input.value).toBe('Take out the bins &Vanessa ')
    expect(r.container.querySelector('[data-chip="assignee"]')!.textContent).toContain('Vanessa Rossi')
    await act(async () => { r.container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(() => added.length === 1, 'the add')
    expect(added[0]).toMatchObject({ title: 'Take out the bins', assignee_id: 'u-van' })
    await r.unmount()
  })

  it('never matches someone from a project the field does not offer, and lists no one in a personal project', async () => {
    const added: Record<string, unknown>[] = []
    const r = await render(<QuickAdd placeholder="Add a task" projects={projects} projectId="p-home" onAdd={async (i) => { added.push(i as never) }} />)
    const input = r.container.querySelector('textarea')!
    await typeAtEnd(input, 'Call &xavier')
    expect(options()).toEqual([])
    expect(r.container.querySelector('[data-chip="assignee"]')).toBeNull()
    await act(async () => { r.container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(() => added.length === 1, 'the add')
    expect(added[0]).toEqual({ title: 'Call &xavier' })
    await r.unmount()
  })
})
