// @vitest-environment happy-dom
// A tap on a check item's box in a note ticks it (GitHub issue 2621): answered at
// touchend and its click cancelled, so the editor never takes focus first and moves
// the lines away from the finger. A tap on the text, a scroll and a long press do not.
import { EditorView } from 'prosemirror-view'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RNode } from '../lib/richtext'
import { createState, type EditorHooks } from '../lib/richtextEditor'
import { checkTaps } from './checkTaps'

const hooks = (): EditorHooks => ({ askLink: () => null, onEscape: () => {}, size: () => 0 })
const item = (text: string, checked: boolean | null): RNode => ({ type: 'list_item', attrs: { checked }, content: [{ type: 'paragraph', attrs: {}, runs: [{ text, marks: {} }] }] }) as unknown as RNode
const list = (items: RNode[]): RNode => ({ type: 'bullet_list', attrs: {}, content: items }) as unknown as RNode
const views: EditorView[] = []

// Each line is 24 px tall at x 100..400, its box the first 24 px (the padding).
beforeEach(() => {
  vi.spyOn(window, 'getComputedStyle').mockImplementation(() => ({ paddingInlineStart: '24px' }) as CSSStyleDeclaration)
})
afterEach(() => {
  vi.restoreAllMocks()
  for (const v of views.splice(0)) v.destroy()
})

function viewOf(...items: RNode[]): EditorView {
  const dom = document.createElement('div')
  document.body.append(dom)
  const v = new EditorView(dom, { state: createState([list(items)], hooks()) })
  views.push(v)
  return v
}
/** Lays the lines out (a redraw after a tick makes new ones). */
function layout(v: EditorView) {
  v.dom.querySelectorAll('li').forEach((li, i) => {
    li.getBoundingClientRect = () => ({ left: 100, right: 400, top: i * 24, bottom: i * 24 + 24, width: 300, height: 24, x: 100, y: i * 24 }) as DOMRect
  })
}
const checks = (v: EditorView) => { const out: (boolean | null)[] = []; v.state.doc.descendants((n) => { if (n.type.name === 'list_item') out.push(n.attrs.checked as boolean | null) }); return out }
const li = (v: EditorView, i: number) => { layout(v); const el = v.dom.querySelectorAll('li')[i]; return el.querySelector('p') ?? el }

function tap(v: EditorView, target: Element, x: number, opts: { moveY?: number; ms?: number } = {}) {
  const taps = checkTaps()
  const point = { clientX: x, clientY: 10 }
  taps.start(v, { touches: [point], changedTouches: [point], target, timeStamp: 0 } as unknown as TouchEvent)
  const prevent = vi.fn()
  const end = { clientX: x, clientY: 10 + (opts.moveY ?? 0) }
  const ticked = taps.end(v, { touches: [], changedTouches: [end], target, timeStamp: opts.ms ?? 100, preventDefault: prevent } as unknown as TouchEvent)
  return { ticked, prevented: prevent.mock.calls.length > 0 }
}

describe('a tap on a check item in a note', () => {
  it('ticks and unticks the box it lands on, and cancels the click', () => {
    const v = viewOf(item('Milk', false), item('Eggs', false))
    expect(tap(v, li(v, 1), 110)).toEqual({ ticked: true, prevented: true })
    expect(checks(v)).toEqual([false, true])
    tap(v, li(v, 1), 110)
    expect(checks(v)).toEqual([false, false])
  })

  it('leaves the text, a scroll, a long press and a plain bullet alone', () => {
    const v = viewOf(item('Milk', false), item('Bread', null))
    expect(tap(v, li(v, 0), 200).ticked).toBe(false)
    expect(tap(v, li(v, 0), 110, { moveY: 40 }).ticked).toBe(false)
    expect(tap(v, li(v, 0), 110, { ms: 900 }).ticked).toBe(false)
    expect(tap(v, li(v, 1), 110).ticked).toBe(false)
    expect(checks(v)).toEqual([false, null])
  })
})
