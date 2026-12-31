// @vitest-environment happy-dom
// "Show in Anytime" in the project menu and the command palette (OpenSpec change
// keep-project-out-of-anytime, task 2.3): owner and admins, in every mode, one op with
// Undo, and disabled in a sub-project that follows a project above it.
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
  useDatabase(`anytime-setting-${Date.now()}-${n++}`)
  resetDeviceId()
  document.body.innerHTML = ''
})

const project = (extra: Partial<Project> = {}) => ({ id: 'p1', name: 'Shopping', color: '#000', position: 0, archived: false, parent_id: null, created_at: 0, deleted_at: null, _clock: {}, ...extra }) as Project
type Role = 'owner' | 'admin' | 'editor' | 'viewer'
const groupsFor = (p: Project, role: Role, anytimeDecidedBy?: Project) =>
  projectMenuGroups(p, { role, shared: role !== 'owner', targets: [], subCount: 0, openTasks: 0, mode: 'lists', anytimeDecidedBy }, { rename: () => {} })
const item = (p: Project, role: Role, by?: Project) => groupsFor(p, role, by).flatMap((g) => g.items).find((i) => i.id === 'show-in-anytime')

describe('"Show in Anytime" in the project menu', () => {
  it('is a check item for the owner and admins, checked while Anytime shows the project', () => {
    expect(item(project(), 'owner')).toMatchObject({ kind: 'check', checked: true })
    expect(item(project({ out_of_anytime: true }), 'admin')).toMatchObject({ kind: 'check', checked: false })
    expect(item(project(), 'editor')).toBeUndefined()
    expect(item(project(), 'viewer')).toBeUndefined()
  })

  it('a sub-project that follows: unchecked, disabled, naming the project that decides', () => {
    expect(item(project({ id: 'p2', name: 'Bakery', parent_id: 'p1' }), 'owner', project({ out_of_anytime: true })))
      .toMatchObject({ checked: false, disabled: true, reason: 'Shopping is kept out of Anytime' })
  })

  it('unchecking writes one op, and Undo puts it back', async () => {
    const id = await createProject({ name: 'Shopping' })
    const row = (await db.projects.get(id))!
    const r = await render(<ActionMenu label="Project menu" groups={groupsFor(row, 'owner')} open onOpenChange={() => {}} />)
    const find = () => [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((m) => m.textContent?.startsWith('Show in Anytime'))
    await waitFor(() => !!find())
    const before = await db.outbox.count()
    await act(async () => { find()!.click() })
    await waitFor(async () => (await db.projects.get(id))?.out_of_anytime === true)
    expect(await db.outbox.count()).toBe(before + 1)
    await undoBatch((await undoEntry((e) => e.inverse.some((i) => i.entityId === id))).id)
    expect((await db.projects.get(id))?.out_of_anytime).toBe(false)
    await r.unmount()
  })
})

describe('command palette', () => {
  const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
  const base = { route: { view: 'project', id: 'p1' }, user, today: '2026-10-30', list: null, filterQuery: null, query: '', vimEnabled: false, showShortcuts: () => {}, focusQuickAdd: () => false } as unknown as PaletteContext
  const offered = (role: 'owner' | 'editor', anytimeDecidedBy?: Project) =>
    commands({ ...base, project: { row: project(), role, shared: role !== 'owner', targets: [], subCount: 0, openTasks: 0, anytimeDecidedBy } }).some((c) => c.id === 'project:show-in-anytime')

  it('offers it to the owner, not to an editor nor where a project above decides', () => {
    expect([offered('owner'), offered('editor'), offered('owner', project({ id: 'p0', out_of_anytime: true }))]).toEqual([true, false, false])
  })
})
