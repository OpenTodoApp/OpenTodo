// GitHub issue #3472: ticked tasks copied as a plain list, open subtasks indented.
import { describe, expect, it } from 'vitest'
import { tasksAsText } from './copyTasks'
import type { Task } from './types'

let n = 0
function task(over: Partial<Task>): Task {
  n++
  return {
    id: `t${n}`, title: `Task ${n}`, notes: '', project_id: null, section_id: null, parent_id: null, position: n,
    priority: 4, due: null, deadline: null, start: null, labels: [], completed_at: null, deleted_at: null, created_at: n, updated_at: n,
    assignee_id: null, ...over,
  } as Task
}

describe('tasksAsText', () => {
  it('lists the tasks in order with their open subtasks indented; done ones and a ticked child of a ticked parent once', () => {
    const room = task({ title: 'Book meeting room' })
    const deck = task({ title: 'Prepare the presentation ' })
    const figures = task({ title: 'Collect the figures', parent_id: deck.id, position: 1 })
    const summary = task({ title: 'Write the summary', parent_id: deck.id, position: 2 })
    const done = task({ title: 'Old draft', parent_id: deck.id, completed_at: 1 })
    const deep = task({ title: 'Check Q4', parent_id: figures.id })
    const invite = task({ title: '' })
    const all = [room, deck, summary, figures, done, deep, invite]
    expect(tasksAsText([room, deck, figures, invite], all)).toBe([
      '- Book meeting room',
      '- Prepare the presentation',
      '  - Collect the figures',
      '    - Check Q4',
      '  - Write the summary',
      '- Untitled',
    ].join('\n'))
  })
})
