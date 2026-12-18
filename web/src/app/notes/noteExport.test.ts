// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { noteFileName, noteMarkdown, printCopy } from './noteExport'
import type { Note } from '../../lib/types'

const note = (over: Partial<Note>) => ({ id: 'n1', title: 'Kitchen', description: '', ...over }) as Note

describe('note export (note-callouts D3)', () => {
  it('writes the title as a heading, then the text', () => {
    expect(noteMarkdown(note({ description: '> [!TIP]\n> Measure twice.' }))).toBe('# Kitchen\n\n> [!TIP]\n> Measure twice.\n')
    expect(noteMarkdown(note({ title: ' ' }))).toBe('# Untitled note\n')
  })

  it('names the file after the title without the characters file systems refuse', () => {
    expect(noteFileName(note({ title: 'Plans: 2027/Q1?' }))).toBe('Plans 2027 Q1.md')
    expect(noteFileName(note({ title: '' }))).toBe('Untitled note.md')
  })

  it('copies the drawn note without its controls or editing', () => {
    document.body.innerHTML = `<div data-note-form="n1"><div class="notes-editor" contenteditable="true"><p>Hello</p><div class="md-code"><div class="md-code__bar">Copy</div><pre>x</pre></div></div></div>`
    const copy = printCopy(note({}))
    expect(copy.id).toBe('print-note')
    expect(copy.querySelector('h1')?.textContent).toBe('Kitchen')
    expect(copy.querySelector('[contenteditable]')).toBeNull()
    expect(copy.querySelector('.md-code__bar')).toBeNull()
    expect(copy.textContent).toContain('Hello')
    document.body.innerHTML = ''
  })
})
