// Desk requests on the device (OpenSpec change desk-forms): the status as it reads,
// form keys, embed origins, the board's status columns, and the transitions the
// device writes itself: completing resolves, reopening opens, a member's first
// reply to the requester opens a new request, a column drop sets the status.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createComment } from './comments'
import { db, useDatabase } from './db'
import { createForm, embedSnippet, fieldKey, fieldsOf, originOf, setProjectDesk } from './desk'
import { requestColumns } from './listGroups'
import { createProject, createTask, mutate, resetDeviceId, setTaskCompleted } from './ops'
import { isRequest, requestStatusOf } from './requests'
import { setCurrentUserId } from './sharing'
import type { Task } from './types'
import { dropUndoable } from './undoActions'

let n = 0
beforeEach(async () => {
  useDatabase(`desk-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u-me')
})

const mia = { name: 'Mia', email: 'mia@example.com' }
async function request(status: string): Promise<string> {
  const pid = await createProject({ name: 'Support' })
  await setProjectDesk(pid, true)
  const id = await createTask({ title: 'Printer shows E04', project_id: pid })
  await mutate('task', id, { requester: mia, request_status: status })
  return id
}
const row = async (id: string) => (await db.tasks.get(id)) as Task

describe('the request status as it reads', () => {
  it('a task without a requester is no request; an unknown or empty status reads as open', () => {
    expect(requestStatusOf({ requester: null, request_status: 'new' })).toBeNull()
    expect(isRequest({ requester: mia })).toBe(true)
    expect(requestStatusOf({ requester: mia, request_status: 'waiting' })).toBe('waiting')
    expect(requestStatusOf({ requester: mia, request_status: 'later' })).toBe('open')
    expect(requestStatusOf({ requester: mia, request_status: '' })).toBe('open')
    // A sealed requester still makes a request.
    expect(requestStatusOf({ requester: 'v1.sealed', request_status: 'new' })).toBe('new')
  })
})

describe('forms', () => {
  it('a field key is a slug, unique and never one the form route reads', () => {
    expect(fieldKey('Device (serial)', [])).toBe('device-serial')
    expect(fieldKey('Device', ['device'])).toBe('device-2')
    expect(fieldKey('Name', [])).toBe('name-2')
    expect(fieldKey('Website', [])).toBe('website-2')
    expect(fieldKey('Ünïcode', [])).toBe('unicode')
    expect(fieldKey('???', [])).toBe('field')
  })

  it('a new form has a required title field and is one op batch on the desk', async () => {
    const pid = await createProject({ name: 'Support' })
    const id = await createForm(pid, 'Hardware problem', [])
    const form = (await db.forms.get(id))!
    expect(form.project_id).toBe(pid)
    expect(fieldsOf(form)[0]).toMatchObject({ target: 'title', required: true })
    expect(fieldsOf(form).every((f) => !['name', 'email', 'website', 'stamp'].includes(f.key))).toBe(true)
  })

  it('an embed origin is a scheme and host only; anything else is refused', () => {
    expect(originOf(' https://example.ch/path?x ')).toBe('https://example.ch')
    expect(originOf('http://localhost:8080')).toBe('http://localhost:8080')
    expect(originOf('example.ch')).toBeNull()
    expect(originOf('javascript:alert(1)')).toBeNull()
  })

  it('the embed snippet frames the link with ?embed=1 and escapes the name', () => {
    expect(embedSnippet('https://todo.example/f/abc', 'A "B" <C>')).toBe('<iframe src="https://todo.example/f/abc?embed=1" title="A &quot;B&quot; &lt;C&gt;" width="100%" height="720" style="border:0" loading="lazy"></iframe>')
  })
})

describe('transitions the device writes (desk-forms D2)', () => {
  it('completing a request writes resolved in the same batch; reopening writes open', async () => {
    const id = await request('waiting')
    const before = await db.outbox.count()
    await setTaskCompleted(id, true)
    expect((await row(id)).request_status).toBe('resolved')
    expect((await row(id)).completed_at).not.toBeNull()
    const ops = (await db.outbox.toArray()).slice(before)
    const status = ops.find((o) => o.field === 'request_status')
    expect(status?.ts).toBe(ops.find((o) => o.field === 'completed_at')?.ts)
    await setTaskCompleted(id, false)
    expect((await row(id)).request_status).toBe('open')
  })

  it('completing an ordinary task writes no status', async () => {
    const id = await createTask({ title: 'Plain' })
    await setTaskCompleted(id, true)
    expect((await row(id)).request_status).toBe('')
  })

  it('a reply to the requester is public and opens a new request; an internal note changes nothing', async () => {
    const id = await request('new')
    const note = await createComment({ taskId: id, body: 'Customer is on the old firmware' })
    expect((await db.comments.get(note))!.visibility).toBe('')
    expect((await row(id)).request_status).toBe('new')
    const reply = await createComment({ taskId: id, body: 'We are on it.', public: true })
    expect((await db.comments.get(reply))!.visibility).toBe('public')
    expect((await row(id)).request_status).toBe('open')
  })

  it('a reply to the requester keeps a status other than new', async () => {
    const id = await request('waiting')
    await createComment({ taskId: id, body: 'Any news?', public: true })
    expect((await row(id)).request_status).toBe('waiting')
  })

  it('a drop on a status column sets the status of the requests, with Undo', async () => {
    const id = await request('new')
    const plain = await createTask({ title: 'Plain' })
    const r = await dropUndoable('request:waiting', [id, plain])
    expect(r?.entry).not.toBeNull()
    expect((await row(id)).request_status).toBe('waiting')
    expect((await row(plain)).request_status).toBe('')
    expect(await dropUndoable('request:later', [id])).toBeNull()
  })
})

describe('the board by request status', () => {
  const task = (id: string, extra: Partial<Task>) => ({ id, title: id, requester: null, request_status: '', ...extra }) as Task
  it('other tasks first while there are any, then the five statuses in order', () => {
    const a = task('a', { requester: mia, request_status: 'waiting' })
    const b = task('b', {})
    const c = task('c', { requester: mia, request_status: 'oops' })
    const cols = requestColumns([{ key: '', section: null, tasks: [a, b, c], roots: [] }])
    expect(cols.map((col) => col.key)).toEqual(['request:', 'request:new', 'request:open', 'request:waiting', 'request:resolved', 'request:closed'])
    expect(cols.find((col) => col.status === 'open')!.cards).toEqual([c])
    expect(cols.find((col) => col.status === 'waiting')!.cards).toEqual([a])
    expect(requestColumns([{ key: '', section: null, tasks: [a], roots: [] }]).map((col) => col.key)[0]).toBe('request:new')
  })
})
