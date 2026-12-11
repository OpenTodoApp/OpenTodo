// A check item's box in a note (GitHub issue 2621). A click on the box, the line's
// start edge before its text, ticks it. On a touch screen the tap is answered at
// touchend: a tap first focuses the editor, its toolbar appears and moves the
// lines, and the click that follows no longer lands on the box. A finger that
// moves or stays down is not a tap, as for links (linkTap.ts).
import type { EditorView } from 'prosemirror-view'
import { isRtl } from '../lib/direction'
import { SLOP_PX, TAP_MS } from '../lib/linkTap'

/** The position of the check item whose box is at `clientX` under `target`, or null. */
export function checkBoxAt(view: EditorView, target: EventTarget | null, clientX: number): number | null {
  const li = target instanceof Element ? target.closest('li') : null
  if (!li || !view.dom.contains(li)) return null
  const r = li.getBoundingClientRect()
  const fromStart = isRtl(li) ? r.right - clientX : clientX - r.left
  if (fromStart < 0 || fromStart > parseFloat(getComputedStyle(li).paddingInlineStart)) return null
  const $pos = view.state.doc.resolve(view.posAtDOM(li, 0))
  for (let d = $pos.depth; d > 0; d--) {
    const node = $pos.node(d)
    if (node.type.name === 'list_item') return node.attrs.checked === null ? null : $pos.before(d)
  }
  return null
}

/** Ticks or unticks the check item at `pos`. */
export function toggleCheck(view: EditorView, pos: number): void {
  const node = view.state.doc.nodeAt(pos)
  if (node) view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked: !node.attrs.checked }))
}

type Touchy = Pick<TouchEvent, 'touches' | 'changedTouches' | 'target' | 'timeStamp' | 'preventDefault'>

/** A tap on a box: start at touchstart, and at touchend true when it ticked one (its click is cancelled). */
export function checkTaps(): { start(view: EditorView, e: Touchy): void; end(view: EditorView, e: Touchy): boolean } {
  let start: { x: number; y: number; at: number; pos: number } | null = null
  return {
    start(view, e) {
      const t = e.touches[0]
      const pos = e.touches.length === 1 && t ? checkBoxAt(view, e.target, t.clientX) : null
      start = t && pos !== null ? { x: t.clientX, y: t.clientY, at: e.timeStamp, pos } : null
    },
    end(view, e) {
      const s = start
      start = null
      const t = e.changedTouches[0]
      if (!s || !t || e.touches.length > 0) return false
      if (Math.abs(t.clientX - s.x) > SLOP_PX || Math.abs(t.clientY - s.y) > SLOP_PX || e.timeStamp - s.at > TAP_MS) return false
      if (checkBoxAt(view, e.target, t.clientX) !== s.pos) return false
      e.preventDefault()
      toggleCheck(view, s.pos)
      return true
    },
  }
}
