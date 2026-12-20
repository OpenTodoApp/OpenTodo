// Print and Download as Markdown in a note's menu (OpenSpec change note-callouts, design D3).
// Print copies the note as it is drawn (formulas, diagrams and callouts included) into a
// container of its own under <body>; the print stylesheet in index.css shows only that
// container while `:root[data-print-note]` is set. Download writes the title and the
// note's Markdown to `<title>.md` through saveFile, which the shells save too.
import { t } from '../../lib/i18n'
import { noteText } from '../../lib/noteList'
import type { Note } from '../../lib/types'
import { printList } from '../menus/printItem'

/** The id of the copy that is printed; outside print it is never drawn. */
export const PRINT_NOTE_ID = 'print-note'

/** The note's title, or Untitled note. */
function titleOf(note: Pick<Note, 'title'>): string {
  return note.title.trim() || t('Untitled note')
}

/** The note as a Markdown file: its title as a heading, then its text. */
export function noteMarkdown(note: Pick<Note, 'title' | 'description' | 'appends'>): string {
  const body = noteText(note)
  return `# ${titleOf(note)}\n${body ? `\n${body}\n` : ''}`
}

/** A file name for the note: its title without the characters file systems refuse. */
export function noteFileName(note: Pick<Note, 'title'>): string {
  const name = titleOf(note).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
  return `${name || 'note'}.md`
}

/** Saves the note as `<title>.md`. */
export function downloadNote(note: Note): void {
  const blob = new Blob([noteMarkdown(note)], { type: 'text/markdown;charset=utf-8' })
  void import('../../lib/saveFile').then((m) => m.saveFile(blob, noteFileName(note)))
}

/** Parts of the drawn note a page has no use for: the code bar, carets, the outline, hidden markers. */
const NOT_PRINTED = '.md-code__bar, .ProseMirror-gapcursor, [data-note-caret], [data-outline], .ProseMirror-separator, .ProseMirror-trailingBreak'

/** Builds the printed copy of the open note: its title, then its body as drawn on screen. */
export function printCopy(note: Note, doc: Document = document): HTMLElement {
  const copy = doc.createElement('article')
  copy.id = PRINT_NOTE_ID
  const title = doc.createElement('h1')
  title.className = 'user-text'
  title.textContent = titleOf(note)
  copy.append(title)
  const drawn = doc.querySelector(`[data-note-form="${CSS.escape(note.id)}"] .notes-editor`)
  if (drawn) {
    const body = drawn.cloneNode(true) as HTMLElement
    body.removeAttribute('contenteditable')
    body.querySelectorAll('[contenteditable]').forEach((el) => el.removeAttribute('contenteditable'))
    body.querySelectorAll(NOT_PRINTED).forEach((el) => el.remove())
    copy.append(body)
  }
  return copy
}

/** Prints the open note alone; the copy goes away once the print ends. */
export function printNote(note: Note): void {
  document.getElementById(PRINT_NOTE_ID)?.remove()
  const copy = printCopy(note)
  document.body.append(copy)
  const root = document.documentElement
  root.setAttribute('data-print-note', '')
  const done = () => {
    root.removeAttribute('data-print-note')
    copy.remove()
  }
  window.addEventListener('afterprint', done, { once: true })
  printList()
}
