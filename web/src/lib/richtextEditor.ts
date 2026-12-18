// The notes editor core (OpenSpec change `collaborative-rich-text`): the
// ProseMirror schema for the supported node set, conversion between editor
// documents and the neutral model of lib/richtext.ts, keyboard shortcuts,
// Markdown input rules, and the binding between an editor state and a Yjs body.
// Loaded lazily together with app/NotesEditor.tsx; nothing here is in the
// initial bundle.
//
// The binding (design D6) is diff-based in both directions instead of using
// y-prosemirror: a local transaction updates the Yjs body with updateBody (which
// leaves unknown marks and nodes alone), and a remote merge becomes one replace
// step over the changed range, so ProseMirror maps the selection through it and
// the caret stays on its character.
import { chainCommands, exitCode, newlineInCode, setBlockType, toggleMark, baseKeymap } from 'prosemirror-commands'
import { closeHistory, history, redo, undo, undoDepth } from 'prosemirror-history'
import { InputRule, inputRules, textblockTypeInputRule, undoInputRule, wrappingInputRule } from 'prosemirror-inputrules'
import { dropCursor } from 'prosemirror-dropcursor'
import { gapCursor } from 'prosemirror-gapcursor'
import { keymap } from 'prosemirror-keymap'
import { Mark, type MarkType, type Node as PMNode, Schema, Slice, Fragment } from 'prosemirror-model'
import { liftListItem, sinkListItem, splitListItem, wrapInList } from 'prosemirror-schema-list'
import { type Command, EditorState, Plugin, PluginKey, type Transaction } from 'prosemirror-state'
import { tableNodes } from 'prosemirror-tables'
import { Decoration, type EditorView } from 'prosemirror-view'
import type * as Y from 'yjs'
import { LINK_REL, safeHref } from './markdown'
import { APP_HREF, canOpenAppLink, isAppLink } from './appLinks'
import { MAX_DOC_CHARS, parseMarkdown, toModel, updateBody, type Marks, type RNode, type Run } from './richtext'
import { suggestPlugin, type SuggestBridge } from './editorSuggest'
import { noteTitle, readableNote, refOf, titleOf } from './noteLinks'
import { noteText } from './noteList'
import { sectionOf } from './noteSection'
import { tablePlugins, tableShiftTab, tableTab } from './editorTables'
import { bareLinksPlugin } from './editorBareLinks'
import { calloutsPlugin } from './editorCallouts'
import { labelMark } from './blockRef'
import { lineMarksPlugin } from './editorBlockIds'
import { markersPlugin, stepOutKeys } from './editorMarkers'
import { taskLinePlugin } from './editorTaskLines'
import { typographyRules } from './editorTypography'
import { highlightPlugin } from './editorHighlight'

// ---- schema ----

/** A table scrolls sideways inside its own box; the panel never widens (D3). */
function wrapTable(nodes: ReturnType<typeof tableNodes>): ReturnType<typeof tableNodes> {
  return { ...nodes, table: { ...nodes.table, toDOM: () => ['div', { class: 'tableWrapper' }, ['table', ['tbody', 0]]] } }
}

export const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'inline*', parseDOM: [{ tag: 'p' }], toDOM: () => ['p', 0] },
    heading: {
      group: 'block', content: 'inline*', defining: true, attrs: { level: { default: 1 } },
      parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({ tag: `h${level}`, attrs: { level } })),
      toDOM: (n) => [`h${n.attrs.level}`, 0],
    },
    bullet_list: { group: 'block', content: 'list_item+', parseDOM: [{ tag: 'ul' }], toDOM: () => ['ul', 0] },
    ordered_list: {
      group: 'block', content: 'list_item+', attrs: { order: { default: 1 } },
      parseDOM: [{ tag: 'ol', getAttrs: (d) => ({ order: Number((d as HTMLElement).getAttribute('start') ?? 1) || 1 }) }],
      toDOM: (n) => (n.attrs.order === 1 ? ['ol', 0] : ['ol', { start: n.attrs.order }, 0]),
    },
    list_item: {
      content: 'paragraph block*', defining: true, attrs: { checked: { default: null } },
      parseDOM: [{
        tag: 'li', getAttrs: (d) => {
          const v = (d as HTMLElement).getAttribute('data-checked')
          return { checked: v === 'true' ? true : v === 'false' ? false : null }
        },
      }],
      toDOM: (n) => (n.attrs.checked === null ? ['li', 0] : ['li', { 'data-checked': String(n.attrs.checked), class: 'task-item' }, 0]),
    },
    blockquote: { group: 'block', content: 'block+', defining: true, parseDOM: [{ tag: 'blockquote' }], toDOM: () => ['blockquote', 0] },
    code_block: {
      group: 'block', content: 'text*', marks: '', code: true, defining: true, attrs: { lang: { default: '' } },
      parseDOM: [{ tag: 'pre', preserveWhitespace: 'full', getAttrs: (d) => ({ lang: (d as HTMLElement).getAttribute('data-lang') ?? '' }) }],
      toDOM: (n) => ['pre', n.attrs.lang ? { 'data-lang': n.attrs.lang } : {}, ['code', 0]],
    },
    // Cells hold inline content only, so every table projects to a pipe table (design D4).
    ...wrapTable(tableNodes({
      tableGroup: 'block', cellContent: 'inline*',
      cellAttributes: {
        align: {
          default: null,
          getFromDOM: (d) => (['left', 'center', 'right'].includes(d.style.textAlign) ? d.style.textAlign : null),
          setDOMAttr: (v, attrs) => {
            if (v) attrs.style = `text-align: ${v as string}`
          },
        },
      },
    })),
    // An image names an attachment of the task; the bytes are never part of the note (design D5).
    image: {
      group: 'block', atom: true, selectable: true, draggable: true, attrs: { id: { default: '' }, alt: { default: '' } },
      parseDOM: [{ tag: 'figure[data-attachment]', getAttrs: (d) => ({ id: (d as HTMLElement).getAttribute('data-attachment') ?? '', alt: (d as HTMLElement).getAttribute('data-alt') ?? '' }) }],
      toDOM: (n) => ['figure', { 'data-attachment': n.attrs.id, 'data-alt': n.attrs.alt, class: 'note-image' }],
    },
    text: { group: 'inline' },
    // An internal link (note-links D1, D2): editor-only, never stored as a node. The
    // document holds a run of text (`label`, the title when written) carrying the
    // link mark with an in-app address; the node view shows the target's current title.
    ref: {
      inline: true, group: 'inline', atom: true, selectable: false, draggable: false,
      // `embed` (note-embeds D1): null for a link; for a note shown in place, its section ('' for the whole note).
      attrs: { href: {}, label: { default: '' }, embed: { default: null } },
      // Only an in-app address (refOf) is a link node: pasted HTML with any other
      // data-ref-href (javascript:, another site) is read as an ordinary link or text.
      parseDOM: [{
        tag: 'a[data-ref-href]', priority: 60,
        getAttrs: (d) => {
          const href = (d as HTMLElement).getAttribute('data-ref-href') ?? ''
          if (!refOf(href)) return false
          return { href, label: (d as HTMLElement).getAttribute('data-ref-label') ?? (d as HTMLElement).textContent ?? '', embed: (d as HTMLElement).getAttribute('data-embed') }
        },
      }],
      toDOM: (n) => {
        const href = refOf(n.attrs.href as string) ? (n.attrs.href as string) : undefined
        return ['a', { href, 'data-ref-href': href, 'data-ref-label': n.attrs.label, 'data-embed': n.attrs.embed ?? undefined, class: 'note-ref' }, n.attrs.label]
      },
      leafText: (n) => n.attrs.label as string,
    },
    hard_break: { inline: true, group: 'inline', selectable: false, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
  },
  marks: {
    mention: {
      attrs: { id: {}, name: { default: '' } }, inclusive: false, excludes: '_',
      parseDOM: [{ tag: 'span[data-mention]', getAttrs: (d) => ({ id: (d as HTMLElement).getAttribute('data-mention') ?? '', name: (d as HTMLElement).getAttribute('data-name') ?? '' }) }],
      toDOM: (m) => ['span', { 'data-mention': m.attrs.id, 'data-name': m.attrs.name, class: 'mention' }, 0],
    },
    link: {
      attrs: { href: {} }, inclusive: false,
      parseDOM: [
        { tag: `a[${APP_HREF}]`, priority: 55, getAttrs: (d) => ({ href: (d as HTMLElement).getAttribute(APP_HREF) ?? '' }) },
        { tag: 'a[href]', getAttrs: (d) => ({ href: (d as HTMLElement).getAttribute('href') ?? '' }) },
      ],
      // A link to a task of this app (Make subtask) keeps its relative address. A
      // link into another app never has one (app-links D3): its address is in
      // data-app-href, and it opens only through openAppLink (NotesEditor), as a
      // link for a viewer who allowed its scheme and as text for anyone else.
      toDOM: (m) => {
        const href = m.attrs.href as string
        if (isAppLink(href)) {
          return ['a', { [APP_HREF]: href, title: href, 'data-app-link': canOpenAppLink(href) ? 'open' : 'text' }, 0]
        }
        return ['a', { href: safeHref(href) ?? (/^\?task=[\w-]+$/.test(href) ? href : undefined), title: href, rel: LINK_REL, target: '_blank' }, 0]
      },
    },
    strong: { parseDOM: [{ tag: 'strong' }, { tag: 'b' }], toDOM: () => ['strong', 0] },
    em: { parseDOM: [{ tag: 'em' }, { tag: 'i' }], toDOM: () => ['em', 0] },
    strike: { parseDOM: [{ tag: 's' }, { tag: 'del' }, { tag: 'strike' }], toDOM: () => ['s', 0] },
    // Inline code keeps bold, italic, strike-through and a link around it, as the
    // Markdown it is written from and to does (`**`0.6.5`**`, GitHub issue 2765).
    // `code: true` keeps smart typography out of it (notes-writing D3).
    code: { code: true, parseDOM: [{ tag: 'code' }], toDOM: () => ['code', 0] },
  },
})

// ---- model <-> editor document ----

function marksOf(marks: readonly Mark[]): Marks {
  const out: Marks = {}
  for (const m of marks) {
    const name = m.type.name
    out[name] = name === 'link' ? { href: m.attrs.href } : name === 'mention' ? { id: m.attrs.id, name: m.attrs.name } : {}
  }
  return out
}

function runsOfBlock(node: PMNode): Run[] {
  const runs: Run[] = []
  node.forEach((child) => {
    if (child.isText) runs.push({ text: child.text ?? '', marks: marksOf(child.marks) })
    else if (child.type.name === 'hard_break') runs.push({ text: '\n', marks: {} })
    else if (child.type === schema.nodes.ref) runs.push(refRun(child))
  })
  return runs
}

/**
 * The stored form of a link node: its target's current title when the device can
 * read it (so an edit refreshes a stale label, D2), else the label it was stored with.
 */
function refRun(node: PMNode): Run {
  const href = node.attrs.href as string
  const embed = node.attrs.embed as string | null
  if (embed !== null) {
    // A note shown in place reads `Title#Heading` while the heading is still in the note (note-embeds D1).
    const shown = embedOf(href, embed)
    if (shown) return { text: shown.label, marks: { link: { href, embed: shown.section } } }
    return { text: (node.attrs.label as string) || href, marks: { link: { href, embed } } }
  }
  // A link to one line keeps `#^mark` after the title (note-block-refs D3).
  const label = node.attrs.label as string
  const title = titleOf(href)
  const mark = title && labelMark(label)
  return { text: (mark ? `${title}#^${mark}` : title) || label || href, marks: { link: { href } } }
}

/** What an embed reads as now: the note's title, with `#section` while the note has that heading; null when out of reach. */
function embedOf(href: string, section: string): { label: string; section: string } | null {
  const ref = refOf(href)
  const note = ref?.kind === 'note' ? readableNote(ref.id) : null
  if (!note) return null
  // A line's mark stays: the note may not have it on this device yet (note-block-refs D2).
  const kept = section && (section.startsWith('^') || sectionOf(noteText(note), section) !== null) ? section : ''
  const title = noteTitle(note.title)
  return { label: kept ? `${title}#${kept}` : title, section: kept }
}

/** The neutral model of an editor document (what updateBody writes). */
export function pmToModel(doc: PMNode): RNode[] {
  const out: RNode[] = []
  doc.forEach((n) => out.push(nodeToModel(n)))
  return out
}

function textblockAttrs(n: PMNode): Record<string, unknown> {
  const type = n.type.name
  if (type === 'heading') return { level: n.attrs.level }
  if (type === 'code_block') return { lang: n.attrs.lang }
  if (type === 'table_cell' || type === 'table_header') return { align: n.attrs.align }
  return {}
}

function nodeToModel(n: PMNode): RNode {
  const type = n.type.name as RNode['type']
  if (n.isTextblock) return { type, attrs: textblockAttrs(n), runs: runsOfBlock(n) }
  if (type === 'image') return { type, attrs: { id: n.attrs.id, alt: n.attrs.alt } }
  const content: RNode[] = []
  n.forEach((c) => content.push(nodeToModel(c)))
  const attrs = type === 'ordered_list' ? { order: n.attrs.order } : type === 'list_item' ? { checked: n.attrs.checked } : {}
  return { type, attrs, content }
}

function inline(runs: Run[] | undefined): PMNode[] {
  const out: PMNode[] = []
  const list = runs ?? []
  for (let i = 0; i < list.length; i++) {
    const r = list[i]
    // Each maximal run with one internal address is one link node (D2).
    const href = r.marks.link?.href as string | undefined
    if (href && refOf(href)) {
      let label = r.text
      while (i + 1 < list.length && list[i + 1].marks.link?.href === href) label += list[++i].text
      const embed = r.marks.link?.embed
      out.push(schema.nodes.ref.create({ href, label, embed: typeof embed === 'string' ? embed : null }))
      continue
    }
    // addToSet orders the marks and drops one the schema cannot hold with another
    // (a mention takes no other mark), so a run never fails the document's check.
    const marks = Object.entries(r.marks)
      .filter(([name]) => name in schema.marks)
      .reduce<readonly Mark[]>((set, [name, attrs]) => schema.marks[name].create(name === 'link' || name === 'mention' ? attrs : null).addToSet(set), Mark.none)
    r.text.split('\n').forEach((part, i) => {
      if (i > 0) out.push(schema.nodes.hard_break.create())
      if (part) out.push(schema.text(part, marks))
    })
  }
  return out
}

function modelToNode(n: RNode): PMNode | null {
  switch (n.type) {
    case 'heading':
      return schema.nodes.heading.create({ level: Math.min(6, Math.max(1, Number(n.attrs.level) || 1)) }, inline(n.runs))
    case 'bullet_list':
    case 'ordered_list': {
      const items = (n.content ?? []).map(modelToNode).filter((x): x is PMNode => !!x && x.type.name === 'list_item')
      if (items.length === 0) return null
      return schema.nodes[n.type].create(n.type === 'ordered_list' ? { order: Number(n.attrs.order) || 1 } : null, items)
    }
    case 'list_item': {
      const kids = (n.content ?? []).map(modelToNode).filter((x): x is PMNode => !!x)
      if (kids.length === 0 || kids[0].type.name !== 'paragraph') kids.unshift(schema.nodes.paragraph.create())
      return schema.nodes.list_item.create({ checked: typeof n.attrs.checked === 'boolean' ? n.attrs.checked : null }, kids)
    }
    case 'blockquote': {
      const kids = (n.content ?? []).map(modelToNode).filter((x): x is PMNode => !!x && x.type.name !== 'list_item')
      return schema.nodes.blockquote.create(null, kids.length ? kids : [schema.nodes.paragraph.create()])
    }
    case 'code_block': {
      const text = (n.runs ?? []).map((r) => r.text).join('')
      return schema.nodes.code_block.create({ lang: typeof n.attrs.lang === 'string' ? n.attrs.lang : '' }, text ? schema.text(text) : null)
    }
    case 'table':
      return tableToNode(n)
    case 'image':
      return schema.nodes.image.create({ id: String(n.attrs.id ?? ''), alt: String(n.attrs.alt ?? '') })
    default:
      return schema.nodes.paragraph.create(null, inline(n.runs))
  }
}

/** A table node, padded to a rectangle (a merged remote edit may leave rows of different lengths). */
function tableToNode(n: RNode): PMNode | null {
  const rows = (n.content ?? []).filter((r) => r.type === 'table_row')
  if (rows.length === 0) return null
  const cols = Math.max(1, ...rows.map((r) => (r.content ?? []).length))
  const cell = (c: RNode | undefined, header: boolean) => {
    const type = c?.type === 'table_header' || (!c && header) ? schema.nodes.table_header : schema.nodes.table_cell
    return type.create({ align: c?.attrs.align ?? null }, inline(c?.runs))
  }
  return schema.nodes.table.create(null, rows.map((r, i) => schema.nodes.table_row.create(null, Array.from({ length: cols }, (_, c) => cell(r.content?.[c], i === 0)))))
}

/** An editor document for a model; never empty, never invalid. */
export function modelToPm(nodes: RNode[]): PMNode {
  const blocks = nodes.map(modelToNode).filter((x): x is PMNode => !!x)
  if (blocks.length === 0) blocks.push(schema.nodes.paragraph.create())
  const doc = schema.nodes.doc.create(null, blocks)
  doc.check()
  return doc
}

// ---- remote changes ----

/** Meta key marking transactions that came from the document (not the user). */
export const remoteKey = new PluginKey('notes-remote')

/**
 * The transaction that turns `state` into `next` by replacing only the changed
 * range, so the selection (and an IME composition outside that range) survives.
 * Null when nothing differs.
 */
export function remoteTransaction(state: EditorState, next: PMNode): Transaction | null {
  const cur = state.doc
  const start = cur.content.findDiffStart(next.content)
  if (start === null || start === undefined) return null
  let { a: endA, b: endB } = cur.content.findDiffEnd(next.content) ?? { a: cur.content.size, b: next.content.size }
  const overlap = start - Math.min(endA, endB)
  if (overlap > 0) {
    endA += overlap
    endB += overlap
  }
  const tr = state.tr.replace(start, endA, next.slice(start, endB))
  tr.setMeta(remoteKey, true).setMeta('addToHistory', false)
  return tr
}

/** Apply the body's current content to an editor state (after a merge). */
export function applyBody(state: EditorState, body: Y.XmlFragment): Transaction | null {
  return remoteTransaction(state, modelToPm(toModel(body)))
}

/** Write a local editor change into the body (call inside a Yjs transaction). */
export function writeBody(body: Y.XmlFragment, doc: PMNode): void {
  updateBody(body, pmToModel(doc))
}

// ---- size limit ----

/** Bytes an edit may add to the encoded document, estimated pessimistically. */
export function growthEstimate(before: PMNode, after: PMNode): number {
  const added = after.textContent.length - before.textContent.length + (after.content.size - before.content.size)
  // UTF-8 (up to 3 bytes per UTF-16 unit), Yjs item overhead, base64 (4/3).
  return added > 0 ? Math.ceil(added * 4 * 4 / 3) + 64 : 0
}

/**
 * Refuse input that would push the encoded note past the cap (design: "Document
 * size limits"). `size()` is the current envelope length; deletions are always
 * allowed so an oversized note can be trimmed.
 */
export function sizeLimit(size: () => number, cap = MAX_DOC_CHARS): Plugin {
  return new Plugin({
    filterTransaction: (tr, state) => {
      if (!tr.docChanged || tr.getMeta(remoteKey)) return true
      return size() + growthEstimate(state.doc, tr.doc) <= cap
    },
  })
}

// ---- commands, shortcuts, input rules ----

/** Toggle the checked state of the check-list item around the selection (or make it one). */
export const toggleCheck: Command = (state, dispatch) => {
  const { $from } = state.selection
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d)
    if (node.type === schema.nodes.list_item) {
      if (dispatch) dispatch(state.tr.setNodeMarkup($from.before(d), undefined, { checked: node.attrs.checked === true ? false : true }))
      return true
    }
  }
  return false
}

function listDepth(state: EditorState): number {
  const { $from } = state.selection
  for (let d = $from.depth; d > 0; d--) {
    const item = $from.node(d).type
    if (item === schema.nodes.bullet_list || item === schema.nodes.ordered_list) return d
  }
  return -1
}

/** Give every plain item of the list around the selection a checkbox. */
function checkItems(tr: Transaction): Transaction {
  const state = EditorState.create({ doc: tr.doc, selection: tr.selection })
  const d = listDepth(state)
  if (d < 0) return tr
  const list = state.selection.$from.node(d)
  let pos = state.selection.$from.start(d)
  list.forEach((item) => {
    if (item.attrs.checked === null) tr.setNodeMarkup(pos, undefined, { checked: false })
    pos += item.nodeSize
  })
  return tr
}

/**
 * Bullet list: in a check list it takes the checkboxes away, so a check list becomes a
 * bullet list again (GitHub issue 1477); anywhere else it wraps the selection as before.
 */
export const wrapInBulletList: Command = (state, dispatch) => {
  const d = listDepth(state)
  const list = d >= 0 ? state.selection.$from.node(d) : null
  let checked = false
  list?.forEach((item) => { if (item.attrs.checked !== null) checked = true })
  if (!list || list.type !== schema.nodes.bullet_list || !checked) return wrapInList(schema.nodes.bullet_list)(state, dispatch)
  if (dispatch) {
    const tr = state.tr
    let pos = state.selection.$from.start(d)
    list.forEach((item) => {
      if (item.attrs.checked !== null) tr.setNodeMarkup(pos, undefined, { checked: null })
      pos += item.nodeSize
    })
    dispatch(tr)
  }
  return true
}

/** Make the selection a check list: wrap it in a bullet list, then add checkboxes. */
export const wrapInCheckList: Command = (state, dispatch) => {
  if (listDepth(state) >= 0) {
    if (dispatch) dispatch(checkItems(state.tr))
    return true
  }
  return wrapInList(schema.nodes.bullet_list)(state, dispatch && ((tr) => dispatch(checkItems(tr))))
}

/**
 * Ask for a URL and link the selection; an empty answer removes the link, null
 * cancels. The answer may come later (the app's link dialog): it then applies to
 * the editor's selection at that time, which ProseMirror has mapped through any
 * change made meanwhile (a remote merge), and focus returns to the editor.
 */
export function linkCommand(ask: (current: string) => string | null | Promise<string | null>): Command {
  return (state, dispatch, view) => {
    const type = schema.marks.link
    const { from, to, empty } = state.selection
    if (empty) return false
    if (!dispatch) return true
    let current = ''
    state.doc.nodesBetween(from, to, (n) => {
      const m = type.isInSet(n.marks)
      if (m) current = m.attrs.href as string
    })
    const apply = (href: string | null, at: EditorState, send: (tr: Transaction) => void) => {
      if (href === null || at.selection.empty) return
      const tr = at.tr.removeMark(at.selection.from, at.selection.to, type)
      if (href.trim()) tr.addMark(at.selection.from, at.selection.to, type.create({ href: href.trim() }))
      send(tr)
    }
    const answer = ask(current)
    if (answer instanceof Promise) {
      void answer.then((href) => {
        if (!view || view.isDestroyed) return
        apply(href, view.state, (tr) => view.dispatch(tr))
        view.focus()
      })
      return true
    }
    apply(answer, state, dispatch)
    return true
  }
}

/**
 * `**bold**`, `*em*`, `~~strike~~`, `` `code` `` typed inline become marks. A
 * rule may match one boundary character before the opening delimiter; it is kept.
 */
function markRule(re: RegExp, type: MarkType, delim: number): InputRule {
  return new InputRule(re, (state, match, start, end) => {
    const text = match[1]
    if (!text) return null
    const from = start + (match[0].length - text.length - 2 * delim)
    const marks = [...(state.storedMarks ?? state.doc.resolve(from).marks()), type.create()]
    const tr = state.tr.replaceWith(from, end, schema.text(text, marks))
    tr.removeStoredMark(type)
    return tr
  })
}

function rules(): Plugin {
  const { nodes, marks } = schema
  return inputRules({
    rules: [
      textblockTypeInputRule(/^(#{1,6})\s$/, nodes.heading, (m) => ({ level: m[1].length })),
      new InputRule(/^\[([ xX])\]\s$/, (state, match, start, end) => {
        // "[ ] " or "[x] " at the start of a list item makes it a check item.
        const $s = state.doc.resolve(start)
        for (let d = $s.depth; d > 0; d--) {
          if ($s.node(d).type === nodes.list_item) {
            return state.tr.delete(start, end).setNodeMarkup($s.before(d), undefined, { checked: match[1] !== ' ' })
          }
        }
        return null
      }),
      wrappingInputRule(/^\s*([-+*])\s$/, nodes.bullet_list),
      wrappingInputRule(/^\s*>\s$/, nodes.blockquote),
      textblockTypeInputRule(/^```([\w+#-]*)\s$/, nodes.code_block, (m) => ({ lang: m[1] })),
      wrappingInputRule(/^(\d+)[.)]\s$/, nodes.ordered_list, (m) => ({ order: Number(m[1]) }), (m, n) => n.childCount + n.attrs.order === Number(m[1])),
      markRule(/\*\*([^*]+)\*\*$/, marks.strong, 2),
      markRule(/(?:^|[^*\w])\*([^*\s][^*]*)\*$/, marks.em, 1),
      markRule(/(?:^|[^_\w])_([^_\s][^_]*)_$/, marks.em, 1),
      markRule(/~~([^~]+)~~$/, marks.strike, 2),
      markRule(/`([^`]+)`$/, marks.code, 1),
      ...typographyRules(),
    ],
  })
}

export interface EditorHooks {
  /** Ask for a link URL: null cancels, '' removes the link (the app answers from its link dialog, later). */
  askLink: (current: string) => string | null | Promise<string | null>
  /** Leave the editor (Escape). */
  onEscape: () => void
  /** Current encoded size, for the input cap. */
  size: () => number
  /** Shown while the note is empty. */
  placeholder?: string
  /** The `/` command menu and `@` completion (editor-everywhere D7, D9). */
  suggest?: SuggestBridge
  /** Say why a command did nothing (a table limit). */
  notify?: (message: string) => void
  /** Make subtask on a check-list line (notes of a task only, D6). */
  makeSubtask?: Command
  /** Called after an undo with the history depth before it (Make subtask reverts its task). */
  onUndo?: (depthBefore: number) => void
  /** Mod-Shift-o: to the note's outline (note-outline D4); false when the note has none. */
  outline?: () => boolean
  /** Mod-Shift-m: the Markdown source of the note (note-markdown-source D4). */
  source?: () => boolean
}

const isEmpty = (doc: PMNode) => doc.childCount === 1 && doc.firstChild?.type === schema.nodes.paragraph && doc.firstChild.content.size === 0

// The formatting row's pressed controls (formatting-row-pressed D1): a view's
// listeners hear every update, a selection move as much as an edit.
const viewListeners = new WeakMap<EditorView, Set<() => void>>()

/** Calls `fn` after each update of `view`; returns the unsubscribe. */
export function onViewUpdate(view: EditorView, fn: () => void): () => void {
  let set = viewListeners.get(view)
  if (!set) viewListeners.set(view, (set = new Set()))
  set.add(fn)
  return () => { set.delete(fn) }
}

function viewUpdates(): Plugin {
  const notify = (view: EditorView) => { for (const fn of viewListeners.get(view) ?? []) fn() }
  // A new state with new plugins (the composer's reset after posting) builds this view
  // again without an update, so creation tells the listeners too.
  return new Plugin({ view: (view) => { queueMicrotask(() => notify(view)); return { update: notify } } })
}

/** Which of the row's formatting applies at the selection: a mark on all of the
 *  selected text (or stored at the caret), and the list the caret's item is in. */
export function formattingAt(state: EditorState): Set<string> {
  const { marks, nodes } = schema
  const { empty, $from, ranges } = state.selection
  // Every range: a table's cell selection is one per cell, not the span between its corners.
  const on = (type: MarkType) => empty ? !!type.isInSet(state.storedMarks ?? $from.marks())
    : ranges.every((r) => rangeAll(state, r.$from.pos, r.$to.pos, type)) && ranges.some((r) => hasText(state, r.$from.pos, r.$to.pos))
  const out = new Set<string>()
  if (on(marks.strong)) out.add('bold')
  if (on(marks.em)) out.add('italic')
  if (on(marks.link)) out.add('link')
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d)
    if (node.type !== nodes.list_item) continue
    const list = $from.node(d - 1)
    if (list.type === nodes.bullet_list) out.add(node.attrs.checked === null ? 'bullet' : 'checklist')
    break
  }
  return out
}

// Every text node of [from, to) carries the mark (a selection over plain text and bold is not bold).
function rangeAll(state: EditorState, from: number, to: number, type: MarkType): boolean {
  let all = true
  state.doc.nodesBetween(from, to, (node) => {
    if (node.isText && !type.isInSet(node.marks)) all = false
  })
  return all
}

function hasText(state: EditorState, from: number, to: number): boolean {
  let seen = false
  state.doc.nodesBetween(from, to, (node) => { if (node.isText) seen = true })
  return seen
}

/** Marks the editor `is-empty` (with data-placeholder) so CSS can show a hint. */
function placeholder(text: string): Plugin {
  return new Plugin({
    props: { attributes: (state): Record<string, string> => (text && isEmpty(state.doc) ? { class: 'is-empty', 'data-placeholder': text } : {}) },
  })
}

/** Backspace right after a link node (or Delete right before one) removes the whole link (note-links D3). */
export function deleteRef(dir: -1 | 1): Command {
  return (state, dispatch) => {
    const { $from, empty } = state.selection
    if (!empty) return false
    const node = dir < 0 ? $from.nodeBefore : $from.nodeAfter
    if (node?.type !== schema.nodes.ref) return false
    if (dispatch) dispatch(state.tr.delete(dir < 0 ? $from.pos - node.nodeSize : $from.pos, dir < 0 ? $from.pos : $from.pos + node.nodeSize).scrollIntoView())
    return true
  }
}

/** Meta of the transaction that inserted a link and the space after it: the space's position. */
export const linkSpaceKey = new PluginKey<number | null>('link-space')
const LINK_PUNCT = new Set(['.', ',', ';', ':', '!', '?', ')'])

/**
 * Punctuation typed right after the space a link was inserted with takes that
 * space's place ("Renovation." not "Renovation ."), note-links D3. Only that space,
 * only with the caret directly after it, and only until the next change; one Undo
 * brings the space back.
 */
export function linkSpacePlugin(): Plugin<number | null> {
  return new Plugin<number | null>({
    key: linkSpaceKey,
    state: {
      init: () => null,
      apply: (tr, prev) => {
        const meta = tr.getMeta(linkSpaceKey) as number | undefined
        if (meta !== undefined) return meta
        return tr.docChanged ? null : prev
      },
    },
    props: {
      handleTextInput(view, from, to, text) {
        const at = linkSpaceKey.getState(view.state)
        if (at === null || at === undefined || from !== to || from !== at + 1 || !LINK_PUNCT.has(text)) return false
        const $at = view.state.doc.resolve(at)
        if (view.state.doc.textBetween(at, at + 1) !== ' ' || $at.nodeBefore?.type !== schema.nodes.ref) return false
        view.dispatch(closeHistory(view.state.tr).insertText(text, at, at + 1))
        return true
      },
    },
  })
}

/** "```" (and a language) then Enter on its own line starts a code block. */
export const fenceOnEnter: Command = (state, dispatch) => {
  const { $from, empty } = state.selection
  if (!empty || $from.parent.type !== schema.nodes.paragraph || $from.parentOffset !== $from.parent.content.size) return false
  const m = /^```([\w+#-]*)$/.exec($from.parent.textContent)
  if (!m) return false
  if (dispatch) {
    const tr = state.tr.delete($from.start(), $from.end())
    dispatch(tr.setBlockType($from.start(), $from.start(), schema.nodes.code_block, { lang: m[1] }).scrollIntoView())
  }
  return true
}

/**
 * A table or an image at the end of the document gets an empty paragraph after
 * it, so the caret can always move below it (an empty paragraph is not projected).
 */
export function trailingParagraph(): Plugin {
  return new Plugin({
    appendTransaction: (trs, _old, state) => {
      if (!trs.some((tr) => tr.docChanged)) return null
      const last = state.doc.lastChild
      if (!last || (last.type !== schema.nodes.table && last.type !== schema.nodes.image)) return null
      return state.tr.insert(state.doc.content.size, schema.nodes.paragraph.create()).setMeta('addToHistory', false)
    },
  })
}

/** Every plugin of the notes editor. */
export function plugins(hooks: EditorHooks): Plugin[] {
  const { nodes, marks } = schema
  const notify = hooks.notify ?? (() => {})
  const undoAndTell: Command = (state, dispatch, view) => {
    const before = undoDepth(state)
    const done = undo(state, dispatch, view)
    if (done && dispatch) hooks.onUndo?.(before)
    return done
  }
  const lineBreak: Command = chainCommands(exitCode, (state, dispatch) => {
    if (dispatch) dispatch(state.tr.replaceSelectionWith(nodes.hard_break.create()).scrollIntoView())
    return true
  })
  return [
    placeholder(hooks.placeholder ?? ''),
    sizeLimit(hooks.size),
    ...(hooks.suggest ? [suggestPlugin(hooks.suggest)] : []),
    linkSpacePlugin(),
    bareLinksPlugin(),
    rules(),
    // Before tables and the gap cursor: the first press at a span's end steps out of it (#2914).
    keymap(stepOutKeys),
    ...tablePlugins(),
    // notes-writing D6: where a drag will land, and a caret beside a table, image or code block.
    dropCursor({ width: 2, color: false, class: 'editor-dropcursor' }),
    gapCursor(),
    markersPlugin(),
    calloutsPlugin(),
    lineMarksPlugin(),
    taskLinePlugin(),
    highlightPlugin(),
    trailingParagraph(),
    viewUpdates(),
    keymap({
      'Mod-z': undoAndTell, 'Mod-Shift-z': redo, 'Mod-y': redo,
      'Mod-b': toggleMark(marks.strong), 'Mod-i': toggleMark(marks.em), 'Mod-Shift-x': toggleMark(marks.strike),
      'Mod-e': toggleMark(marks.code), 'Mod-k': linkCommand(hooks.askLink),
      'Mod-Alt-0': setBlockType(nodes.paragraph),
      'Mod-Alt-1': setBlockType(nodes.heading, { level: 1 }), 'Mod-Alt-2': setBlockType(nodes.heading, { level: 2 }),
      'Mod-Alt-3': setBlockType(nodes.heading, { level: 3 }),
      'Mod-Shift-8': wrapInBulletList, 'Mod-Shift-7': wrapInList(nodes.ordered_list), 'Mod-Shift-9': wrapInCheckList,
      'Mod-Enter': toggleCheck,
      'Mod-Shift-Enter': hooks.makeSubtask ?? (() => false),
      'Mod-Shift-o': () => hooks.outline?.() ?? false,
      'Mod-Shift-m': () => hooks.source?.() ?? false,
      Enter: chainCommands(newlineInCode, fenceOnEnter, splitListItem(nodes.list_item)),
      Tab: chainCommands(tableTab(notify), sinkListItem(nodes.list_item)),
      'Shift-Tab': chainCommands(tableShiftTab, liftListItem(nodes.list_item)),
      'Shift-Enter': lineBreak,
      // notes-writing D2: Backspace right after an input rule gives the typed characters back.
      Backspace: chainCommands(undoInputRule, deleteRef(-1)), Delete: deleteRef(1),
      Escape: () => {
        hooks.onEscape()
        return true
      },
    }),
    keymap(baseKeymap),
    history(),
  ]
}

/** A fresh editor state for a model. */
export function createState(nodes: RNode[], hooks: EditorHooks): EditorState {
  const state = EditorState.create({ doc: modelToPm(nodes), plugins: plugins(hooks) })
  const last = state.doc.lastChild
  // Room after a closing table or image (see trailingParagraph).
  if (last && (last.type === schema.nodes.table || last.type === schema.nodes.image)) {
    return state.apply(state.tr.insert(state.doc.content.size, schema.nodes.paragraph.create()).setMeta('addToHistory', false))
  }
  return state
}

/**
 * Pasted plain text is read as Markdown, so pasting a formatted note keeps its
 * structure. A pasted web address (an image's too) stays the bare address, which
 * reads as a link (bare-links D2), never an embed: the app loads nothing from other
 * sites (editor-everywhere D5).
 */
export function markdownSlice(text: string): Slice {
  const url = text.trim()
  if (/^https?:\/\/\S+$/i.test(url) && safeHref(url)) {
    return new Slice(Fragment.from(schema.text(url)), 0, 0)
  }
  const doc = modelToPm(parseMarkdown(text))
  return new Slice(Fragment.from(doc.content), 1, 1)
}

/**
 * Cmd/Ctrl+Shift+V (notes-writing D4): the text as typed, one paragraph a line,
 * never read as Markdown.
 */
export function plainSlice(text: string): Slice {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const paras = lines.map((l) => schema.nodes.paragraph.create(null, l ? schema.text(l) : null))
  return new Slice(Fragment.from(paras), 1, 1)
}

/** The editor's reading of pasted plain text: Markdown, or as typed with Shift held. */
export function pastedText(text: string, plain: boolean): Slice {
  return plain ? plainSlice(text) : markdownSlice(text)
}

/**
 * Insert block nodes (images) at the selection; inside a table, after the table,
 * since a cell holds text only and splitting the table would break it in two.
 */
export function insertBlocks(state: EditorState, nodes: PMNode[]): Transaction {
  const { $from } = state.selection
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type === schema.nodes.table) return state.tr.insert($from.after(d), nodes)
  }
  let tr = state.tr
  for (const n of [...nodes].reverse()) tr = tr.replaceSelectionWith(n)
  return tr
}

/**
 * In a read-only note, the app links the viewer may open take focus as links, so
 * Enter opens them (app-links D3); an editable note keeps the caret's rules.
 */
export function appLinkStops(doc: PMNode): Decoration[] {
  const out: Decoration[] = []
  doc.descendants((node, pos) => {
    const href = node.isText ? node.marks.find((m) => m.type.name === 'link')?.attrs.href : undefined
    if (typeof href === 'string' && isAppLink(href) && canOpenAppLink(href)) out.push(Decoration.inline(pos, pos + node.nodeSize, { tabindex: '0', role: 'link' }))
  })
  return out
}

/** The address of the link at a DOM node of the editor, read from the document, never from the page. */
export function linkHrefAt(view: EditorView, el: Node): string {
  try {
    const $pos = view.state.doc.resolve(view.posAtDOM(el, 0))
    const mark = [...$pos.marks(), ...($pos.nodeAfter?.marks ?? [])].find((m) => m.type.name === 'link')
    return typeof mark?.attrs.href === 'string' ? mark.attrs.href : ''
  } catch {
    return ''
  }
}
