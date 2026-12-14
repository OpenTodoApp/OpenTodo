// Nearby (notes-assistant D4): distinctive shared words, best first, live notes only.
import { describe, expect, it } from 'vitest'
import { nearbyBuilder, nearbyIndex, nearbyNotes, type NearbyInput } from './nearbyNotes'

const note = (id: string, description: string, o: Partial<NearbyInput> = {}): NearbyInput => ({ id, title: '', description, deleted_at: null, ...o })
const filler = Array.from({ length: 10 }, (_, i) => note(`f${i}`, `shopping list number ${i} with milk and bread`))

describe('nearbyNotes', () => {
  it('finds the note that shares distinctive words, not the ones sharing common words', () => {
    const notes = [note('a', 'Terracotta tiles: ask about the grout'), note('b', 'Grout for the **terracotta** floor'), note('c', 'Tiles in the bathroom'), ...filler]
    expect(nearbyNotes(nearbyIndex(notes), 'a').map((h) => h.id)).toEqual(['b'])
    expect(nearbyNotes(nearbyIndex(notes), 'a')[0].words.sort()).toEqual(['grout', 'terracotta'])
    // "shopping", "list", "with", "milk", "bread" are in most notes: never a reason.
    expect(nearbyNotes(nearbyIndex(notes), 'f1')).toEqual([])
  })

  it('leaves out templates, shelved notes and the Trash', () => {
    const base = [note('a', 'Terracotta grout'), ...filler]
    for (const o of [{ template: true }, { shelved_at: 1 }, { deleted_at: 1 }]) {
      expect(nearbyNotes(nearbyIndex([...base, note('b', 'terracotta grout', o)]), 'a')).toEqual([])
    }
  })

  it('matches across accents and case', () => {
    const notes = [note('a', 'Café Über Mösli'), note('b', 'cafe uber mosli'), ...filler]
    expect(nearbyNotes(nearbyIndex(notes), 'a').map((h) => h.id)).toEqual(['b'])
  })

  it('builds a step at a time to the same index, reusing the words of the notes whose text is the same (#2326)', () => {
    const many = Array.from({ length: 40 }, (_, i) => note(`m${i}`, `meeting notes ${i % 7} about budgets`))
    const notes = [note('a', 'Terracotta tiles: ask about the grout'), note('b', 'Grout for the **terracotta** floor'), ...many]
    const b = nearbyBuilder(notes)
    let steps = 0
    while (!b.step(() => true)) steps++
    expect(steps).toBeGreaterThan(0)
    expect(b.index.words).toEqual(nearbyIndex(notes).words)
    expect(b.index.df).toEqual(nearbyIndex(notes).df)
    const edited = [note('a', 'Terracotta tiles: ask about the grout'), note('b', 'Grout and terracotta, edited'), ...many]
    const next = nearbyBuilder(edited, b.index)
    while (!next.step(() => false));
    expect(next.index.words.get('a')).toBe(b.index.words.get('a'))
    expect(next.index.words.get('b')).not.toBe(b.index.words.get('b'))
    expect(next.index).toEqual(nearbyIndex(edited))
  })
})
