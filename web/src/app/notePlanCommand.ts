// Make a project from a standalone note (OpenSpec change note-to-plan, D1 to D3):
// plans the project, its sections and tasks, turns the note's list lines into links
// to their tasks and writes everything in one batch with one Undo. Lazy chunk only.
import { closeHistory, undoDepth } from 'prosemirror-history'
import type { EditorView } from 'prosemirror-view'
import { linesToLinks } from '../lib/editorNotes'
import { t } from '../lib/i18n'
import { planFromNote, planLines } from '../lib/notePlan'
import type { Change } from '../lib/ops'

export interface PlanCommand {
  available: (view: EditorView) => boolean
  run: (view: EditorView) => void
}

/** The Make a project command of a standalone note; `save` writes the batch with the note and keeps Undo. */
export function makePlanCommand(o: { noteId: string; workspaceId: () => string | null | undefined; notify: (message: string) => void; save: (changes: Change[], ids: string[], depth: number) => Promise<void> }): PlanCommand {
  return {
    available: (view) => planLines(view.state.doc).lines.length > 0,
    run: (view) => void (async () => {
      const { lines, more } = planLines(view.state.doc)
      if (lines.length === 0) return
      const plan = await planFromNote({ noteId: o.noteId, lines, workspaceId: o.workspaceId() })
      // The lines as they are now (a remote merge may have moved them meanwhile).
      const now = planLines(view.state.doc).lines
      if (view.isDestroyed || now.length !== lines.length || now.some((l, i) => l.title !== lines[i].title)) return
      view.dispatch(closeHistory(linesToLinks(view.state, now, plan.ids, plan.titles)))
      await o.save(plan.changes, [plan.projectId], undoDepth(view.state))
      o.notify(t('Made the project {name}', { name: String(plan.changes[0].patch.name) }))
      if (more) o.notify(t('{n, plural, one {# line was left: at most 100 at once.} other {# lines were left: at most 100 at once.}}', { n: more }))
    })(),
  }
}
