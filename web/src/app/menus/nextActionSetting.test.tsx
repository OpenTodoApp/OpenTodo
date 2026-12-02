// @vitest-environment happy-dom
// "Needs a next action" in the project menu and the command palette (OpenSpec change
// loop-next-structure, task 1.5): owner and admins only, hidden under Simple lists
// while on, one op with Undo.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { createProject, resetDeviceId } from '../../lib/ops'
import type { Project, User } from '../../lib/types'
import { undoBatch } from '../../lib/undo'
import { render, waitFor } from '../../ui/test-utils'
import { projectMenuGroups } from '../ProjectHeader'
import { commands, type PaletteContext } from '../palette/registry'
import { ActionMenu } from '../../ui'
import { undoEntry } from '../../test/undoEntry'

let n = 0
beforeEach(() => {
  useDatabase(`next-action-setting-${Date.now()}-${n++}`)
  resetDeviceId()
  document.body.innerHTML = ''
})

const project = (extra: Partial<Project> = {}) => ({ id: 'p1', name: 'Family', color: '#000', position: 0, archived: false, parent_id: null, created_at: 0, deleted_at: null, _clock: {}, ...extra }) as Project
type Role = 'owner' | 'admin' | 'editor' | 'viewer'
const groupsFor = (p: Project, role: Role, mode: 'lists' | 'companion' | 'first') =>
  projectMenuGroups(p, { role, shared: role !== 'owner', targets: [], subCount: 0, openTasks: 0, mode }, { rename: () => {} })
const item = (p: Project, role: Role, mode: 'lists' | 'companion' | 'first') => groupsFor(p, role, mode).flatMap((g) => g.items).find((i) => i.id === 'needs-next-action')

describe('"Needs a next action" in the project menu', () => {
  it('is a check item for the owner and admins, checked while the project needs one', () => {
    const on = item(project(), 'owner', 'companion')
    expect(on?.kind === 'check' && on.checked).toBe(true)
    const off = item(project({ no_next_action: true }), 'admin', 'first')
    expect(off?.kind === 'check' && off.checked).toBe(false)
    expect(item(project(), 'editor', 'companion')).toBeUndefined()
    expect(item(project(), 'viewer', 'companion')).toBeUndefined()
  })

  it('Simple lists: only while it is off, so it can be turned back', () => {
    expect(item(project(), 'owner', 'lists')).toBeUndefined()
    expect(item(project({ no_next_action: true }), 'owner', 'lists')).toBeDefined()
  })

  it('unchecking writes one op, and Undo puts it back', async () => {
    const id = await createProject({ name: 'Family' })
    const row = (await db.projects.get(id))!
    const r = await render(<ActionMenu label="Project menu" groups={groupsFor(row, 'owner', 'companion')} open onOpenChange={() => {}} />)
    const find = () => [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((m) => m.textContent?.startsWith('Needs a next action'))
    await waitFor(() => !!find())
    const before = await db.outbox.count()
    await act(async () => { find()!.click() })
    await waitFor(async () => (await db.projects.get(id))?.no_next_action === true)
    expect(await db.outbox.count()).toBe(before + 1)
    await undoBatch((await undoEntry((e) => e.inverse.some((i) => i.entityId === id))).id)
    expect((await db.projects.get(id))?.no_next_action).toBe(false)
    await r.unmount()
  })
})

describe('command palette', () => {
  const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
  const base = { route: { view: 'project', id: 'p1' }, user, today: '2026-10-30', list: null, filterQuery: null, query: '', vimEnabled: false, showShortcuts: () => {}, focusQuickAdd: () => false } as unknown as PaletteContext
  const ctxFor = (p: Project, role: 'owner' | 'editor'): PaletteContext => ({ ...base, project: { row: p, role, shared: role !== 'owner', targets: [], subCount: 0, openTasks: 0 } })

  it('offers the opposite of the stored setting to the owner, nothing to an editor', () => {
    expect(commands(ctxFor(project(), 'owner')).some((c) => c.id === 'project:no-next-action')).toBe(true)
    expect(commands(ctxFor(project({ no_next_action: true }), 'owner')).some((c) => c.id === 'project:needs-next-action')).toBe(true)
    expect(commands(ctxFor(project(), 'editor')).some((c) => c.id.includes('next-action'))).toBe(false)
  })
})
