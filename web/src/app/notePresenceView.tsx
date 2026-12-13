// The others in a note, in the editor (OpenSpec change notes-presence, D3, D4):
// their carets as thin lines in their colour with their name above, and their
// avatars above the note. Part of the notes editor's lazy chunk.
import type { Node as PMNode } from 'prosemirror-model'
import { Plugin, PluginKey } from 'prosemirror-state'
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view'
import { useEffect, useMemo } from 'react'
import { t } from '../lib/i18n'
import { CONTEXT_CHARS, joinNote, locateCaret, usePresence, type CaretState, type PresentClient } from '../lib/notePresence'
import { Avatar, avatarHue } from '../ui'
import { useMembershipMap } from '../lib/localData'
import { useMe } from '../lib/sharing'

/** The note's text with the editor position of every character (blocks end in "\n"). */
export function flatten(doc: PMNode): { text: string; pos: number[] } {
  let text = ''
  const pos: number[] = []
  doc.descendants((node, at) => {
    if (node.isText) {
      for (let i = 0; i < node.text!.length; i++) pos.push(at + i)
      text += node.text!
      return false
    }
    if (node.isTextblock && text.length) {
      text += '\n'
      pos.push(at)
    } else if (node.isLeaf) {
      text += '￼'
      pos.push(at)
    }
    return true
  })
  return { text, pos }
}

/** Index in `flat.text` of the editor position `p`. */
function indexOf(flat: { pos: number[] }, p: number): number {
  let lo = 0
  let hi = flat.pos.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (flat.pos[mid] < p) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** The caret of this editor, as the others see it. */
export function caretOf(doc: PMNode, at: number): CaretState {
  const flat = flatten(doc)
  const i = indexOf(flat, at)
  return { pos: i, before: flat.text.slice(Math.max(0, i - CONTEXT_CHARS), i), after: flat.text.slice(i, i + 8) }
}

/** Where a remote caret goes in this editor's copy of the note. */
export function placeCaret(doc: PMNode, s: Partial<CaretState>): number {
  const flat = flatten(doc)
  const i = locateCaret(flat.text, s)
  if (i <= 0) return flat.pos.length ? flat.pos[0] : 0
  // Past a character, or at the end of a block (just after its last character).
  const prev = flat.pos[i - 1]
  return Math.min(doc.content.size, flat.text[i - 1] === '\n' && i < flat.pos.length ? flat.pos[i] : prev + 1)
}

const key = new PluginKey<{ clients: PresentClient[]; set: DecorationSet }>('notePresence')

function caretWidget(c: PresentClient): HTMLElement {
  const el = document.createElement('span')
  el.className = 'remote-caret'
  el.dataset.hue = avatarHue(c.user_id)
  el.dataset.remoteCaret = c.client
  el.setAttribute('aria-hidden', 'true')
  const name = document.createElement('span')
  name.className = 'remote-caret__name'
  name.textContent = c.name.split(/\s+/)[0] || t('Someone')
  el.append(name)
  return el
}

function decorations(doc: PMNode, clients: PresentClient[]): DecorationSet {
  const out = clients.filter((c) => c.state && typeof c.state.pos === 'number')
    .map((c) => Decoration.widget(placeCaret(doc, c.state!), () => caretWidget(c), { key: `${c.client}:${c.name}`, side: -1, ignoreSelection: true }))
  return DecorationSet.create(doc, out)
}

/** The carets of the others; set them with `showOthers`. */
export const presencePlugin = new Plugin<{ clients: PresentClient[]; set: DecorationSet }>({
  key,
  state: {
    init: () => ({ clients: [], set: DecorationSet.empty }),
    apply(tr, prev, _old, state) {
      const clients = tr.getMeta(key) as PresentClient[] | undefined
      if (clients) return { clients, set: decorations(state.doc, clients) }
      return tr.docChanged ? { clients: prev.clients, set: decorations(state.doc, prev.clients) } : prev
    },
  },
  props: { decorations: (state) => key.getState(state)?.set },
  // The caret moved, or the text under it changed: the open note tells the others.
  view: () => ({
    update(v, prev) {
      if (prev.selection.eq(v.state.selection) && prev.doc.eq(v.state.doc)) return
      for (const fn of movers) fn(v)
    },
  }),
})

/** The notes this device is in, each told when an editor's caret moves. */
const movers = new Set<(v: EditorView) => void>()

/** Whether a note is in a project shared with others: presence runs only there (D1). */
export function useSharedProject(projectId: string | null | undefined): boolean {
  const map = useMembershipMap()
  return !!projectId && (map.get(projectId)?.members.length ?? 0) > 1
}

/** Joins the note while it is open in a shared project and keeps the carets in the editor. */
export function useNotePresence(view: { readonly current: EditorView | null }, noteId: string | null, shared: boolean): PresentClient[] {
  const me = useMe()
  const all = usePresence(noteId ?? '')
  // Your own other tabs and devices are not someone else.
  const others = useMemo(() => all.filter((c) => c.user_id !== me), [all, me])
  useEffect(() => {
    if (!noteId || !shared) return
    const handle = joinNote(noteId)
    const mover = (v: EditorView) => { if (v === view.current && v.hasFocus()) handle.move(caretOf(v.state.doc, v.state.selection.head)) }
    movers.add(mover)
    return () => {
      movers.delete(mover)
      handle.leave()
    }
  }, [view, noteId, shared])
  useEffect(() => {
    const v = view.current
    if (v && !v.isDestroyed && key.getState(v.state)) v.dispatch(v.state.tr.setMeta(key, others).setMeta('addToHistory', false))
  }, [view, others])
  return shared ? others : []
}

/** The people in the note, once each, at most four shown. */
export function peopleIn(others: PresentClient[]): PresentClient[] {
  return [...new Map(others.map((c) => [c.user_id, c])).values()]
}

/** The width the avatars take in the note's corner, beyond the one button slot they fill. */
export function presenceExtraRem(people: number): number {
  if (people === 0) return 0
  const shown = Math.min(people, 4)
  return Math.max(0, 1.5 + (shown - 1) * 1.125 + (people > 4 ? 1.5 : 0) + 0.5 - 2.25)
}

/** The people in the note, one avatar each, in the note's top corner (D4). */
export function PresenceAvatars({ others }: { others: PresentClient[] }) {
  const people = peopleIn(others)
  if (people.length === 0) return null
  const names = people.map((p) => p.name || t('Someone')).join(', ')
  return (
    <span className="me-2 flex items-center -space-x-1.5" role="img" aria-label={t('Also here: {names}', { names })} data-note-presence>
      {people.slice(0, 4).map((p) => <Avatar key={p.user_id} id={p.user_id} name={p.name || '?'} size="sm" className="ring-2 ring-surface" />)}
      {people.length > 4 && <span className="ps-2.5 text-meta tabular-nums text-faint">{`+${people.length - 4}`}</span>}
    </span>
  )
}
