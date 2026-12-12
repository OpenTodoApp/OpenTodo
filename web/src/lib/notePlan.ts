// A project from a note (OpenSpec change note-to-plan): the note's headings become
// sections and its list lines tasks in a new project; each line becomes a link to its
// task (a live task line), the tasks name the note as their origin and the project's
// note links back to it, so the plan and the note stay tied both ways. Planned here,
// written by the editor in one batch with the note. Lazy chunk only.
import type { Node as PMNode } from 'prosemirror-model'
import { schema } from './richtextEditor'
import type { CheckLine } from './editorNotes'
import { lineInputs } from './noteTasks'
import { planProject, planTask, type Change } from './ops'
import { uuid } from './ids'
import { db } from './db'

/** The most lines one plan makes; the rest stay text and the editor says so. */
export const MAX_PLAN_LINES = 100

/** A list line of the note, and the heading it sits under ('' before the first heading). */
export interface PlanLine extends CheckLine { section: string }

/**
 * The list lines of a note in order, each with the heading above it (D1): the items of
 * every list at the top of the note (bullets, numbers, check items), not nested ones,
 * and not lines that are already a link to a task.
 */
export function planLines(doc: PMNode): { lines: PlanLine[]; more: number } {
  const all: PlanLine[] = []
  let section = ''
  doc.forEach((block, offset) => {
    if (block.type === schema.nodes.heading) {
      section = block.textContent.trim()
      return
    }
    if (block.type !== schema.nodes.bullet_list && block.type !== schema.nodes.ordered_list) return
    block.forEach((item, at) => {
      const first = item.firstChild
      if (item.type !== schema.nodes.list_item || !first || first.type !== schema.nodes.paragraph) return
      const title = first.textContent.trim()
      let linked = false
      first.forEach((n) => { if (n.type === schema.nodes.ref && String(n.attrs.href).startsWith('?task=')) linked = true })
      if (!title || linked) return
      all.push({ pos: offset + 1 + at, node: item, title, checked: item.attrs.checked === true, section })
    })
  })
  return { lines: all.slice(0, MAX_PLAN_LINES), more: Math.max(0, all.length - MAX_PLAN_LINES) }
}

/** The project, its sections and its tasks for the lines (D1, D2), in one batch. */
export async function planFromNote(input: { noteId: string; lines: readonly PlanLine[]; workspaceId?: string | null }): Promise<{ projectId: string; changes: Change[]; ids: string[]; titles: string[] }> {
  const title = (await db.notes.get(input.noteId))?.title ?? ''
  const name = title.trim() || input.lines[0]?.section || input.lines[0]?.title || 'Plan'
  const project = await planProject({ name, description: `[${name.replace(/[[\]]/g, '')}](?note=${input.noteId})`, workspaceId: input.workspaceId })
  const changes: Change[] = [project.change]
  const sections = new Map<string, string>()
  for (const line of input.lines) {
    if (!line.section || sections.has(line.section)) continue
    const id = uuid()
    sections.set(line.section, id)
    changes.push({ entity: 'section', entityId: id, patch: { name: line.section, project_id: project.id, position: sections.size * 1000, created_at: Date.now(), deleted_at: null } })
  }
  const parsed = await lineInputs(input.lines.map((l) => l.title))
  const ids: string[] = []
  const titles: string[] = []
  for (const [i, line] of input.lines.entries()) {
    const planned = await planTask({
      ...parsed[i], project_id: project.id, section_id: sections.get(line.section) ?? null, completed: line.checked,
      origin: { kind: 'note', id: input.noteId, title: name },
    })
    changes.push(planned.change)
    ids.push(planned.id)
    titles.push(String(planned.change.patch.title))
  }
  return { projectId: project.id, changes, ids, titles }
}
