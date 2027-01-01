// @vitest-environment happy-dom
// A project's Activity names each task as it was called at the time (OpenSpec
// change activity-title-then): from this device's title ops, offline too, and
// from an older page the server sends; a page without the field keeps the
// current title.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../lib/api'
import { db, useDatabase } from '../lib/db'
import { applyOps, resetDeviceId } from '../lib/ops'
import { setCurrentUserId } from '../lib/sharing'
import type { Op } from '../lib/types'
import { click, render, waitFor } from '../ui/test-utils'
import { ProjectActivity } from './ProjectActivity'

let n = 0
let seq = 0
beforeEach(async () => {
  useDatabase(`project-activity-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('alice')
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const op = (entityId: string, field: string, value: unknown, ts: number, entity: Op['entity'] = 'task'): Op =>
  ({ id: `o-${seq++}`, entity, entityId, field, value, ts, device: 'd', actor: 'bob' })

const named = () => [...document.querySelectorAll('[data-project-activity] li[data-event] button')].map((b) => b.textContent)

describe('project activity after renames', () => {
  it('names the task as it was then, offline, and keeps the current title for a server page without the field', async () => {
    const now = Date.now()
    await applyOps([
      op('home', 'name', 'Home', now - 400_000, 'project'), op('home', 'created_at', now - 400_000, now - 400_000, 'project'),
      op('quotes', 'title', 'Title 1', now - 300_000), op('quotes', 'project_id', 'home', now - 300_000), op('quotes', 'created_at', now - 300_000, now - 300_000),
      op('quotes', 'title', 'Title 2', now - 200_000),
      op('quotes', 'title', 'Title 3', now - 100_000),
    ])
    vi.spyOn(api, 'activity').mockResolvedValue({
      events: [
        { id: 'srv-then', kind: 'completed', actor: 'bob', entity: 'task', entityId: 'gone', taskId: 'gone', taskTitle: 'Gone now', taskTitleThen: 'Gone then', ts: 2000, opIds: ['srv-then'], changes: [] },
        { id: 'srv-old', kind: 'completed', actor: 'bob', entity: 'task', entityId: 'old', taskId: 'old', taskTitle: 'Old server', ts: 1000, opIds: ['srv-old'], changes: [] },
      ],
      more: false,
    })
    const project = (await db.projects.get('home'))!
    const r = await render(<ProjectActivity project={project} />)
    await waitFor(() => named().join() === 'Title 3,Title 2,Title 1', 'three local entries, each with its title then')
    const older = [...document.querySelectorAll<HTMLButtonElement>('[data-project-activity] button')].find((b) => /older/i.test(b.textContent ?? ''))
    expect(older).toBeTruthy()
    await click(older!)
    await waitFor(() => named().slice(3).join() === 'Gone then,Old server', 'the server page')
    await r.unmount()
  })
})
