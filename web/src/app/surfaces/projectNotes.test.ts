// @vitest-environment happy-dom
// A project's notes in the native list (OpenSpec change project-notes-native): end cards
// after the tasks, each opening its note, and one more opening Notes on the project.
import { describe, expect, it } from 'vitest'
import type { Note } from '../../lib/types'
import { listView, type ListInput } from './listView'
import { projectNoteCards } from './projectNotes'
import { takeCollectionParam } from '../notes/noteCollections'

const dt = { formatInstant: () => '12 Dec' }
const NOW = Date.UTC(2026, 11, 28, 12)
const note = (id: string, over: Partial<Note> = {}): Note => ({
  id, title: `Note ${id}`, description: 'text', project_id: 'p1', labels: [], position: 0, created_at: NOW - 3_600_000, deleted_at: null, _clock: {}, ...over,
}) as Note

const input = (notes?: ListInput['notes']): ListInput => ({
  list: 'project', route: '/project/p1', title: 'Birthday dinner', groups: [], today: '2026-12-28',
  projectMap: new Map(), labelMap: new Map(), progress: new Map(), fold: { view: 'project', collapsedGroups: new Set(), sectioned: true },
  reorderable: () => false, earlierActions: false, locked: false, ...(notes ? { notes } : {}),
}) as unknown as ListInput

describe('project notes in the native list', () => {
  it('lists the project\'s notes as end cards opening each note, without shelved or other notes', () => {
    const cards = projectNoteCards([note('n1', { title: 'Topics for the evening' }), note('n2', { shelved_at: 1 } as Partial<Note>), note('n3', { project_id: 'p2' }), note('n4', { deleted_at: 1 })], { id: 'p1' }, dt, NOW)!
    expect(cards.rows).toEqual([{ title: 'Topics for the evening', summary: expect.stringContaining('Note'), route: '/notes/n1' }])
    expect(cards.all).toBeUndefined()
    const view = listView(input(cards))
    expect(view.cards).toEqual([{ kind: 'project-note', title: 'Topics for the evening', summary: cards.rows[0].summary, end: true, route: '/notes/n1' }])
  })

  it('an untitled note goes by its first line', () => {
    expect(projectNoteCards([note('n1', { title: '', description: 'Buy candles\nand cake' })], { id: 'p1' }, dt, NOW)!.rows[0].title).toBe('Buy candles')
  })

  it('past five, one more card opens Notes on the project', () => {
    const cards = projectNoteCards(Array.from({ length: 7 }, (_, i) => note(`n${i}`)), { id: 'p1' }, dt, NOW)!
    expect(cards.rows).toHaveLength(5)
    expect(cards.all).toEqual({ title: 'Show all (7)', route: '/notes?project=p1' })
    expect(listView(input(cards)).cards.at(-1)).toEqual({ kind: 'project-notes-all', title: 'Show all (7)', end: true, route: '/notes?project=p1' })
  })

  it('no notes, no cards', () => {
    expect(projectNoteCards([], { id: 'p1' }, dt, NOW)).toBeUndefined()
    expect(listView(input()).cards).toEqual([])
  })
})

describe('/notes?project=<id>', () => {
  it('becomes the page\'s project chip once, and leaves the address', () => {
    history.replaceState(null, '', '/notes?project=p1&view=list')
    expect(takeCollectionParam()).toEqual([{ key: 'in', id: 'p1', name: '' }])
    expect(location.search).toBe('?view=list')
    expect(JSON.parse(localStorage.getItem('opentodo.notes.tokens') ?? '[]')).toEqual([{ key: 'in', id: 'p1', name: '' }])
    expect(takeCollectionParam()).toBeNull()
  })
})
