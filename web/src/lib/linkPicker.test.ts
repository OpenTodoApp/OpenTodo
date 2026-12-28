// People in the `[[` picker (OpenSpec change people-in-notes): name, nickname, order and scope.
import { describe, expect, it } from 'vitest'
import { linkCandidates, type LinkPickerInput } from './linkPicker'
import type { Note, Person, Task } from './types'

const person = (id: string, name: string, nickname = '') => ({ id, name, nickname, created_at: 1 }) as Person
const input = (over: Partial<LinkPickerInput> = {}): LinkPickerInput => ({
  tasks: [{ id: 't', title: 'Call Ada', project_id: null } as Task], projects: [], notes: [{ id: 'n', title: 'Ada and the garden', project_id: null } as Note],
  people: [person('ada', 'Ada Rossi'), person('marta', 'Margherita Conti', 'Marta')], scope: null, self: '', untitled: 'Untitled note', ...over,
})
const found = (q: string, over?: Partial<LinkPickerInput>) => linkCandidates(q, input(over)).map((c) => `${c.kind}:${c.id}`)

describe('people in the link picker', () => {
  it('come after notes, tasks and projects', () => expect(found('ada')).toEqual(['note:n', 'task:t', 'person:ada']))
  it('are found by nickname, which is shown beside the name', () => {
    expect(linkCandidates('marta', input())).toEqual([{ kind: 'person', id: 'marta', title: 'Margherita Conti', secondary: 'Marta', done: false }])
    expect(found('marta conti')).toEqual(['person:marta'])
  })
  it('are never offered in a note of a shared project', () => expect(found('ada', { scope: 'shared' })).toEqual([]))
})
