// The editor's commands (OpenSpec change editor-everywhere, design D9): one list
// behind the `/` menu, the touch toolbar's More menu and the table's context
// menu, so every action is reachable from the keyboard and works the same in
// the notes and in the comment composer. Lazy chunk only.
import { setBlockType, toggleMark, wrapIn } from 'prosemirror-commands'
import { Fragment } from 'prosemirror-model'
import { liftListItem, sinkListItem, wrapInList } from 'prosemirror-schema-list'
import { TextSelection, type Command, type EditorState } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import { formatDate } from '../lib/dates'
import { checkLinesIn } from '../lib/editorNotes'
import { insertTable, isInTable, TABLE_COMMANDS } from '../lib/editorTables'
import { linkCommand, schema, wrapInBulletList, wrapInCheckList } from '../lib/richtextEditor'
import { logicalToday } from '../lib/dates'
import type { Suggest } from '../lib/editorSuggest'
import type { LinkCandidate } from '../lib/linkPicker'
import { t } from '../lib/i18n'
import type { IconName } from '../ui'

/** What a command may use besides the editor. */
export interface CommandEnv {
  /** The notes of a task: Make subtask is offered (elsewhere Make tasks, with `makeSubtask`). */
  notes: boolean
  /** Members to mention (a shared project). */
  members: boolean
  askLink: (current: string) => string | null | Promise<string | null>
  /** Choose an image file and embed it (notes and comments of a task). */
  pickImage?: () => void
  makeSubtask?: Command
  /** Record a voice note into this note (voice-notes-capture D1). */
  record?: () => void
  /** Scan text from a photo into this note (scan-to-note). */
  scan?: () => void
  /** Make habits from check-list lines (a project or standalone note while Habits is on; habit-notes D5). */
  makeHabits?: Command
  notify: (message: string) => void
  /** The `[[` picker and Link to… (notes only, never read-only; note-links D3). */
  linkTo?: LinkPickerEnv
  /** Make a project from the note's headings and lists (a standalone note; note-to-plan D1). */
  plan?: { available: (view: EditorView) => boolean; run: (view: EditorView) => void }
  /** Comment on the selected passage (a standalone note of a shared project; note-passage-comments D2). */
  comment?: () => void
  /** The note's Markdown source (notes only; note-markdown-source D4). */
  source?: () => void
}

/** What the link picker reads and does (the notes editor supplies it). */
export interface LinkPickerEnv {
  candidates: (query: string) => LinkCandidate[]
  /** Replace the typed `[[text` with a link to the item. */
  insert: (view: EditorView, s: Suggest, item: LinkCandidate) => void
  /** Create a note titled `title` and link it, in one batch with one Undo. */
  create: (view: EditorView, s: Suggest, title: string) => void
}

export interface EditorCommand {
  id: string
  label: string
  icon: IconName
  /** Extra words the `/` filter matches. */
  keywords?: string
  available?: (view: EditorView, env: CommandEnv) => boolean
  run: (view: EditorView, env: CommandEnv) => void
}

const exec = (cmd: Command) => (view: EditorView) => {
  cmd(view.state, view.dispatch, view)
  view.focus()
}

/** A heading of `level` on the caret's line, or normal text again when the line already is one (a second tap takes it off). */
const toggleHeading = (level: number): Command => (state, dispatch, view) => {
  const line = state.selection.$from.parent
  const on = line.type === schema.nodes.heading && line.attrs.level === level
  return setBlockType(on ? schema.nodes.paragraph : schema.nodes.heading, on ? null : { level })(state, dispatch, view)
}

/** The caret's line is a heading or a code block that can become normal text. */
const isOffParagraph = (state: EditorState) =>
  state.selection.$from.parent.type !== schema.nodes.paragraph && setBlockType(schema.nodes.paragraph)(state)

/** Examples a new formula or diagram block starts with (note-math-diagrams): short, and drawn at once. */
export const FORMULA_EXAMPLE = 'a^2 + b^2 = c^2'
export const DIAGRAM_EXAMPLE = 'flowchart LR\n  A[Start] --> B[Next] --> C[Done]'

/**
 * Inserts a code block of `lang` holding `example` (note-math-diagrams): it takes the
 * place of an empty line, else it goes after the caret's block. The caret lands in it.
 */
const insertDrawing = (lang: string, example: string): Command => (state, dispatch) => {
  const node = schema.nodes.code_block.create({ lang }, schema.text(example))
  const { $from } = state.selection
  const empty = $from.parent.isTextblock && $from.parent.content.size === 0 && $from.depth > 0
  const at = empty ? $from.before() : $from.after()
  if (!dispatch) return true
  const tr = empty ? state.tr.replaceWith(at, $from.after(), node) : state.tr.insert(at, node)
  dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 1 + example.length)).scrollIntoView())
  return true
}

/**
 * Makes the caret's line a callout of `kind` (note-callouts): the line goes into a
 * quote led by its marker, `[!NOTE]` and the like, and the caret stays at its end.
 */
const makeCallout = (kind: string): Command => (state, dispatch) => {
  const { $from } = state.selection
  const line = $from.parent
  if (!line.isTextblock || line.type !== schema.nodes.paragraph || $from.depth < 1) return false
  if (!dispatch) return true
  const marker = `[!${kind.toUpperCase()}]\n`
  const para = schema.nodes.paragraph.create(line.attrs, Fragment.from(schema.text(marker)).append(line.content))
  const quote = schema.nodes.blockquote.create(null, para)
  const from = $from.before()
  const tr = state.tr.replaceWith(from, $from.after(), quote)
  dispatch(tr.setSelection(TextSelection.create(tr.doc, from + 2 + para.content.size)).scrollIntoView())
  return true
}

/** Ask for an address: with a selection it links the text, else it inserts the address as a link. */
function link(view: EditorView, env: CommandEnv): void {
  if (!view.state.selection.empty) {
    exec(linkCommand(env.askLink))(view)
    return
  }
  void Promise.resolve(env.askLink('')).then((href) => {
    const url = href?.trim()
    if (!url || view.isDestroyed) return
    const mark = schema.marks.link.create({ href: url })
    view.dispatch(view.state.tr.replaceSelectionWith(schema.text(url, [mark]), false).scrollIntoView())
    view.focus()
  })
}

/** Today in the user's date format, as text. */
function insertDate(view: EditorView): void {
  const text = formatDate(logicalToday(), 'long')
  view.dispatch(view.state.tr.insertText(text).scrollIntoView())
  view.focus()
}

const tableLabel = (id: string): { label: string; icon: IconName } => ({
  'row-before': { label: t('Add row above'), icon: 'arrow-up' as IconName },
  'row-after': { label: t('Add row below'), icon: 'arrow-down' as IconName },
  'col-before': { label: t('Add column before'), icon: 'arrow-left' as IconName },
  'col-after': { label: t('Add column after'), icon: 'arrow-right' as IconName },
  'delete-row': { label: t('Delete row'), icon: 'minus' as IconName },
  'delete-col': { label: t('Delete column'), icon: 'minus' as IconName },
  'toggle-header': { label: t('Header row on or off'), icon: 'table' as IconName },
  'delete-table': { label: t('Delete table'), icon: 'trash-2' as IconName },
})[id] ?? { label: id, icon: 'table' }

/** The table's row and column commands (only while the caret is in a table). */
export function tableCommands(): EditorCommand[] {
  return TABLE_COMMANDS.map((c) => ({
    id: `table.${c.id}`, ...tableLabel(c.id), keywords: 'table row column',
    available: (view) => isInTable(view.state),
    run: (view, env) => exec(c.command(env.notify))(view),
  }))
}

/** The caret on a check-list line, or a selection holding some (Make subtask, Make tasks, Make habits). */
const onCheckLines = (view: EditorView) => checkLinesIn(view.state).lines.length > 0

/** Every command, in menu order. */
export function editorCommands(): EditorCommand[] {
  const { nodes, marks } = schema
  return [
    { id: 'h1', label: t('Heading 1'), icon: 'heading-1', keywords: 'title h1', run: exec(toggleHeading(1)) },
    { id: 'h2', label: t('Heading 2'), icon: 'heading-2', keywords: 'h2', run: exec(toggleHeading(2)) },
    { id: 'h3', label: t('Heading 3'), icon: 'heading-3', keywords: 'h3', run: exec(toggleHeading(3)) },
    // Back from a heading or a code block without a keyboard (Ctrl+Alt+0 elsewhere).
    { id: 'paragraph', label: t('Normal text'), icon: 'pilcrow', keywords: 'paragraph plain body text', available: (view) => isOffParagraph(view.state), run: exec(setBlockType(nodes.paragraph)) },
    { id: 'bullet', label: t('Bullet list'), icon: 'list', keywords: 'ul unordered', run: exec(wrapInBulletList) },
    { id: 'numbered', label: t('Numbered list'), icon: 'list-ordered', keywords: 'ol ordered', run: exec(wrapInList(nodes.ordered_list)) },
    { id: 'checklist', label: t('Checklist'), icon: 'list-checks', keywords: 'todo check task', run: exec(wrapInCheckList) },
    // Tab and Shift-Tab without a keyboard (GitHub issue 1477): only where the line can move.
    { id: 'indent', label: t('Indent'), icon: 'arrow-right', keywords: 'tab nest sink', available: (view) => sinkListItem(nodes.list_item)(view.state), run: exec(sinkListItem(nodes.list_item)) },
    { id: 'outdent', label: t('Outdent'), icon: 'arrow-left', keywords: 'shift tab lift unnest', available: (view) => liftListItem(nodes.list_item)(view.state), run: exec(liftListItem(nodes.list_item)) },
    { id: 'table', label: t('Table'), icon: 'table', keywords: 'grid', available: (view) => !isInTable(view.state), run: exec(insertTable(2, 2)) },
    ...tableCommands(),
    { id: 'quote', label: t('Quote'), icon: 'text-quote', keywords: 'blockquote', run: exec(wrapIn(nodes.blockquote)) },
    { id: 'code', label: t('Code block'), icon: 'code', keywords: 'pre fence', run: exec(setBlockType(nodes.code_block)) },
    { id: 'callout', label: t('Callout'), icon: 'info', keywords: 'note box admonition alert info', run: exec(makeCallout('note')) },
    { id: 'callout-tip', label: t('Tip'), icon: 'lightbulb', keywords: 'callout box hint', run: exec(makeCallout('tip')) },
    { id: 'callout-warning', label: t('Warning'), icon: 'triangle-alert', keywords: 'callout box caution danger', run: exec(makeCallout('warning')) },
    { id: 'formula', label: t('Formula'), icon: 'sigma', keywords: 'math latex tex equation katex', run: exec(insertDrawing('math', FORMULA_EXAMPLE)) },
    { id: 'diagram', label: t('Diagram'), icon: 'workflow', keywords: 'mermaid flowchart chart sequence gantt', run: exec(insertDrawing('mermaid', DIAGRAM_EXAMPLE)) },
    { id: 'link', label: t('Link'), icon: 'link', keywords: 'url address', run: link },
    {
      id: 'linkto', label: t('Link to…'), icon: 'link', keywords: 'note task project reference wiki', available: (_v, env) => !!env.linkTo,
      run: (view) => {
        view.dispatch(view.state.tr.insertText('[['))
        view.focus()
      },
    },
    {
      // Another note shown in place (note-embeds D4): `![[` opens the picker over notes.
      id: 'embed', label: t('Embed note…'), icon: 'notebook-pen', keywords: 'embed transclude include show note section', available: (_v, env) => !!env.linkTo,
      run: (view) => {
        const { $from } = view.state.selection
        const after = $from.parentOffset > 0 && !/\s$/.test($from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc'))
        view.dispatch(view.state.tr.insertText(after ? ' ![[' : '![['))
        view.focus()
      },
    },
    { id: 'image', label: t('Image'), icon: 'image', keywords: 'picture photo screenshot', available: (_v, env) => !!env.pickImage, run: (_v, env) => env.pickImage?.() },
    { id: 'scan', label: t('Scan text'), icon: 'camera', keywords: 'scan photo camera ocr text recognise picture document receipt whiteboard', available: (_v, env) => !!env.scan, run: (_v, env) => env.scan?.() },
    { id: 'record', label: t('Recording'), icon: 'mic', keywords: 'voice audio record speak memo', available: (_v, env) => !!env.record, run: (_v, env) => env.record?.() },
    { id: 'date', label: t('Date'), icon: 'calendar-days', keywords: 'today', run: insertDate },
    {
      id: 'mention', label: t('Mention'), icon: 'at-sign', keywords: 'member person', available: (_v, env) => env.members,
      run: (view) => {
        view.dispatch(view.state.tr.insertText('@'))
        view.focus()
      },
    },
    {
      id: 'subtask', label: t('Make subtask'), icon: 'corner-down-right', keywords: 'task',
      available: (view, env) => env.notes && !!env.makeSubtask && onCheckLines(view),
      run: (view, env) => env.makeSubtask && exec(env.makeSubtask)(view),
    },
    {
      // In a project or standalone note the same command makes tasks (note-checklist-tasks D1).
      id: 'tasks', label: t('Make tasks'), icon: 'circle-check-big', keywords: 'task todo action',
      available: (view, env) => !env.notes && !!env.makeSubtask && onCheckLines(view),
      run: (view, env) => env.makeSubtask && exec(env.makeSubtask)(view),
    },
    {
      id: 'habits', label: t('Make habits'), icon: 'leaf', keywords: 'habit routine daily',
      available: (view, env) => !env.notes && !!env.makeHabits && onCheckLines(view),
      run: (view, env) => env.makeHabits && exec(env.makeHabits)(view),
    },
    { id: 'plan', label: t('Make a project'), icon: 'kanban', keywords: 'plan sections tasks project board', available: (view, env) => !!env.plan?.available(view), run: (view, env) => env.plan?.run(view) },
    { id: 'comment', label: t('Comment'), icon: 'message-circle', keywords: 'note remark review discuss', available: (view, env) => !!env.comment && !view.state.selection.empty, run: (_v, env) => env.comment?.() },
    { id: 'markdown', label: t('Markdown'), icon: 'code', keywords: 'source md plain text', available: (_v, env) => !!env.source, run: (_v, env) => env.source?.() },
    { id: 'bold', label: t('Bold'), icon: 'bold', available: () => false, run: exec(toggleMark(marks.strong)) },
    { id: 'italic', label: t('Italic'), icon: 'italic', available: () => false, run: exec(toggleMark(marks.em)) },
    { id: 'strike', label: t('Strikethrough'), icon: 'strikethrough', keywords: 'strike', run: exec(toggleMark(marks.strike)) },
  ]
}

/** The commands the `/` menu offers for what was typed after the slash. */
export function filterCommands(all: EditorCommand[], query: string, view: EditorView, env: CommandEnv): EditorCommand[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return all.filter((c) => {
    if (c.available && !c.available(view, env)) return false
    const names = [...c.label.toLowerCase().split(/\s+/), ...(c.keywords ?? '').split(' ')]
    // Every typed word starts a word of the label or a keyword.
    return words.every((q) => names.some((w) => w.startsWith(q)))
  })
}
