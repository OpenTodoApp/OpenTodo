// The Insert button of a note page (OpenSpec change notes-atlas, design D4; was the
// Insert bar of notes-studio D2): at the end of the note's one toolbar, after the
// formatting controls, it opens every block the caret can take as a grid of named tiles
// (a sheet on a phone), so nobody has to know "/" to find them. Lives in the editor's lazy chunk.
import { useMemo, useState } from 'react'
import type { EditorView } from 'prosemirror-view'
import { t } from '../../lib/i18n'
import { Dialog, Icon } from '../../ui'
import { editorCommands, type CommandEnv, type EditorCommand } from '../editorCommands'

/** Commands the grid leaves out: marks and lists (the toolbar has them), list moves, and actions that make other items. */
const NOT_BLOCKS = new Set(['bold', 'italic', 'strike', 'indent', 'outdent', 'markdown', 'link', 'subtask', 'tasks', 'habits', 'plan', 'comment'])

const labelOf = (c: EditorCommand) => (c.id === 'embed' ? t('Note') : c.label)

export function InsertButton({ view, env, tabIndex }: { view: EditorView | null; env: CommandEnv; tabIndex: number }) {
  const commands = useMemo(() => editorCommands(), [])
  const [open, setOpen] = useState(false)
  if (!view) return null
  const blocks = open ? commands.filter((c) => !NOT_BLOCKS.has(c.id) && (c.available ? c.available(view, env) : true)) : []
  return (
    <>
      <button type="button" className="notes-insert" tabIndex={tabIndex} aria-haspopup="dialog" data-toolbar-item="" data-notes-insert onClick={() => setOpen(true)}>
        <Icon name="plus" size="sm" /><span className="max-sm:sr-only">{t('Insert')}</span>
      </button>
      {open && (
        <Dialog title={t('Insert')} placement="sheet" size="lg" onClose={() => { setOpen(false); view.focus() }} testId="insert-dialog">
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {blocks.map((c) => (
              <li key={c.id}>
                <button type="button" className="notes-insert__tile" data-insert-block={c.id}
                  onClick={() => { setOpen(false); view.focus(); c.run(view, env) }}>
                  <Icon name={c.icon} size="sm" className="text-accent" />{labelOf(c)}
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  )
}
