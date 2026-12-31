// @vitest-environment happy-dom
// Exercise the real publication, including the account data passed to the filter compiler.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { publishEncryption } from './e2ee'
import { setCurrentUserId } from './sharing'
import { publishToday } from './shellPublish'
import { switchTo } from './workspaces'
import { widgetJson, type ShellWidgetData } from './shell'
import type { Note, Project, Task, UserPrefs, View, Workspace } from './types'
import { validate } from '../generated/bridgeSchema'

const day = '2026-10-22'
const task = (id: string, extra: Partial<Task> = {}) => ({
  id, title: id, project_id: null, due: null, priority: 4, completed_at: null, deleted_at: null, labels: [], position: 0, ...extra,
}) as Task
const view = (id: string, query: string) => ({ id, name: id, kind: 'list', query, position: 0, deleted_at: null, panels: [] }) as unknown as View

let n = 0
beforeEach(async () => {
  useDatabase(`project-widget-${n++}`)
  await setCurrentUserId('me')
  await db.workspaces.bulkPut(['Home', 'Work', 'School'].map(name => ({ id: name.toLowerCase(), name, default: name === 'Home' }) as Workspace))
  await switchTo('school')
  await db.projects.bulkPut([{ id: 'parent', name: 'Team', workspace_id: 'work' }, { id: 'sub', name: 'Team sub', parent_id: 'parent' }] as Project[])
  await db.tasks.bulkPut([
    task('home'), task('parent', { workspace_id: 'work' }), task('child', { parent_id: 'parent' }),
    task('project', { project_id: 'sub', due: { date: day } }), task('school', { workspace_id: 'school' }),
  ])
})

afterEach(async () => {
  delete window.opentodoShell
  publishEncryption({ enabled: false, unlocked: false })
  await db.delete()
})

async function publish(schema = 4) {
  let json = ''
  window.opentodoShell = { bridge: 1, platform: 'android', app: '1.32.0', capabilities: schema >= 4 ? ['widgets', 'workspace-lists'] : ['widgets'], schema, publishWidget: data => { json = data } }
  await publishToday(Date.parse(day + 'T12:00:00Z'))
  const data = JSON.parse(json) as ShellWidgetData
  expect(validate('ShellWidgetData', data)).toBeNull()
  return data
}

const ids = (list?: { tasks: { id: string }[] }) => list?.tasks.map(t => t.id).sort()

it('resolves workspace filters across the app selection for saved lists and Today picks', async () => {
  await db.views.bulkPut([view('loose', '(workspace: Home | workspace: Work) & no project'), view('team', 'workspace: Work')])
  await db.userPrefs.put({ id: 'me', today_view: 'team' } as UserPrefs)
  const data = await publish(3)
  expect(ids(data.views?.find(v => v.id === 'loose'))).toEqual(['child', 'home', 'parent'])
  expect(ids(data.views?.find(v => v.id === 'team'))).toEqual(['child', 'parent', 'project'])
  expect(ids(data)).toEqual(['child', 'parent', 'project'])
  expect(data.workspaceLists).toBeUndefined()
})

it('publishes the built-in lists per workspace even while the app shows a different one', async () => {
  await db.userPrefs.put({ id: 'me', all_workspaces_hidden: '["school"]' } as UserPrefs)
  await db.tasks.bulkPut([
    task('future', { due: { date: '2026-10-28' } }), task('planned-child', { parent_id: 'future' }),
    task('deadline', { deadline: day }), task('parked', { start: 'someday' }),
    task('later', { workspace_id: 'work', due: { date: day }, assignee_id: 'someone-else' }),
  ])
  const data = await publish()
  const home = data.workspaceLists?.find(w => w.id === 'home')
  const work = data.workspaceLists?.find(w => w.id === 'work')
  expect(ids(data.inbox)).toEqual(['school'])
  expect(ids(home?.inbox)).toEqual(['deadline', 'home'])
  expect(ids(home?.today)).toEqual(['deadline'])
  expect(ids(work?.today)).toEqual(['project'])
  expect(ids(work?.inbox)).toEqual(['child', 'parent'])
  expect(data.workspaceLists?.find(w => w.id === 'school')?.hidden).toBe(true)
  await switchTo('home')
  expect((await publish()).workspaceLists).toEqual(data.workspaceLists)
  publishEncryption({ enabled: true, unlocked: false })
  expect((await publish()).workspaceLists).toBeUndefined()
})

it('limits rows after splitting and keeps each count when data exceeds the widget budget', async () => {
  await db.tasks.bulkPut(Array.from({ length: 60 }, (_, i) => task('busy-' + i, { title: 'X'.repeat(15_000), due: { date: day } })))
  const data = await publish()
  expect(JSON.stringify(data).length).toBeLessThanOrEqual(512 * 1024)
  expect(data.workspaceLists?.find(w => w.id === 'home')?.today.count).toBe(60)
  expect(ids(data.workspaceLists?.find(w => w.id === 'work')?.today)).toEqual(['project'])
})

it('trims the workspace lists first, so the other widgets keep their rows', () => {
  const row = (id: string) => ({ id, title: 'X'.repeat(1000), priority: 0 })
  const slice = (n: number) => ({ count: n, tasks: Array.from({ length: n }, (_, i) => row('w' + i)) })
  const data = { today: '2026-10-28', count: 3, tasks: [row('a'), row('b'), row('c')], workspaceLists: [{ id: 'home', name: 'Home', today: slice(20), inbox: slice(20) }] } as unknown as ShellWidgetData
  const fit = JSON.parse(widgetJson(data, 30_000)) as ShellWidgetData
  expect(fit.tasks).toHaveLength(3)
  expect(fit.workspaceLists?.[0].today.count).toBe(20)
  expect(fit.workspaceLists?.[0].today.tasks.length).toBeLessThan(20)
  const tight = JSON.parse(widgetJson(data, 2_500)) as ShellWidgetData
  expect(tight.count).toBe(3)
  expect(tight.tasks.length).toBeLessThan(3)
})

it('publishes the note templates for the New note widget (android-note-widget D2)', async () => {
  await db.notes.bulkPut([
    { id: 'n-meeting', title: 'Meeting', description: '', template: true, deleted_at: null } as Note,
    { id: 'n-plain', title: 'Plain', description: '', deleted_at: null } as Note,
    { id: 'n-gone', title: 'Gone', description: '', template: true, deleted_at: 5 } as Note,
  ])
  const data = await publish(6)
  expect(data.noteTemplates?.[0]).toEqual({ id: 'n-meeting', title: 'Meeting' })
  expect(data.noteTemplates?.slice(1).map((t) => t.id)).toEqual(['builtin:daily', 'builtin:one-on-one', 'builtin:meeting', 'builtin:trip', 'builtin:weekly-review'])
  expect(data.noteTemplates?.some((t) => t.id === 'n-plain' || t.id === 'n-gone')).toBe(false)

  publishEncryption({ enabled: true, unlocked: false })
  const locked = await publish(6)
  expect(locked.locked).toBe(true)
  expect(locked.noteTemplates?.[0]).toEqual({ id: 'n-meeting' })
  expect(locked.noteTemplates?.slice(1).every((t) => typeof t.title === 'string' && t.title.length > 0)).toBe(true)
})

it('keeps the occurrence date separate from the overdue flag on Today and saved views', async () => {
  await db.tasks.put(task('late', { workspace_id: 'work', due: { date: '2026-10-21' } }))
  await db.views.put(view('team', 'workspace: Work'))
  const data = await publish()
  const work = data.workspaceLists?.find(w => w.id === 'work')?.today
  for (const list of [work, data.views?.find(v => v.id === 'team')]) {
    expect(list?.tasks.find(t => t.id === 'project')).toMatchObject({ due: day, overdue: false })
    expect(list?.tasks.find(t => t.id === 'late')).toMatchObject({ due: '2026-10-21', overdue: true })
  }
  expect((await publish(3)).views?.[0].tasks.every(t => !('overdue' in t))).toBe(true)
})
