// @vitest-environment happy-dom
// A list's query filter answers custom-field terms (GitHub issue 2629): a
// project's checkbox and a workspace's text field, as in the report.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { saveQueryFilter } from '../../lib/deviceFilters'
import { createField, createWorkspaceField, setFieldValue } from '../../lib/fields'
import { createProject, createTask, resetDeviceId } from '../../lib/ops'
import type { Task, Workspace } from '../../lib/types'
import { render, waitFor } from '../../ui/test-utils'
import { useQueryFilter } from './queryFilter'

const KEY = 'query-filter-test'
let n = 0
beforeEach(() => {
  useDatabase(`queryfilter-${Date.now()}-${n++}`)
  resetDeviceId()
  document.body.innerHTML = ''
})

function Probe({ tasks }: { tasks: Task[] }) {
  const { test } = useQueryFilter(KEY, tasks)
  return <output>{test ? tasks.filter(test).map((x) => x.title).join(',') : 'off'}</output>
}

describe('useQueryFilter', () => {
  const home: Workspace = { id: 'home', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: 'u1' }

  it('filters on a project field and on a workspace field', async () => {
    await db.workspaces.put(home)
    const board = await createProject({ name: 'Board' })
    const flag = await createField(board, { name: 'test_field', type: 'checkbox' })
    const client = await createWorkspaceField(home, { name: 'test', type: 'text' })
    const yes = await createTask({ title: 'Yes', project_id: board })
    await createTask({ title: 'No', project_id: board })
    await setFieldValue(yes, flag, true)
    await setFieldValue(yes, client, 'hello')
    const tasks = (await db.tasks.toArray()).sort((a, b) => a.title.localeCompare(b.title))
    const out = () => document.querySelector('output')?.textContent

    await saveQueryFilter(KEY, 'test_field = true')
    await render(<Probe tasks={tasks} />)
    await waitFor(() => out() === 'Yes', `the checkbox field (got ${out()})`)

    await saveQueryFilter(KEY, 'test = hello')
    await waitFor(() => out() === 'Yes', `the workspace field (got ${out()})`)
    expect(out()).toBe('Yes')
  })
})
