// Nearby (notes-assistant D4): distinctive shared words, best first, live notes only.
import { describe, expect, it } from 'vitest'
import { nearbyIndex, nearbyNotes, type NearbyInput } from './nearbyNotes'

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
})
