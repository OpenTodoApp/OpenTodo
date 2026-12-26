// Live Preview half of the short link (shortLink.ts, GitHub issue 3547): each
// `[opentodo:: …]` field is drawn as "OpenTodo", except on the lines the cursor
// or a selection touches, where the full text shows for editing. Source mode is
// left as written.
import { RangeSetBuilder } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { editorLivePreviewField } from 'obsidian'
import { linkFields, shortLinkEl } from './shortLink'

class ShortLink extends WidgetType {
  constructor(readonly url: string) {
    super()
  }
  eq(other: ShortLink): boolean {
    return other.url === this.url
  }
  toDOM(view: EditorView): HTMLElement {
    const a = shortLinkEl(view.dom.ownerDocument, this.url)
    a.addEventListener('click', (e) => {
      e.preventDefault()
      window.open(this.url, '_blank')
    })
    return a
  }
  ignoreEvent(): boolean {
    return true
  }
}

function build(view: EditorView): DecorationSet {
  const b = new RangeSetBuilder<Decoration>()
  if (!view.state.field(editorLivePreviewField, false)) return b.finish()
  const doc = view.state.doc
  const busy = new Set<number>()
  for (const r of view.state.selection.ranges) {
    for (let l = doc.lineAt(r.from).number; l <= doc.lineAt(r.to).number; l++) busy.add(l)
  }
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to; ) {
      const line = doc.lineAt(pos)
      if (!busy.has(line.number) && line.text.includes('[opentodo::')) {
        for (const f of linkFields(line.text)) {
          b.add(line.from + f.from, line.from + f.to, Decoration.replace({ widget: new ShortLink(f.url) }))
        }
      }
      pos = line.to + 1
    }
  }
  return b.finish()
}

export const shortLinkEditor = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = build(view)
    }
    update(u: ViewUpdate): void {
      const mode = u.startState.field(editorLivePreviewField, false) !== u.state.field(editorLivePreviewField, false)
      if (u.docChanged || u.viewportChanged || u.selectionSet || mode) this.decorations = build(u.view)
    }
  },
  { decorations: (p) => p.decorations },
)
