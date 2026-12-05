// @vitest-environment happy-dom
// "Billable tasks" in the project menu (OpenSpec change billable-tasks, design D7):
// owner and admins, while Billing is on or the project is already billable; one op.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { createProject, resetDeviceId } from '../../lib/ops'
import type { Project } from '../../lib/types'
import { render, waitFor } from '../../ui/test-utils'
import { projectMenuGroups } from '../ProjectHeader'
import { ActionMenu } from '../../ui'

let n = 0
beforeEach(() => {
  useDatabase(`billable-project-${Date.now()}-${n++}`)
  resetDeviceId()
  document.body.innerHTML = ''
})

const project = (extra: Partial<Project> = {}) => ({ id: 'p1', name: 'Client A', color: '#000', position: 0, archived: false, parent_id: null, created_at: 0, deleted_at: null, _clock: {}, ...extra }) as Project
type Role = 'owner' | 'admin' | 'editor' | 'viewer'
const groupsFor = (p: Project, role: Role, billing: boolean) =>
  projectMenuGroups(p, { role, shared: role !== 'owner', targets: [], subCount: 0, openTasks: 0, billing }, { rename: () => {} })
const item = (p: Project, role: Role, billing: boolean) => groupsFor(p, role, billing).flatMap((g) => g.items).find((i) => i.id === 'billable')

describe('"Billable tasks" in the project menu', () => {
  it('a check item for the owner and admins while Billing is on', () => {
    const on = item(project({ billable: true }), 'owner', true)
    expect(on?.kind === 'check' && on.checked).toBe(true)
    const off = item(project(), 'admin', true)
    expect(off?.kind === 'check' && off.checked).toBe(false)
    expect(item(project(), 'editor', true)).toBeUndefined()
    expect(item(project(), 'viewer', true)).toBeUndefined()
  })

  it('with Billing off, only on a project that is already billable', () => {
    expect(item(project(), 'owner', false)).toBeUndefined()
    expect(item(project({ billable: true }), 'owner', false)).toBeDefined()
  })

  it('checking writes one op on the project', async () => {
    const id = await createProject({ name: 'Client A' })
    const row = (await db.projects.get(id))!
    const r = await render(<ActionMenu label="Project menu" groups={groupsFor(row, 'owner', true)} open onOpenChange={() => {}} />)
    const find = () => [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((m) => m.textContent?.startsWith('Billable tasks'))
    await waitFor(() => !!find())
    const before = await db.outbox.count()
    await act(async () => { find()!.click() })
    await waitFor(async () => (await db.projects.get(id))?.billable === true)
    expect(await db.outbox.count()).toBe(before + 1)
    await r.unmount()
  })
})
