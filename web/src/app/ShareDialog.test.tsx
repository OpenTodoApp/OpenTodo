// @vitest-environment happy-dom
// Including sub-projects in the share dialog (OpenSpec change share-sub-projects,
// task 2.1): the checkbox appears only with sub-projects the user may share, is on
// by default and reachable with the keyboard, the add and the removal send the
// choice, and the dialog says what the server reached and left.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createProject, resetDeviceId } from '../lib/ops'
import { removableSubprojects, shareableSubprojects, subprojectsOf } from '../lib/sharing'
import type { Membership, Project } from '../lib/types'
import { click, render, type, waitFor } from '../ui/test-utils'
import { ShareDialog } from './ShareDialog'

let calls: { method: string; path: string; search: string; body: unknown }[] = []
let home: Project
let ids: Record<string, string> = {}
let answerTree: unknown = undefined
let withAgent = false
const agent = { userId: 'a1', name: 'Chore manager', email: 'agent+a1@agents.invalid', role: 'editor' as const, via: [{ id: 'workspace-access', name: '' }] }
const bob = { userId: 'u2', name: 'Bob', email: 'bob@example.com', role: 'editor' as const, via: [] }
const me = { userId: 'u1', name: 'Me', email: 'me@example.com', role: 'owner' as const, via: [] }

function membership(projectId: string, extra: Partial<Membership> = {}): Membership {
  return { projectId, role: 'owner', ownerId: 'u1', members: [me], ...extra }
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  calls = []
  answerTree = undefined
  withAgent = false
  home = (await db.projects.get(await createProject({ name: 'Home' })))!
  ids = {}
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const u = new URL(url, 'http://x')
    calls.push({ method, path: u.pathname, search: u.search, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    if (u.pathname.endsWith('/public-links')) return new Response(JSON.stringify({ links: [] }), { status: 200 })
    if (u.pathname.endsWith('/agent-access')) return new Response(JSON.stringify({ kept_away: false, inherited_from: null }), { status: 200 })
    if (u.pathname.endsWith('/left-out') && method === 'PUT') return new Response(JSON.stringify({ leftOut: true }), { status: 200 })
    if (u.pathname === `/api/v1/projects/${home.id}/members` && method === 'GET' && withAgent) return new Response(JSON.stringify(membership(home.id, { members: [me, agent] })), { status: 200 })
    if (u.pathname === `/api/v1/projects/${home.id}/members` && method === 'GET') return new Response(JSON.stringify(membership(home.id, { members: [me, bob] })), { status: 200 })
    if (u.pathname === `/api/v1/projects/${home.id}/members` && method === 'POST') {
      return new Response(JSON.stringify({ ...membership(home.id, { members: [me, bob] }), ...(answerTree ? { subprojects: answerTree } : {}) }), { status: 201 })
    }
    if (u.pathname.startsWith(`/api/v1/projects/${home.id}/members/`) && method === 'DELETE') {
      return answerTree ? new Response(JSON.stringify({ subprojects: answerTree }), { status: 200 }) : new Response(null, { status: 204 })
    }
    return new Response('{}', { status: 404 })
  }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** x and y under Home, z under y. */
async function tree() {
  ids.x = await createProject({ name: 'x', parent_id: home.id })
  ids.y = await createProject({ name: 'y', parent_id: home.id })
  ids.z = await createProject({ name: 'z', parent_id: ids.y })
}

const button = (root: ParentNode, text: string) => [...root.querySelectorAll('button')].filter((b) => b.textContent?.trim() === text).pop()
const includeBox = () => document.querySelector<HTMLInputElement>('[data-include-subprojects]')

async function share(address: string) {
  await type(document.querySelector<HTMLInputElement>('input[type="email"]')!, address)
  await click(button(document, 'Share')!)
  await waitFor(() => calls.some((c) => c.method === 'POST'), 'the add')
}

describe('sub-projects in the share dialog', () => {
  it('shows no checkbox for a project without sub-projects, and adds as before', async () => {
    const r = await render(<ShareDialog project={home} userId="u1" cached={membership(home.id)} onClose={() => {}} />)
    await waitFor(() => document.querySelector('input[type="email"]') !== null)
    expect(includeBox()).toBeNull()
    await share('carol@example.com')
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ email: 'carol@example.com', role: 'editor' })
    await r.unmount()
  })

  it('includes every sub-project by default and says what the server reached and left', async () => {
    await tree()
    answerTree = { changed: [{ projectId: ids.y }, { projectId: ids.z }], skipped: [{ projectId: ids.x, reason: 'forbidden' }] }
    const r = await render(<ShareDialog project={home} userId="u1" cached={membership(home.id)} onClose={() => {}} />)
    await waitFor(() => includeBox() !== null, 'the checkbox')
    const box = includeBox()!
    expect(box.checked).toBe(true)
    expect(box.closest('label')!.textContent).toContain('Include sub-projects (3)')
    await share('carol@example.com')
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ email: 'carol@example.com', role: 'editor', subprojects: true })
    await waitFor(() => document.querySelector('[data-subprojects-note]') !== null, 'the note')
    const note = document.querySelector('[data-subprojects-note]')!.textContent
    expect(note).toContain('Shared with “Home” and 2 sub-projects.')
    expect(note).toContain('Sub-projects: y and z')
    expect(note).toContain('Left unchanged: x')
    await r.unmount()
  })

  it('is reachable with the keyboard and, unchecked, shares Home alone', async () => {
    await tree()
    const r = await render(<ShareDialog project={home} userId="u1" cached={membership(home.id)} onClose={() => {}} />)
    await waitFor(() => includeBox() !== null, 'the checkbox')
    const box = includeBox()!
    expect(box.disabled).toBe(false)
    expect(box.tabIndex).toBe(0)
    box.focus()
    expect(document.activeElement).toBe(box)
    await click(box)
    expect(box.checked).toBe(false)
    await share('carol@example.com')
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ email: 'carol@example.com', role: 'editor' })
    expect(document.querySelector('[data-subprojects-note]')).toBeNull()
    await r.unmount()
  })

  it('counts only the sub-projects where the role may be given', async () => {
    await tree()
    // A viewer of x and an admin of y may not share x, nor give admin on y.
    await db.memberships.bulkPut([membership(ids.x, { role: 'viewer', ownerId: 'u9' }), membership(ids.y, { role: 'admin', ownerId: 'u9' })])
    const r = await render(<ShareDialog project={home} userId="u1" cached={membership(home.id)} onClose={() => {}} />)
    await waitFor(() => includeBox() !== null, 'the checkbox')
    expect(includeBox()!.closest('label')!.textContent).toContain('Include sub-projects (2)')
    const roleSelect = document.querySelector<HTMLSelectElement>('select[aria-label="Role"]')!
    roleSelect.value = 'admin'
    roleSelect.dispatchEvent(new Event('change', { bubbles: true }))
    await waitFor(() => includeBox()?.closest('label')?.textContent?.includes('(1)') === true, 'the admin count')
    await r.unmount()
  })

  it('asks before removing someone who is on sub-projects, and sends the choice', async () => {
    await tree()
    // y is shared with me as a viewer: once the cached memberships are read, the add counts 2.
    await db.memberships.bulkPut([membership(ids.x, { members: [me, bob] }), membership(ids.y, { role: 'viewer', ownerId: 'u9' }), membership(ids.z, { members: [me, bob] })])
    answerTree = { changed: [{ projectId: ids.x }, { projectId: ids.z }], skipped: [] }
    const r = await render(<ShareDialog project={home} userId="u1" cached={membership(home.id, { members: [me, bob] })} onClose={() => {}} />)
    await waitFor(() => document.querySelector('[aria-label="Remove Bob"]') !== null && includeBox()?.closest('label')?.textContent?.includes('(2)') === true, 'the member row and memberships')
    await click(document.querySelector('[aria-label="Remove Bob"]')!)
    await waitFor(() => document.querySelector('[data-remove-subprojects]') !== null, 'the confirmation')
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    const box = document.querySelector<HTMLInputElement>('[data-remove-subprojects]')!
    expect(box.checked).toBe(true)
    expect(box.closest('label')!.textContent).toContain('Also remove from sub-projects (2)')
    await click(button(document.querySelector('[role="alertdialog"]')!, 'Remove')!)
    await waitFor(() => calls.some((c) => c.method === 'DELETE'), 'the removal')
    expect(calls.find((c) => c.method === 'DELETE')!.search).toBe('?subprojects=true')
    await waitFor(() => document.querySelector('[data-subprojects-note]')?.textContent?.includes('Removed from “Home” and 2 sub-projects.') === true, 'the note')

    // Unchecked, only Home.
    calls = []
    answerTree = undefined
    await click(document.querySelector('[aria-label="Remove Bob"]')!)
    await waitFor(() => document.querySelector('[data-remove-subprojects]') !== null, 'the confirmation')
    await click(document.querySelector('[data-remove-subprojects]')!)
    await click(button(document.querySelector('[role="alertdialog"]')!, 'Remove')!)
    await waitFor(() => calls.some((c) => c.method === 'DELETE'), 'the removal')
    expect(calls.find((c) => c.method === 'DELETE')!.search).toBe('')
    await r.unmount()
  })

  it('removes at once when the person is on no sub-project', async () => {
    await tree()
    const r = await render(<ShareDialog project={home} userId="u1" cached={membership(home.id, { members: [me, bob] })} onClose={() => {}} />)
    await waitFor(() => document.querySelector('[aria-label="Remove Bob"]') !== null, 'the member row')
    await click(document.querySelector('[aria-label="Remove Bob"]')!)
    await waitFor(() => calls.some((c) => c.method === 'DELETE'), 'the removal')
    expect(document.querySelector('[data-remove-subprojects]')).toBeNull()
    expect(calls.find((c) => c.method === 'DELETE')!.search).toBe('')
    await r.unmount()
  })
})

describe('the sub-project rule on the device', () => {
  const p = (id: string, parent_id: string | null) => ({ id, parent_id })

  it('walks every depth and stops on cycles', () => {
    const projects = [p('home', 'c'), p('a', 'home'), p('b', 'a'), p('c', 'b'), p('self', 'self'), p('other', null)]
    expect(subprojectsOf('home', projects)).toEqual(['a', 'b', 'c'])
    expect(subprojectsOf('self', projects)).toEqual([])
    expect(subprojectsOf('other', projects)).toEqual([])
  })

  it('keeps sub-projects the user may share with the role, and those the person may be removed from', () => {
    const projects = [p('a', 'home'), p('b', 'home'), p('c', 'b')]
    const m = new Map<string, Membership>([
      ['a', { projectId: 'a', role: 'viewer', ownerId: 'o', members: [] }],
      ['b', { projectId: 'b', role: 'admin', ownerId: 'o', members: [{ ...bob, role: 'admin' }] }],
      ['c', { projectId: 'c', role: 'admin', ownerId: 'o', members: [bob] }],
    ])
    expect(shareableSubprojects('home', 'editor', projects, m)).toEqual(['b', 'c'])
    expect(shareableSubprojects('home', 'admin', projects, m)).toEqual([])
    expect(removableSubprojects('home', 'u2', projects, m)).toEqual(['c'])
  })
})

describe('an agent with workspace access in the share dialog', () => {
  it('shows where it comes from and leaves it out instead of removing it', async () => {
    withAgent = true
    const r = await render(<ShareDialog project={home} userId="u1" cached={membership(home.id, { members: [me, agent] })} onClose={() => {}} />)
    await waitFor(() => document.querySelector('[data-leave-out-agent]') !== null, 'the agent row')
    expect(document.body.textContent).toContain('workspace access')
    expect(document.querySelector('[aria-label="Remove Chore manager"]')).toBeNull()
    expect(document.querySelector('[aria-label="Make owner: Chore manager"]')).toBeNull()
    await click(document.querySelector('[data-leave-out-agent]')!)
    await waitFor(() => calls.some((c) => c.path.endsWith('/left-out')), 'the leave out')
    const put = calls.find((c) => c.path.endsWith('/left-out'))!
    expect(put.path).toBe(`/api/v1/projects/${home.id}/agents/a1/left-out`)
    expect(put.body).toEqual({ leftOut: true })
    await r.unmount()
  })
})
