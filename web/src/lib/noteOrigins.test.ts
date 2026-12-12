import { describe, expect, it } from 'vitest'
import { noteOf, openTasksByNote, tasksFromNote } from './noteOrigins'
import type { Task } from './types'

const task = (id: string, origin: Task['origin'], extra: Partial<Task> = {}) => ({ id, origin, completed_at: null, deleted_at: null, ...extra }) as Task

describe('tasks made from a note (note-tasks D4)', () => {
  const tasks = [
    task('a', { kind: 'note', id: 'n1', title: 'Kitchen' }, { completed_at: 5 }),
    task('b', { kind: 'note', id: 'n1' }),
    task('c', { kind: 'note', id: 'n2' }, { deleted_at: 9 }),
    task('d', { kind: 'url', url: 'https://a.example' }),
    task('e', 'enc:v1:abc'),
    task('f', null),
  ]

  it('reads the note of a note origin only', () => {
    expect(tasks.map(noteOf)).toEqual(['n1', 'n1', 'n2', null, null, null])
  })

  it('counts open, live tasks per note', () => {
    expect([...openTasksByNote(tasks)]).toEqual([['n1', 1]])
  })

  it('lists a note\'s tasks open first, then done, leaving deleted ones out', () => {
    expect(tasksFromNote(tasks, 'n1').map((x) => x.id)).toEqual(['b', 'a'])
    expect(tasksFromNote(tasks, 'n2')).toEqual([])
  })
})
