// The smart picker (OpenSpec change ui-primitives, design D6): ARIA combobox with a
// listbox. Combobox opens anchored from 640 px up and as a sheet below; ComboboxPanel
// keeps field and list together (inside a dialog or a panel).
import { useEffect, useMemo, useRef, useState, type ReactNode, type UIEvent } from 'react'
import { Popover } from '../overlay/Popover'
import { pickerField, restInOverlay, useWide } from '../overlay/stack'
import { Icon } from '../Icon'
import { highlight, type Range } from './match'
import { useCombobox, type ComboboxConfig, type ComboboxState, type ComboOption } from './useCombobox'
import { t } from '../../lib/i18n'

/** Windowing threshold and geometry (design D6). */
export const WINDOW_ABOVE = 200
const OVERSCAN = 8
const LIST_HEIGHT = 320
/** The palette's list: it fills the full-screen sheet below 640 px, and is at most 26 rem (60 % of the window) from 640 px. */
export const PALETTE_LIST = 'relative overflow-y-auto overscroll-contain py-1 max-sm:min-h-0 max-sm:flex-1 sm:max-h-[min(26rem,60vh)]'

/** The index after the last row a windowed list renders for a scroll position and the list's height. */
export function windowEnd(count: number, scrollTop: number, height: number, rh: number): number {
  return Math.min(count, Math.ceil((scrollTop + height) / rh) + OVERSCAN)
}
const rowHeight = () => (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 44 : 32)

/**
 * `default`: the picker look. `palette` (the command bar, palette-quick-add D5): a
 * borderless 15 px field with a hairline under it, sentence-case headings, 34 px rows
 * and the selected-row surface with its accent bar on the active row.
 */
export type ComboboxLook = 'default' | 'palette'

export interface ComboboxViewProps<T> extends ComboboxConfig<T> {
  /** Accessible name of the field (and the sheet title on phones). */
  label: string
  placeholder?: string
  /** Shown when nothing matches and creation is not offered. */
  emptyText?: string
  /** Leading visual of an option (avatar, colour dot). */
  renderLeading?: (item: T) => ReactNode
}

function Marked({ text, ranges }: { text: string; ranges: Range[] }) {
  return <>{highlight(text, ranges).map((p, i) => (p.hit ? <mark key={i} className="rounded-[2px] bg-accent-soft text-on-accent-soft">{p.text}</mark> : <span key={i}>{p.text}</span>))}</>
}

export function ComboboxList<T>({ state, renderLeading, renderTrailing, renderSecondary, emptyText, label, look = 'default' }: {
  state: ComboboxState<T>; renderLeading?: (item: T) => ReactNode; emptyText?: string; label: string
  /** The second line drawn instead of the secondary text when it returns something (the palette's note snippets). */
  renderSecondary?: (item: T) => ReactNode
  /** Trailing visual of an option (a shortcut's keycaps), at the row's end. */
  renderTrailing?: (item: T) => ReactNode
  look?: ComboboxLook
}) {
  const { options, activeIndex, optionId, listboxId, loading } = state
  const listRef = useRef<HTMLUListElement>(null)
  const windowed = options.length > WINDOW_ABOVE
  const palette = look === 'palette'
  // The palette row is 34 px, and the full 44 px touch target on a coarse pointer.
  // A windowed row has a fixed height: with a second line (a path, a secondary text) anywhere
  // in the list it takes 44 px, so the two lines fit; one-line rows stay compact.
  const twoLine = useMemo(() => windowed && (!!renderSecondary || options.some((o) => o.kind === 'item' && (!!o.secondary || (o.path.length > 0 && o.depth === 0)))), [windowed, options, renderSecondary])
  const base = palette && rowHeight() < 44 ? 34 : rowHeight()
  const rh = twoLine ? Math.max(base, 44) : base
  const [scrollTop, setScrollTop] = useState(0)
  // A windowed list's own height: the palette's list fills a phone's sheet, so it can be taller than LIST_HEIGHT.
  const [listHeight, setListHeight] = useState(LIST_HEIGHT)
  useEffect(() => {
    const list = listRef.current
    if (!windowed || !list || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => { if (list.clientHeight > 0) setListHeight(list.clientHeight) })
    ro.observe(list)
    return () => ro.disconnect()
  }, [windowed])
  // The list element that may have scrolled since it was drawn (by the user or by the
  // effect below). One that has not is at its top, and setting its scrollTop to 0 would only
  // lay out the whole page: on a phone the Notes search paid about 75 ms for it on the
  // key that opened its suggestions (perf: notes-search, issue #1419).
  const scrolled = useRef<HTMLUListElement | null>(null)

  // Keep the active option in view (and, when windowed, rendered).
  useEffect(() => {
    const list = listRef.current
    const atTop = !!list && scrolled.current !== list
    if (windowed) {
      const top = activeIndex * rh
      setScrollTop((st) => {
        const next = top < st ? top : top + rh > st + listHeight ? top + rh - listHeight : st
        if (list && !(next === 0 && atTop)) {
          list.scrollTop = next
          scrolled.current = list
        }
        return next
      })
    } else if (activeIndex <= 0) {
      // The first option (the cursor after every keystroke) shows with the list at its
      // top; scrollIntoView laid out the whole page behind the palette on each key,
      // a 2,000-row list included (list-rendering-at-scale).
      if (list && !atTop) list.scrollTop = 0
    } else {
      document.getElementById(optionId(activeIndex))?.scrollIntoView?.({ block: 'nearest' })
      scrolled.current = list
    }
  }, [activeIndex, windowed, rh, optionId, listHeight])

  // The listbox always exists, so the field's aria-controls never points at nothing.
  if (options.length === 0) {
    return (
      <>
        <ul id={listboxId} role="listbox" aria-label={label} className="sr-only" />
        <p className={`${palette ? 'px-4' : 'px-3'} py-3 text-meta text-muted`} role={loading ? 'status' : undefined}>{loading ? t('Loading…') : emptyText ?? t('No matches')}</p>
      </>
    )
  }

  const first = windowed ? Math.max(0, Math.floor(scrollTop / rh) - OVERSCAN) : 0
  const last = windowed ? windowEnd(options.length, scrollTop, listHeight, rh) : options.length
  const indices = Array.from({ length: last - first }, (_, i) => first + i)
  if (windowed && (activeIndex < first || activeIndex >= last)) indices.push(activeIndex)

  let lastGroup: string | undefined
  const rows: ReactNode[] = []
  for (const i of indices) {
    const o = options[i]
    if (!windowed && o.kind === 'item' && o.group && o.group !== lastGroup) {
      rows.push(palette
        ? <li key={`g:${o.group}`} role="presentation" className="px-4 pb-1 pt-2.5 text-hint text-faint" data-group-heading>{o.group}</li>
        : <li key={`g:${o.group}`} role="presentation" className="px-2 pb-1 pt-2 text-hint font-semibold uppercase tracking-wide text-faint">{o.group}</li>)
    }
    if (o.kind === 'item') lastGroup = o.group
    rows.push(<OptionRow key={o.key} state={state} o={o} i={i} renderLeading={renderLeading} renderTrailing={renderTrailing} renderSecondary={renderSecondary} windowed={windowed} rh={rh} palette={palette} />)
  }
  return (
    <ul
      ref={listRef}
      id={listboxId}
      role="listbox"
      aria-label={label}
      aria-multiselectable={state.multiple || undefined}
      onScroll={(e: UIEvent<HTMLUListElement>) => {
        scrolled.current = e.currentTarget
        if (windowed) setScrollTop(e.currentTarget.scrollTop)
      }}
      className={palette ? PALETTE_LIST : 'relative max-h-80 overflow-y-auto overscroll-contain p-1'}
      style={windowed ? { height: LIST_HEIGHT } : undefined}
    >
      {windowed && <li role="presentation" aria-hidden="true" style={{ height: options.length * rh }} />}
      {rows}
      {state.more > 0 && <li role="presentation" className="px-3 py-2 text-meta text-muted" data-more>{t('{n, plural, one {# more matches, keep typing} other {# more match, keep typing}}', { n: state.more })}</li>}
    </ul>
  )
}

function OptionRow<T>({ state, o, i, renderLeading, renderTrailing, renderSecondary, windowed, rh, palette }: {
  state: ComboboxState<T>; o: ComboOption<T>; i: number; renderLeading?: (item: T) => ReactNode; renderTrailing?: (item: T) => ReactNode; renderSecondary?: (item: T) => ReactNode; windowed: boolean; rh: number; palette: boolean
}) {
  const active = i === state.activeIndex
  const selected = state.isSelected(o)
  const custom = o.kind === 'item' ? renderSecondary?.(o.item) : null
  return (
    <li
      id={state.optionId(i)}
      role="option"
      aria-selected={state.multiple ? selected : active}
      aria-setsize={state.options.length}
      aria-posinset={i + 1}
      data-active={active || undefined}
      onMouseDown={(e) => e.preventDefault()}
      // A move, not an enter: a list opening under a resting pointer keeps its first
      // (most likely) option active (routines-editor-polish).
      onMouseMove={() => { if (!active) state.setActive(i) }}
      onClick={() => void state.pick(o)}
      className={palette
        ? `relative flex items-center gap-2.5 px-4 text-body ${active ? 'row-selected' : ''} ${o.kind === 'create' ? 'text-accent' : 'text-default'}`
        : `flex items-center gap-2 rounded-control px-2 text-body ${active ? 'bg-selected' : ''} ${o.kind === 'create' ? 'text-accent' : 'text-default'}`}
      style={windowed ? { position: 'absolute', top: i * rh + 4, left: palette ? 0 : 4, right: palette ? 0 : 4, height: rh } : { minHeight: rh, paddingTop: palette ? 4 : 6, paddingBottom: palette ? 4 : 6, paddingInlineStart: o.kind === 'item' ? (palette ? 16 : 8) + o.depth * 16 : undefined }}
    >
      {o.kind === 'create' ? (
        o.label
          ? <span className="inline-flex items-center gap-2 text-accent"><Icon name="user-check" /><span className="truncate">{o.label}</span></span>
          : <>{t.rich('{icon}<span>Create “{query}”</span>', { icon: <Icon name="plus" />, query: o.query, span: (chunks) => <span className="truncate">{chunks}</span> })}</>
      ) : (
        <>
          {renderLeading && <span className="flex shrink-0 items-center">{renderLeading(o.item)}</span>}
          <span className="min-w-0 flex-1">
            {/* The command bar's results take two lines on a phone (phone-titles-everywhere); a windowed row has a fixed height. */}
            <span className={palette && !windowed ? 'title-phone' : 'block truncate'}><Marked text={o.label} ranges={o.m.label} /></span>
            {(custom || o.secondary || (o.path.length > 0 && o.depth === 0)) && (
              <span className="block truncate text-meta text-muted">
                {custom || (o.path.length > 0 && o.depth === 0 ? o.path.join(' › ') : <Marked text={o.secondary ?? ''} ranges={o.m.secondary} />)}
              </span>
            )}
          </span>
          {renderTrailing && <span className="flex shrink-0 items-center text-meta text-muted">{renderTrailing(o.item)}</span>}
          {selected && <Icon name="check" className="text-accent" />}
        </>
      )}
    </li>
  )
}

/** The combobox field on its own, for views that lay out field and list themselves (command palette). */
export function ComboboxField<T>(props: Parameters<typeof Field<T>>[0]) {
  return <Field {...props} />
}

function Field<T>({ state, label, placeholder, inputRef, onFocus, expanded, autoFocus, look = 'default', trailing }: {
  state: ComboboxState<T>; label: string; placeholder?: string; inputRef?: React.Ref<HTMLInputElement>; onFocus?: () => void; expanded: boolean
  /**
   * `true`: the field is what its sheet is for (the command bar) and takes focus on open everywhere.
   * `'keyboard'`: a picker's search field, focused on open only where a key can be pressed
   * (touch-sheet-focus). Omitted: the overlay around it focuses it, by the same rule.
   */
  autoFocus?: boolean | 'keyboard'
  look?: ComboboxLook
  /** Shown at the field's end (the palette's selected-task chip). */
  trailing?: ReactNode
}) {
  const palette = look === 'palette'
  return (
    <div className={palette ? 'relative flex items-center gap-2.5 border-b border-default px-4 focus-within:ring-2 focus-within:ring-inset focus-within:ring-focus/30 sm:pe-11' : 'relative'}>
      <span className={palette ? 'pointer-events-none flex shrink-0 text-faint' : 'pointer-events-none absolute inset-s-3 top-1/2 -translate-y-1/2 text-faint'}><Icon name="search" /></span>
      <input
        ref={inputRef}
        role="combobox"
        aria-label={label}
        aria-expanded={expanded}
        aria-controls={state.listboxId}
        aria-autocomplete="list"
        aria-activedescendant={expanded && state.options.length ? state.optionId(state.activeIndex) : undefined}
        value={state.query}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => state.setQuery(e.target.value)}
        onKeyDown={state.onKeyDown}
        onFocus={onFocus}
        className={palette ? 'min-w-0 flex-1 bg-transparent py-3.5 text-prose text-strong outline-none placeholder:text-faint' : 'ui-input ps-9'}
        {...(autoFocus === true ? { autoFocus: true, 'data-autofocus': '' } : { ...pickerField(), ...(autoFocus ? null : { autoFocus: false }) })}
      />
      {trailing}
      <span role="status" aria-live="polite" className="sr-only">{state.announcement}</span>
    </div>
  )
}

/** Field and list always visible, for dialogs and panels. */
export function ComboboxPanel<T>({ label, placeholder, emptyText, renderLeading, ...cfg }: ComboboxViewProps<T>) {
  const state = useCombobox(cfg)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => restInOverlay(root.current), [])
  return (
    <div ref={root} className="space-y-1" data-combobox>
      {/* The panel lives in a dialog that may have mounted before this picker's data
          arrived, so it focuses its own field: where a key can be pressed. On a touch-only
          device the list is what the person came for, and focus rests on the dialog. */}
      <Field state={state} label={label} placeholder={placeholder} expanded autoFocus="keyboard" />
      <ComboboxList state={state} renderLeading={renderLeading} emptyText={emptyText} label={label} />
    </div>
  )
}

/** A field whose list opens anchored (≥640 px) or as a bottom sheet with its own field (phones). */
export function Combobox<T>({ label, placeholder, emptyText, renderLeading, ...cfg }: ComboboxViewProps<T>) {
  const [open, setOpen] = useState(false)
  const wide = useWide()
  const anchor = useRef<HTMLDivElement>(null)
  const close = () => { setOpen(false); cfg.onClose?.() }
  const state = useCombobox({ ...cfg, onClose: close })
  if (!wide) {
    return (
      <div ref={anchor} data-combobox>
        <button type="button" className="ui-input flex items-center gap-2 text-start text-muted" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <Icon name="search" />{placeholder ?? label}
        </button>
        <Popover open={open} onClose={close} anchor={anchor} label={label} className="p-2">
          <div className="space-y-1">
            <Field state={state} label={label} placeholder={placeholder} expanded />
            <ComboboxList state={state} renderLeading={renderLeading} emptyText={emptyText} label={label} />
          </div>
        </Popover>
      </div>
    )
  }
  return (
    <div ref={anchor} data-combobox>
      <Field state={state} label={label} placeholder={placeholder} expanded={open} onFocus={() => setOpen(true)} />
      <Popover open={open} onClose={close} anchor={anchor} label={label} modal={false} align="start" width="sm:w-80" className="p-0">
        <ComboboxList state={state} renderLeading={renderLeading} emptyText={emptyText} label={label} />
      </Popover>
    </div>
  )
}
