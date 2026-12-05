// @vitest-environment happy-dom
// Requests in the app (OpenSpec change desk-forms, design D2, D6): the status as a
// property of a desk's task (facts, the docked panel, the row) settable from its
// choice, the requester shown read-only, the composer's Internal note and Reply to
// requester, and the thread's mark on public replies.
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setProjectDesk } from '../../lib/desk'
import { createProject, createTask, mutate } from '../../lib/ops'
import type { Comment, Label, Project, Task } from '../../lib/types'
import { click, flush, key, render, visibleText } from '../../ui/test-utils'
import { BoardView } from '../BoardView'
import { requestColumns } from '../../lib/listGroups'
import { TaskRow } from '../TaskRow'
import { setRichComposer } from '../task-detail/Composer'
import { CommentsView, type CommentsViewProps } from '../task-detail/CommentsTab'
import { TaskFacts } from '../task-detail/TaskFacts'
import { ME, open, setupTaskDetailTests, waitFor } from '../task-detail/taskDetail.testkit'

setupTaskDetailTests()
setRichComposer(false)

const mia = { name: 'Mia', email: 'mia@example.com' }
async function request(desk = true): Promise<string> {
  const pid = await createProject({ name: 'Support' })
  if (desk) await setProjectDesk(pid, true)
  const id = await createTask({ title: 'Printer shows E04', project_id: pid })
  await mutate('task', id, { requester: mia, request_status: 'new' })
  return id
}
const facts = async (id: string) => {
  const task = (await db.tasks.get(id)) as Task
  const projects = (await db.projects.toArray()) as Project[]
  const r = await render(<TaskFacts task={task} userId={ME} readOnly={false} projects={projects} labelMap={new Map<string, Label>()} childCount={0} />)
  await flush()
  return r
}

describe('the request status on the task page', () => {
  it('a desk request shows its status and requester; the status opens its choice and writes one op', async () => {
    const id = await request()
    const r = await facts(id)
    await waitFor(() => !!r.container.querySelector('[data-fact="request"]'), 'the Request fact')
    expect(visibleText(r.container.querySelector('[data-fact="request"]')!)).toContain('New')
    expect(visibleText(r.container.querySelector('[data-fact="requester"]')!)).toContain('Mia · mia@example.com')
    expect(r.container.querySelector('[data-fact="requester"] button')).toBeNull()
    await click(r.container.querySelector('[data-fact="request"] button')!)
    await waitFor(() => document.querySelectorAll('[data-request-status-choice] [role="radio"]').length === 5, 'the choice')
    await click(document.querySelector('[data-request-status="waiting"]')!)
    await waitFor(async () => (await db.tasks.get(id))?.request_status === 'waiting', 'the write')
    await r.unmount()
  })

  it('outside a desk the request shows no status', async () => {
    const id = await request(false)
    const r = await facts(id)
    await waitFor(() => !!r.container.querySelector('[data-fact="project"]'), 'the facts')
    expect(r.container.querySelector('[data-fact="request"]')).toBeNull()
    await r.unmount()
  })

  it('the docked panel reads the status on its How line and the requester on Who', async () => {
    const id = await request()
    const view = await open(id)
    await waitFor(() => !!view.row('request'), 'the request part')
    expect(visibleText(view.row('request'))).toContain('New')
    expect(visibleText(view.row('requester'))).toContain('Mia')
    await view.unmount()
  })

  it('a desk row carries the status as one property', async () => {
    const id = await request()
    const task = (await db.tasks.get(id)) as Task
    const project = (await db.projects.get(task.project_id!)) as Project
    const r = await render(<TaskRow task={task} project={project} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} />)
    await waitFor(() => !!r.container.querySelector('[data-request-status="new"]'), 'the status')
    await r.unmount()
  })
})

describe('the composer on a request', () => {
  const pub = { id: 'c1', task_id: 't1', parent_id: null, body: 'We are on it.', author_id: 'me', mentions: [], created_at: 1, edited_at: null, deleted_at: null, visibility: 'public', _clock: {} } as unknown as Comment
  const note = { ...pub, id: 'c2', body: 'Old firmware', visibility: '' } as Comment
  const props = (over: Partial<CommentsViewProps> = {}): CommentsViewProps => ({
    taskId: 't1', threads: [{ root: pub, replies: [] }, { root: note, replies: [] }], me: 'me', role: 'admin', members: [], name: () => 'You',
    onCreate: vi.fn(async () => true), onEdit: vi.fn(async () => true), onDelete: vi.fn(async () => {}), now: 10, ...over,
  })
  const write = async (text: string) => {
    const area = document.querySelector<HTMLTextAreaElement>('#comment-composer')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area, text)
      area.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await key(area, 'Enter', { ctrlKey: true })
  }

  it('starts as an internal note; Reply to requester sends it public, then the composer is internal again', async () => {
    const p = props({ request: true })
    const v = await render(<CommentsView {...p} />)
    const choice = (id: string) => v.container.querySelector<HTMLButtonElement>(`[data-comment-audience] [data-segment="${id}"]`)!
    expect(choice('internal').getAttribute('aria-checked')).toBe('true')
    await write('Checked the logs')
    expect(p.onCreate).toHaveBeenLastCalledWith('Checked the logs', [], null, [], expect.not.objectContaining({ public: true }))
    await click(choice('public'))
    await write('Try turning it off and on')
    expect(p.onCreate).toHaveBeenLastCalledWith('Try turning it off and on', [], null, [], expect.objectContaining({ public: true }))
    await waitFor(() => choice('internal').getAttribute('aria-checked') === 'true', 'internal again')
    await v.unmount()
  })

  it('marks public replies as sent to the requester, and only them', async () => {
    const v = await render(<CommentsView {...props({ request: true })} />)
    const marks = [...v.container.querySelectorAll('[data-comment-public]')]
    expect(marks).toHaveLength(1)
    expect(v.container.querySelector('[data-thread="c1"]')!.textContent).toContain('Sent to the requester')
    await v.unmount()
  })

  it('an ordinary task has no choice and no marks', async () => {
    const v = await render(<CommentsView {...props()} />)
    expect(v.container.querySelector('[data-comment-audience]')).toBeNull()
    expect(v.container.querySelector('[data-comment-public]')).toBeNull()
    await v.unmount()
  })
})

describe('a desk board by request status', () => {
  it('names the columns by status, takes drops as the status and adds no task or section', async () => {
    const id = await request()
    const task = (await db.tasks.get(id)) as Task
    const project = (await db.projects.get(task.project_id!)) as Project
    const columns = requestColumns([{ key: '', section: null, tasks: [task], roots: [] }])
    const r = await render(<BoardView project={project} columns={columns} editable addingTo={null} setAddingTo={() => {}} projects={[project]} labels={[]} renderCard={(tk) => <li key={tk.id}>{tk.title}</li>} />)
    const col = r.container.querySelector('[data-column="request:new"]')!
    expect(col.getAttribute('data-task-drop')).toBe('request:new')
    expect(col.getAttribute('aria-label')).toContain('New')
    expect(col.textContent).toContain('Printer shows E04')
    expect(r.container.querySelector('[data-column-add]')).toBeNull()
    expect(r.container.querySelectorAll('[data-column]')).toHaveLength(5)
    await r.unmount()
  })
})
