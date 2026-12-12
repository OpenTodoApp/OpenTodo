// Task lines in the editor (OpenSpec change live-task-lines, design D1): a paragraph
// whose only content is a link to a task gets the class `task-line`, so the link
// shows the task's circle at the line's start. Recomputed from the document on every
// change, so typing beside the link turns the line back into text at once.
import type { Node as PMNode } from 'prosemirror-model'
import { Plugin } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'

const TASK_HREF = /^\?task=/

/** Whether a paragraph holds one link to a task and nothing else but spaces. */
export function isTaskLineNode(node: PMNode): boolean {
  if (node.type.name !== 'paragraph') return false
  let refs = 0
  let other = false
  node.forEach((child) => {
    if (child.type.name === 'ref' && TASK_HREF.test(String(child.attrs.href))) refs++
    else if (!(child.isText && !child.text?.trim())) other = true
  })
  return refs === 1 && !other
}

export function taskLineDecorations(doc: PMNode): DecorationSet {
  const out: Decoration[] = []
  doc.descendants((node, pos) => {
    if (node.type.name !== 'paragraph') return true
    if (isTaskLineNode(node)) out.push(Decoration.node(pos, pos + node.nodeSize, { class: 'task-line' }))
    return false
  })
  return DecorationSet.create(doc, out)
}

export function taskLinePlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    state: {
      init: (_, state) => taskLineDecorations(state.doc),
      apply: (tr, set) => (tr.docChanged ? taskLineDecorations(tr.doc) : set),
    },
    props: { decorations(state) { return this.getState(state) } },
  })
}
