// @vitest-environment happy-dom
// Project member management (project-member-management): the member list is
// multi-select, bulk Remove and bulk Change role call the existing member
// routes per person and refresh the list at once.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createProject, resetDeviceId } from '../lib/ops'
import type { Membership, Project, ProjectMember } from '../lib/types'
import { click, render, waitFor } from '../ui/test-utils'
import { ShareDialog } from './ShareDialog'

let home: Project
let members: ProjectMember[] = []
let calls: { method: string; path: string; body: unknown }[] = []
const me: ProjectMember = { userId: 'u1', name: 'Me', email: 'me@example.com', role: 'owner', via: [] }
const bob: ProjectMember = { userId: 'u2', name: 'Bob', email: 'bob@example.com', role: 'editor', via: [] }
const carol: ProjectMember = { userId: 'u3', name: 'Carol', email: 'carol@example.com', role: 'viewer', via: [] }

function view(): Membership {
  return { projectId: home.id, role: 'owner', ownerId: 'u1', members: members.map((m) => ({ ...m })) }
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  calls = []
  members = [me, bob, carol]
  home = (await db.projects.get(await createProject({ name: 'Home' })))!
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const u = new URL(url, 'http://x')
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    calls.push({ method, path: u.pathname, body })
    if (u.pathname.endsWith('/public-links')) return new Response(JSON.stringify({ links: [] }), { status: 200 })
    if (u.pathname.endsWith('/agent-access')) return new Response(JSON.stringify({ kept_away: false, inherited_from: null }), { status: 200 })
    if (u.pathname === `/api/v1/projects/${home.id}/members` && method === 'GET') return new Response(JSON.stringify(view()), { status: 200 })
    if (u.pathname.startsWith(`/api/v1/projects/${home.id}/members/`)) {
      const id = u.pathname.split('/').pop()!
      if (method === 'PATCH') {
        const m = members.find((x) => x.userId === id)
        if (m) m.role = body.role
        return new Response(JSON.stringify(view()), { status: 200 })
      }
      if (method === 'DELETE') {
        members = members.filter((x) => x.userId !== id)
        return new Response(null, { status: 204 })
      }
    }
    return new Response('{}', { status: 404 })
  }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('bulk project member management', () => {
  it('selects several members and removes them in one action, refreshing the list', async () => {
    const r = await render(<ShareDialog project={home} userId="u1" cached={view()} onClose={() => {}} />)
    await waitFor(() => document.querySelector('[data-member-select="u2"]') !== null, 'member checkboxes')
    await click(document.querySelector<HTMLInputElement>('[data-member-select="u2"]')!)
    await click(document.querySelector<HTMLInputElement>('[data-member-select="u3"]')!)
    await waitFor(() => document.querySelector('[data-member-bulk]') !== null, 'bulk bar')
    expect(document.querySelector('[data-selected-count]')!.textContent).toBe('2 selected')
    await click(document.querySelector<HTMLButtonElement>('[data-member-bulk-remove]')!)
    await waitFor(() => calls.filter((c) => c.method === 'DELETE').length === 2, 'two removals')
    await waitFor(() => document.querySelector('[data-member-select="u2"]') === null && document.querySelector('[data-member-select="u3"]') === null, 'list refreshed')
    expect(document.querySelector('[aria-label="Members"]')!.textContent).not.toContain('Bob')
    await r.unmount()
  })

  it('selects several members and changes their role in one action', async () => {
    const r = await render(<ShareDialog project={home} userId="u1" cached={view()} onClose={() => {}} />)
    await waitFor(() => document.querySelector('[data-member-select="u2"]') !== null, 'member checkboxes')
    await click(document.querySelector<HTMLInputElement>('[data-member-select-all]')!)
    await waitFor(() => document.querySelector('[data-member-bulk]') !== null, 'bulk bar')
    expect(document.querySelector('[data-selected-count]')!.textContent).toBe('2 selected')
    const sel = document.querySelector<HTMLSelectElement>('[data-member-bulk-role]')!
    sel.value = 'viewer'
    sel.dispatchEvent(new Event('change', { bubbles: true }))
    await waitFor(() => !document.querySelector<HTMLButtonElement>('[data-member-bulk-role-apply]')!.disabled, 'apply enabled')
    await click(document.querySelector<HTMLButtonElement>('[data-member-bulk-role-apply]')!)
    await waitFor(() => calls.filter((c) => c.method === 'PATCH').length === 2, 'two role changes')
    expect(calls.filter((c) => c.method === 'PATCH').map((c) => c.body)).toEqual([{ role: 'viewer' }, { role: 'viewer' }])
    await waitFor(() => document.querySelector<HTMLSelectElement>('[aria-label="Role of Bob"]')?.value === 'viewer', 'list refreshed')
    expect(document.querySelector<HTMLSelectElement>('[aria-label="Role of Carol"]')?.value).toBe('viewer')
    await r.unmount()
  })
})
