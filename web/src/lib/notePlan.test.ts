// A project from a note (OpenSpec change note-to-plan, D1, D2): headings become
// sections, top-level list lines tasks under them, linked both ways.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { modelToPm } from './richtextEditor'
import { planFromNote, planLines } from './notePlan'
import { createNote } from './noteOps'
import { resetDeviceId } from './ops'
import { setCurrentUserId } from './sharing'
import type { RNode } from './richtext'

const para = (text: string): RNode => ({ type: 'paragraph', attrs: {}, runs: [{ text, marks: {} }] })
const item = (text: string, checked: boolean | null = null, more: RNode[] = []): RNode => ({ type: 'list_item', attrs: { checked }, content: [para(text), ...more] })
const heading = (text: string): RNode => ({ type: 'heading', attrs: { level: 2 }, runs: [{ text, marks: {} }] })
const bullets = (...items: RNode[]): RNode => ({ type: 'bullet_list', attrs: {}, content: items })

const doc = modelToPm([
  para('Kitchen, before the fitters come.'),
  bullets(item('Clear the shelves')),
  heading('Before Thursday'),
  bullets(item('Measure the wall', false, [bullets(item('nested stays text'))]), item('Pick oak or stone', true)),
  heading('After'),
  bullets(item('Ask about the old kitchen'), item('')),
])

let run = 0
beforeEach(async () => {
  useDatabase(`note-plan-${run++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
})

describe('a project from a note', () => {
  it('reads the top-level list lines with the heading above each', () => {
    const { lines, more } = planLines(doc)
    expect(lines.map((l) => [l.section, l.title, l.checked])).toEqual([
      ['', 'Clear the shelves', false], ['Before Thursday', 'Measure the wall', false], ['Before Thursday', 'Pick oak or stone', true], ['After', 'Ask about the old kitchen', false],
    ])
    expect(more).toBe(0)
    for (const l of lines) expect(doc.nodeAt(l.pos)?.type.name).toBe('list_item')
  })

  it('plans the project, its sections and tasks from the note', async () => {
    const noteId = await createNote({ title: 'Kitchen plan' })
    const { lines } = planLines(doc)
    const plan = await planFromNote({ noteId, lines, workspaceId: null })
    const project = plan.changes.find((c) => c.entity === 'project')!
    expect(project.patch.name).toBe('Kitchen plan')
    expect(project.patch.description).toBe(`[Kitchen plan](?note=${noteId})`)
    const sections = plan.changes.filter((c) => c.entity === 'section')
    expect(sections.map((s) => s.patch.name)).toEqual(['Before Thursday', 'After'])
    const tasks = plan.changes.filter((c) => c.entity === 'task')
    expect(tasks.map((x) => x.patch.title)).toEqual(['Clear the shelves', 'Measure the wall', 'Pick oak or stone', 'Ask about the old kitchen'])
    expect(tasks.every((x) => x.patch.project_id === plan.projectId)).toBe(true)
    expect(tasks[0].patch.section_id ?? null).toBeNull()
    expect(tasks[1].patch.section_id).toBe(sections[0].entityId)
    expect(tasks[2].patch.completed_at).toBeTruthy()
    expect(tasks[3].patch.origin).toEqual({ kind: 'note', id: noteId, title: 'Kitchen plan' })
    expect(await db.projects.count()).toBe(0)
  })
})
