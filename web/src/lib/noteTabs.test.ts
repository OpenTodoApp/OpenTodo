// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { closeNoteTab, MAX_NOTE_TABS, noteTabs, openNoteTab } from './noteTabs'
import { resetModuleState } from './moduleState'

describe('note tabs (notes-foglio D3)', () => {
  beforeEach(() => { localStorage.clear(); resetModuleState() })

  it('keeps at most five, newest last, and an open one in its place', () => {
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) openNoteTab(id)
    expect(noteTabs()).toEqual(['b', 'c', 'd', 'e', 'f'])
    expect(noteTabs()).toHaveLength(MAX_NOTE_TABS)
    openNoteTab('c')
    expect(noteTabs()).toEqual(['b', 'c', 'd', 'e', 'f'])
  })

  it('closing shows the next tab, else the one before', () => {
    for (const id of ['a', 'b', 'c']) openNoteTab(id)
    expect(closeNoteTab('b')).toBe('c')
    expect(closeNoteTab('c')).toBe('a')
    expect(closeNoteTab('a')).toBeNull()
  })
})
