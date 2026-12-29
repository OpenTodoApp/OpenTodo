// @vitest-environment happy-dom
// "Notify me of changes" in the project menu (OpenSpec change shared-list-alerts, D1):
// every member of a shared project, never a project only its owner has; one personal op.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { resetDeviceId } from '../../lib/ops'
import type { Project } from '../../lib/types'
import { render, waitFor } from '../../ui/test-utils'
import { projectMenuGroups } from '../ProjectHeader'
import { ActionMenu } from '../../ui'

let n = 0
beforeEach(() => {
  useDatabase(`notify-changes-${Date.now()}-${n++}`)
  resetDeviceId()
  document.body.innerHTML = ''
})

const project = { id: 'p1', name: 'Groceries', color: '#000', position: 0, archived: false, parent_id: null, created_at: 0, deleted_at: null, _clock: {} } as Project
type Role = 'owner' | 'admin' | 'editor' | 'viewer'
const groupsFor = (role: Role, shared: boolean, notifyChanges?: boolean) =>
  projectMenuGroups(project, { role, shared, notifyChanges, targets: [], subCount: 0, openTasks: 0 }, { rename: () => {} })
const item = (role: Role, shared: boolean, on?: boolean) => groupsFor(role, shared, on).flatMap((g) => g.items).find((i) => i.id === 'notify-changes')

describe('"Notify me of changes" in the project menu', () => {
  it('a check item for every role of a shared project, off until turned on', () => {
    for (const role of ['owner', 'admin', 'editor', 'viewer'] as const) {
      const off = item(role, true)
      expect(off?.kind === 'check' && !off.checked).toBe(true)
    }
    const on = item('viewer', true, true)
    expect(on?.kind === 'check' && on.checked).toBe(true)
    expect(item('owner', false)).toBeUndefined()
  })

  it('checking writes notify_changes on the personal prefs row', async () => {
    const r = await render(<ActionMenu label="Project menu" groups={groupsFor('editor', true)} open onOpenChange={() => {}} />)
    const find = () => [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((m) => m.textContent?.startsWith('Notify me of changes'))
    await waitFor(() => !!find())
    await act(async () => { find()!.click() })
    await waitFor(async () => (await db.prefs.get('p1'))?.notify_changes === true)
    const ops = await db.outbox.toArray()
    expect(ops.map((o) => [o.entity, o.entityId, o.field])).toEqual([['project_prefs', 'p1', 'notify_changes']])
    await r.unmount()
  })
})
