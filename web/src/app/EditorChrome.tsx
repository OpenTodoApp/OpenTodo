// What the rich-text editor shows around itself (OpenSpec change
// editor-everywhere, design D7, D9): the `/` command menu and the `@` member
// list (a listbox at the caret driven by the editor's suggest plugin), the
// table's context menu, limit notices, and on touch screens a row of
// formatting controls. Shared by the notes and the comment composer; lazy chunk.
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import type { EditorView } from 'prosemirror-view'
import { mentionCandidates, mentionToken, type MentionTarget } from '../lib/comments'
import { insertMention } from '../lib/editorNotes'
import { dismissSuggest, type Suggest, type SuggestBridge } from '../lib/editorSuggest'
import { formattingAt, onViewUpdate, schema } from '../lib/richtextEditor'
import { caretAfterMark } from '../lib/editorMarkers'
import { t } from '../lib/i18n'
import { Icon, IconButton, type IconName, Menu, MenuItem, Popover, useAnchored, useMediaQuery } from '../ui'
import { editorCommands, filterCommands, tableCommands, type CommandEnv, type EditorCommand } from './editorCommands'
import { MentionOption } from './task-detail/MentionOption'
import { offersNewNote, type LinkCandidate } from '../lib/linkPicker'
import { LinkOption, linkGroupLabel } from './LinkOption'
import { inlineKey } from '../lib/direction'

// A person or a workspace group (group-mentions D4).
type Member = MentionTarget
const MAX_ITEMS = 8
type Item = { kind: 'command'; cmd: EditorCommand } | { kind: 'member'; m: Member } | { kind: 'link'; c: LinkCandidate } | { kind: 'new'; title: string }

export interface ChromeOptions {
  /** Unique id prefix for the list and its options. */
  id: string
  env: CommandEnv
  members: Member[]
  me: string | null
}

export interface EditorChrome {
  /** Pass to the editor's hooks. */
  bridge: SuggestBridge
  notify: (message: string) => void
  /** Open the table menu for a cell (right click, long press). */
  openTableMenu: (view: EditorView, cell: HTMLElement) => void
  /** The list, the table menu and the notice; render next to the editor. */
  overlays: ReactNode
}

export function useEditorChrome(o: ChromeOptions): EditorChrome {
  const opts = useRef(o)
  opts.current = o
  const [open, setOpen] = useState<{ s: Suggest; view: EditorView } | null>(null)
  const openRef = useRef(open)
  openRef.current = open
  const [active, setActive] = useState(0)
  const activeRef = useRef(0)
  activeRef.current = active
  const [message, setMessage] = useState<string | null>(null)
  const [tableMenu, setTableMenu] = useState<{ view: EditorView; anchor: { current: HTMLElement } } | null>(null)
  const commands = useMemo(() => editorCommands(), [])
  const items: Item[] = !open ? []
    // At most eight at a time, so the list never scrolls: typing narrows it.
    : open.s.kind === 'slash' ? filterCommands(commands, open.s.query, open.view, o.env).slice(0, MAX_ITEMS).map((cmd) => ({ kind: 'command' as const, cmd }))
      : open.s.kind === 'link' ? linkItems(o.env, open.s.query, !!open.s.embed)
        : mentionCandidates(o.members, open.s.query, o.me).map((m) => ({ kind: 'member' as const, m }))
  const itemsRef = useRef(items)
  itemsRef.current = items
  const listId = `${o.id}-suggest`

  const apply = (item: Item) => {
    const cur = openRef.current
    if (!cur) return
    const { s, view } = cur
    if (item.kind === 'member') {
      insertMention(view, s, { id: item.m.userId, token: mentionToken(item.m) })
      return
    }
    if (item.kind === 'link') return opts.current.env.linkTo?.insert(view, s, item.c)
    if (item.kind === 'new') return opts.current.env.linkTo?.create(view, s, item.title)
    view.dispatch(view.state.tr.delete(s.from, s.to))
    item.cmd.run(view, opts.current.env)
  }
  const applyRef = useRef(apply)
  applyRef.current = apply

  const bridge = useMemo<SuggestBridge>(() => ({
    mentions: () => opts.current.members.length > 0,
    links: () => !!opts.current.env.linkTo,
    onChange: (s, view) => {
      setOpen(s ? { s, view } : null)
      setActive(0)
    },
    onKey: (e) => {
      const list = itemsRef.current
      const cur = openRef.current
      if (!list.length || !cur) return false
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length)
        return true
      }
      if (e.key === 'Enter' || (e.key === 'Tab' && cur.s.kind === 'mention')) {
        applyRef.current(list[Math.min(activeRef.current, list.length - 1)])
        return true
      }
      if (e.key === 'Escape') {
        dismissSuggest(cur.view)
        return true
      }
      return false
    },
  }), [])

  // The editor announces the list it controls and the option in focus.
  const shown = open && items.length > 0
  useEffect(() => {
    const dom = open?.view.dom
    if (!dom || !shown) return
    dom.setAttribute('aria-controls', listId)
    dom.setAttribute('aria-activedescendant', `${listId}-${Math.min(active, items.length - 1)}`)
    return () => {
      dom.removeAttribute('aria-controls')
      dom.removeAttribute('aria-activedescendant')
    }
  }, [open, shown, active, items.length, listId])

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const notify = useMemo(() => (m: string) => {
    setMessage(m)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(null), 5000)
  }, [])
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const overlays = (
    <>
      {shown && <SuggestList id={listId} open={open} items={items} active={Math.min(active, items.length - 1)} onPick={apply} />}
      {tableMenu && (
        <Popover open onClose={() => setTableMenu(null)} anchor={tableMenu.anchor} label={t('Table')} role="menu" align="start" className="p-1">
          {tableCommands().filter((c) => c.available?.(tableMenu.view, o.env) ?? true).map((c) => (
            <MenuItem key={c.id} label={c.label} icon={c.icon} onSelect={() => { setTableMenu(null); c.run(tableMenu.view, opts.current.env) }} />
          ))}
        </Popover>
      )}
      <p role="status" className="text-meta text-warning empty:hidden">{message ?? ''}</p>
    </>
  )
  return { bridge, notify, openTableMenu: (view, cell) => setTableMenu({ view, anchor: { current: cell } }), overlays }
}

/** The link picker's rows: the matches grouped by kind, then New note "<text>" (note-links D3). */
function linkItems(env: CommandEnv, query: string, embed: boolean): Item[] {
  if (!env.linkTo) return []
  const rows = env.linkTo.candidates(query).filter((c) => !embed || c.kind === 'note')
  const items: Item[] = rows.map((c) => ({ kind: 'link' as const, c }))
  if (offersNewNote(query, rows)) items.push({ kind: 'new', title: query.trim() })
  return items
}

const itemKey = (item: Item): string => item.kind === 'command' ? item.cmd.id : item.kind === 'member' ? item.m.userId : item.kind === 'link' ? `${item.c.kind}:${item.c.id}` : 'new'

/** The `/`, `@` or `[[` list at the caret: a listbox; focus stays in the editor. */
function SuggestList({ id, open, items, active, onPick }: { id: string; open: { s: Suggest; view: EditorView }; items: Item[]; active: number; onPick: (item: Item) => void }) {
  // Below the caret, flipped above it near the bottom of the screen and kept 8 px inside it.
  const list = useRef<HTMLUListElement>(null)
  const caret = useMemo(() => ({ current: { contextElement: open.view.dom, getBoundingClientRect: () => caretRect(open.view, open.s.from) } }), [open.view, open.s.from])
  const pos = useAnchored(caret, caret, list, { placement: 'bottom-start', gap: 4, padding: 8 })
  const label = open.s.kind === 'slash' ? t('Commands') : open.s.kind === 'link' ? (open.s.embed ? t('Show a note here') : t('Link to')) : t('Mention a member')
  const link = open.s.kind === 'link'
  return (
    <ul ref={list} id={id} role="listbox" aria-label={label} className={`slash-menu fixed${link ? ' link-menu' : ''}`} style={{ /* physical: viewport coordinates */ left: pos?.left ?? 0, top: pos?.top ?? 0, opacity: pos ? 1 : 0 }} data-suggest={open.s.kind}>
      {items.map((item, i) => {
        const prev = items[i - 1]
        const group = item.kind === 'link' && (prev?.kind !== 'link' || prev.c.kind !== item.c.kind) ? linkGroupLabel(item.c.kind) : null
        return [
          group && <li key={`g:${item.kind === 'link' ? item.c.kind : ''}`} role="presentation" className="link-menu__group">{group}</li>,
          <li key={itemKey(item)} id={`${id}-${i}`} role="option" aria-selected={i === active}
            className="pop-option"
            onMouseDown={(e) => { e.preventDefault(); onPick(item) }}>
            {item.kind === 'command'
              ? <><Icon name={item.cmd.icon} size="sm" className="text-muted" />{item.cmd.label}</>
              : item.kind === 'member' ? <MentionOption m={item.m} />
                : item.kind === 'link' ? <LinkOption c={item.c} />
                  : <><Icon name="plus" size="sm" className="text-muted" /><span className="user-text truncate">{t('New note "{title}"', { title: item.title })}</span></>}
          </li>,
        ]
      })}
    </ul>
  )
}

/** The caret's box; without a layout (a test, a hidden editor) the editor's own. */
function caretRect(view: EditorView, pos: number) {
  try {
    const c = view.coordsAtPos(pos)
    return { x: c.left, y: c.top, left: c.left, right: c.left, top: c.top, bottom: c.bottom, width: 0, height: c.bottom - c.top }
  } catch {
    return view.dom.getBoundingClientRect()
  }
}

const ROW_COMMANDS: readonly { id: string; icon: IconName; label: () => string }[] = [
  { id: 'bold', icon: 'bold', label: () => t('Bold') },
  { id: 'italic', icon: 'italic', label: () => t('Italic') },
  { id: 'link', icon: 'link', label: () => t('Link') },
  { id: 'bullet', icon: 'list', label: () => t('Bullet list') },
  { id: 'checklist', icon: 'list-checks', label: () => t('Checklist') },
]

/**
 * The formatting row (rich-text-editing "Editing toolbar on touch screens"): on a
 * coarse pointer while the editor has focus, and on request whatever the pointer
 * (`always`: the Formatting toggle of notes and of the comment composer,
 * notes-toolbar-desktop D3). A toolbar with one Tab stop (D5): Left and Right move
 * between its controls, Home and End go to the first and last, Down opens More,
 * Escape returns to the editor with its selection; a command run from the row
 * puts focus back in the editor.
 */
export function EditorToolbar({ id, view, env, visible, onMenu, coarse: forced, always = false, insert, onLeave }: {
  /** The row's id, named by the Formatting toggle's aria-controls. */
  id?: string
  view: EditorView | null; env: CommandEnv; visible: boolean; onMenu: (open: boolean) => void
  /** Stories: show the touch row whatever the pointer. */
  coarse?: boolean
  /** Shown on request whatever the pointer and focus (the Formatting toggle, rich-comments D3, notes-toolbar-desktop D3). */
  always?: boolean
  /** A note page's Insert button at the row's start (notes-atlas D4: one toolbar; notes-sheets D6), given its tab index. */
  insert?: (tabIndex: number) => ReactNode
  /** Focus left the row for anything but the editor. */
  onLeave?: () => void
}) {
  const coarse = useMediaQuery('(pointer: coarse)') || !!forced
  // A phone's note page has Insert in the row: Bullet list moves to More so the row fits (notes-atlas D4, reflow).
  const narrow = useMediaQuery('(max-width: 639px)') && !!insert
  const ROW = narrow ? ROW_COMMANDS.filter((c) => c.id !== 'bullet') : ROW_COMMANDS
  const commands = useMemo(() => editorCommands(), [])
  // The control holding the row's one Tab stop: the last one focused.
  const [current, setCurrent] = useState(0)
  const row = useRef<HTMLDivElement>(null)
  // Re-read the pressed controls after every update of the editor (formatting-row-pressed).
  const [, setTick] = useState(0)
  const shown = !!view && (always || (coarse && visible))
  useEffect(() => (view && shown ? onViewUpdate(view, () => setTick((n) => n + 1)) : undefined), [view, shown])
  if (!view || !shown) return null
  const pressed = formattingAt(view.state)
  const byId = (cmdId: string) => commands.find((c) => c.id === cmdId) as EditorCommand
  // Focus goes back to the editor first, so the command sees its selection and typing continues.
  const run = (cmdId: string) => {
    if (!view.hasFocus()) view.focus()
    byId(cmdId).run(view, env)
    // Bold or italic on the line's last word: the caret goes after it, typing on plain (#2914).
    const type = cmdId === 'bold' ? schema.marks.strong : cmdId === 'italic' ? schema.marks.em : null
    const after = type && caretAfterMark(view.state, type)
    if (after) view.dispatch(after)
  }
  const more = commands.filter((c) => !ROW.some((r) => r.id === c.id) && (c.available ? c.available(view, env) : true))
  const items = () => Array.from(row.current?.querySelectorAll<HTMLElement>('[data-toolbar-item]') ?? [])
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Keys from the More menu's panel (a portal) bubble here through React: they are not the row's.
    const list = items()
    const target = e.target as HTMLElement
    const at = list.indexOf(target)
    if (at < 0) return
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      view.focus()
      return
    }
    if (e.key === 'ArrowDown' && target.hasAttribute('data-toolbar-more')) {
      e.preventDefault()
      target.click()
      return
    }
    const next = inlineKey(e) === 'ArrowRight' ? (at + 1) % list.length
      : inlineKey(e) === 'ArrowLeft' ? (at + list.length - 1) % list.length
        : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : null
    if (next === null) return
    e.preventDefault()
    setCurrent(next)
    list[next].focus()
  }
  const first = insert ? 1 : 0
  const tab = (i: number) => (i === Math.min(current, ROW.length + first) ? 0 : -1)
  return (
    // Buttons keep the editor's focus and selection: a press never moves focus.
    <div ref={row} id={id} role="toolbar" aria-label={t('Formatting')} className="editor-toolbar" data-editor-toolbar
      onMouseDown={(e) => e.preventDefault()} onKeyDown={onKeyDown}
      onFocus={(e) => { const i = items().indexOf(e.target as HTMLElement); if (i >= 0) setCurrent(i) }}
      onBlur={(e) => { const to = e.relatedTarget as Node | null; if (onLeave && to && !e.currentTarget.contains(to) && !view.dom.contains(to)) onLeave() }}>
      {insert?.(tab(0))}
      {ROW.map((c, i) => (
        <IconButton key={c.id} icon={c.icon} size="sm" label={c.label()} tabIndex={tab(first + i)} data-toolbar-item="" aria-pressed={pressed.has(c.id)} onClick={() => run(c.id)} />
      ))}
      <Menu label={t('More formatting')} kind="menu" align="end" onOpenChange={onMenu} trigger={<Icon name="ellipsis" size="sm" />} triggerClassName="ui-btn ui-btn--icon ui-btn--ghost ui-btn--sm"
        triggerProps={{ tabIndex: tab(first + ROW.length), 'data-toolbar-item': '', 'data-toolbar-more': '' }}>
        {more.map((c) => <MenuItem key={c.id} label={c.label} icon={c.icon} onSelect={() => {
          c.run(view, env)
          // The menu gives focus back to its button as it closes; the editor takes it after that.
          setTimeout(() => {
            const active = document.activeElement
            if (!view.isDestroyed && (!active || active === document.body || row.current?.contains(active))) view.focus()
          }, 0)
        }} />)}
      </Menu>
    </div>
  )
}

/** A table cell's own menu (right click): rows, columns, header, delete. */
export function openCellMenu(view: EditorView, event: MouseEvent, open: (view: EditorView, cell: HTMLElement) => void): boolean {
  const cell = (event.target as HTMLElement).closest('td, th') as HTMLElement | null
  if (!cell) return false
  event.preventDefault()
  open(view, cell)
  return true
}
