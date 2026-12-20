// The Insert bar of a standalone note (OpenSpec change notes-studio, design D2): the
// blocks a note can hold, named, over its text, so nobody has to know "/" to find them.
// Each button runs the editor command of that name; More lists every command available
// at the caret as a grid (a sheet on a phone). Lives in the editor's lazy chunk.
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { EditorView } from 'prosemirror-view'
import { t } from '../../lib/i18n'
import { inlineKey } from '../../lib/direction'
import { Dialog, Icon, Tooltip, useMediaQuery } from '../../ui'
import { editorCommands, type CommandEnv, type EditorCommand } from '../editorCommands'

/** The bar's commands, in order; the embed goes by the shorter name Note. */
export const BAR_COMMANDS = ['h2', 'checklist', 'callout', 'formula', 'diagram', 'table', 'embed', 'image', 'record'] as const
/** Commands More leaves out: marks (the formatting row has them), list moves, and actions that make other items. */
const NOT_BLOCKS = new Set(['bold', 'italic', 'strike', 'indent', 'outdent', 'markdown', 'link', 'subtask', 'tasks', 'habits', 'plan', 'comment'])

const labelOf = (c: EditorCommand) => (c.id === 'embed' ? t('Note') : c.label)

export function InsertBar({ view, env }: { view: EditorView | null; env: CommandEnv }) {
  const commands = useMemo(() => editorCommands(), [])
  const [more, setMore] = useState(false)
  const row = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(0)
  // The bar keeps one line and never scrolls (D2): every name when they fit; with a mouse,
  // icons named in their tooltips; else as many names as fit, the rest waiting in More.
  const coarse = useMediaQuery('(pointer: coarse)')
  const [mode, setMode] = useState<{ icons: boolean; fit: number | null }>({ icons: false, fit: null })
  const named = useRef<number[]>([])
  useLayoutEffect(() => {
    const el = row.current
    if (!el) return
    const measure = () => {
      const buttons = [...el.querySelectorAll<HTMLElement>('[data-insert-item]')]
      // The named widths, read while the names show (the first drawing shows them all).
      if (!el.hasAttribute('data-compact')) buttons.forEach((b) => { const i = Number(b.dataset.insertIndex); if (b.offsetWidth) named.current[i] = b.offsetWidth + 2 })
      const style = getComputedStyle(el)
      const room = el.clientWidth - parseFloat(style.paddingInlineStart) - parseFloat(style.paddingInlineEnd)
      const widths = named.current
      const more = widths[widths.length - 1] ?? 0
      const blocks = widths.slice(0, -1)
      if (blocks.reduce((a, w) => a + w, more) <= room) return setMode({ icons: false, fit: null })
      if (!coarse && blocks.length * 34 + more <= room) return setMode({ icons: true, fit: null })
      let used = more
      let fit = 0
      while (fit < blocks.length && used + blocks[fit] <= room) used += blocks[fit++]
      setMode({ icons: false, fit })
    }
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [coarse, view])
  const compact = mode.icons
  if (!view) return null
  const offered = BAR_COMMANDS.map((id) => commands.find((c) => c.id === id)).filter((c): c is EditorCommand => !!c && (c.available ? c.available(view, env) : true))
  const shown = mode.fit === null ? offered : offered.slice(0, mode.fit)
  // Focus goes back to the editor first, so the command sees its selection.
  const run = (c: EditorCommand) => {
    if (!view.hasFocus()) view.focus()
    c.run(view, env)
  }
  const items = () => Array.from(row.current?.querySelectorAll<HTMLElement>('[data-insert-item]') ?? [])
  // One Tab stop (as the formatting row): Left and Right move, Home and End jump, Escape returns to the text.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = items()
    const at = list.indexOf(e.target as HTMLElement)
    if (at < 0) return
    if (e.key === 'Escape') { e.preventDefault(); view.focus(); return }
    const next = inlineKey(e) === 'ArrowRight' ? (at + 1) % list.length
      : inlineKey(e) === 'ArrowLeft' ? (at + list.length - 1) % list.length
        : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : null
    if (next === null) return
    e.preventDefault()
    setCurrent(next)
    list[next].focus()
  }
  const blocks = more ? commands.filter((c) => !NOT_BLOCKS.has(c.id) && (c.available ? c.available(view, env) : true)) : []
  return (
    <>
      <div ref={row} role="toolbar" aria-label={t('Insert')} className="notes-insert" data-notes-insert data-compact={compact || mode.fit !== null || undefined}
        onMouseDown={(e) => e.preventDefault()} onKeyDown={onKeyDown}>
        {shown.map((c, i) => (
          compact
            ? (
              <Tooltip key={c.id} label={labelOf(c)}>
                <button type="button" className="notes-insert__item" aria-label={labelOf(c)} tabIndex={i === current ? 0 : -1} data-insert-item={c.id} data-insert-index={i} onClick={() => run(c)}>
                  <Icon name={c.icon} size="sm" />
                </button>
              </Tooltip>
            )
            : (
              <button key={c.id} type="button" className="notes-insert__item" tabIndex={i === current ? 0 : -1} data-insert-item={c.id} data-insert-index={i} onClick={() => run(c)}>
                <Icon name={c.icon} size="sm" />{labelOf(c)}
              </button>
            )
        ))}
        <button type="button" className="notes-insert__item" tabIndex={current >= shown.length ? 0 : -1} aria-haspopup="dialog" data-insert-item="more" data-insert-index={offered.length} onClick={() => setMore(true)}>
          <Icon name="blocks" size="sm" />{t('More')}
        </button>
      </div>
      {more && (
        <Dialog title={t('Insert')} placement="sheet" size="lg" onClose={() => { setMore(false); view.focus() }} testId="insert-dialog">
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {blocks.map((c) => (
              <li key={c.id}>
                <button type="button" className="notes-insert__tile" data-insert-block={c.id}
                  onClick={() => { setMore(false); view.focus(); c.run(view, env) }}>
                  <Icon name={c.icon} size="sm" className="text-accent" />{labelOf(c)}
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  )
}
