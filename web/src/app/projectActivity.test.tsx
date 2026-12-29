// @vitest-environment happy-dom
// A project's Activity names the task of each entry as it was then
// (OpenSpec change activity-title-then).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { applyOps, resetDeviceId } from '../lib/ops'
import { setCurrentUserId } from '../lib/sharing'
import type { Op, Project } from '../lib/types'
import { render, waitFor } from '../ui/test-utils'
import { ProjectActivity } from './ProjectActivity'

let n = 0
let seq = 0
beforeEach(async () => {
  useDatabase(`project-activity-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('alice')
  vi.stubGlobal('navigator', { ...navigator, onLine: false })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const op = (entity: Op['entity'], entityId: string, field: string, value: unknown, ts: number): Op =>
  ({ id: `o-${seq++}`, entity, entityId, field, value, ts, device: 'd', actor: 'bob' })

describe('project activity titles', () => {
  it('three renames show three titles', async () => {
    const now = Date.now()
    await applyOps([
      op('project', 'garden', 'name', 'Garden', now - 90_000),
      op('task', 'fence', 'title', 'Title 1', now - 60_000), op('task', 'fence', 'project_id', 'garden', now - 60_000),
      op('task', 'fence', 'created_at', now - 60_000, now - 60_000),
    ])
    await applyOps([op('task', 'fence', 'title', 'Title 2', now - 40_000)])
    await applyOps([op('task', 'fence', 'title', 'Title 3', now - 20_000)])
    const project = (await db.projects.get('garden')) as Project
    const r = await render(<ProjectActivity project={project} />)
    const lines = () => [...document.querySelectorAll('[data-project-activity] li')].map((li) => li.textContent ?? '')
    await waitFor(() => lines().filter((s) => s.includes('Title')).length === 3, 'the task entries')
    expect(lines().filter((s) => s.includes('Title')).map((s) => s.match(/Title \d/g))).toEqual([['Title 3'], ['Title 2'], ['Title 1']])
    await r.unmount()
  })
})
