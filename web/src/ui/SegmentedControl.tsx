// A segmented control (OpenSpec change series-exceptions, design D5): two to five
// mutually exclusive options in one row, as a WAI-ARIA radio group with roving focus
// (arrow keys, Home and End select). Each option is at least 24 px tall (WCAG 2.5.8)
// and the row reaches 44 px on touch screens with `touch-target`. The options are
// equal columns as wide as the longest label (a grid, not flex-1 items, which split
// the room evenly and cut the longer label even with room to spare); they truncate
// only when the row itself has no more room. With `labels="selected"` (habits-space D1)
// every option has an icon: the unselected ones are 44 px wide (an easier target, #3834), named in their tooltip,
// the selected one takes the rest of the row with its icon and name. When the name would be cut (five
// spaces in a narrow sidebar, space-switch-keys D2) every option is an icon of the same width, so
// nothing moves on a change (#4238). The widths never animate: only the fill does.
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { selectionHaptic, useTouchPress } from './touchPress'
import { inlineKey } from '../lib/direction'
import { Icon, type IconName } from './Icon'
import { Kbd } from './Kbd'
import { Tooltip } from './Tooltip'

export interface SegmentOption<T extends string> {
  id: T
  label: string
  /** Shown before the label; required with `labels="selected"`. */
  icon?: IconName
  /** A quiet count after the label (the timeline filter's comments, task-panel-timeline D3). */
  count?: number
  /** The accessible name when it says more than the label ("Comments, 4 comments"). */
  name?: string
  /** With `labels="selected"`: the keys that choose it, named in its tooltip (space-switch-keys D1). */
  shortcut?: string
  /** With `labels="selected"`: a short key drawn in the option's corner while shortcut hints are on (space-switch-digits D2). */
  hint?: string
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[]
  value: T
  onChange: (id: T) => void
  /** A click on the option already chosen (the sidebar's two spaces flip with it, #4087). */
  onReselect?: (id: T) => void
  /** Accessible name of the group. */
  label: string
  disabled?: boolean
  /** Long labels wrap onto a second line instead of being cut (three scopes on a phone, series-split). */
  wrap?: boolean
  /**
   * Fills the row, each option as wide as its own label plus an equal share of the
   * rest (five short words in the When popover, when-picker D1), instead of equal columns.
   */
  fill?: boolean
  /**
   * `selected`: the unselected options are icon squares named by `aria-label` and a
   * tooltip, the selected one fills the rest of the row with icon and name (habits-space D1).
   */
  labels?: 'all' | 'selected'
  className?: string
  /** Test and script hooks. */
  [hook: `data-${string}`]: string | boolean | undefined
}

export function SegmentedControl<T extends string>({ options, value, onChange, onReselect, label, disabled = false, wrap = false, fill = false, labels = 'all', className = '', ...hooks }: SegmentedControlProps<T>) {
  const press = useTouchPress()
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  const fits = useSelectedLabelFits(labels === 'selected', value)
  // With no option chosen (a value outside the options), the first one takes Tab.
  const none = !options.some((o) => o.id === value)
  const move = (e: KeyboardEvent) => {
    const i = options.findIndex((o) => o.id === value)
    const next = inlineKey(e) === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % options.length
      : inlineKey(e) === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + options.length) % options.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    onChange(options[next].id)
    refs.current[options[next].id]?.focus()
  }
  if (labels === 'selected') {
    return (
      <div {...hooks} ref={fits.group} role="radiogroup" aria-label={label} aria-disabled={disabled || undefined} onKeyDown={disabled ? undefined : move} data-labels="selected"
        className={`relative flex max-w-full rounded-control border border-default bg-sunken p-0.5 ${className}`}>
        {options.map((o, i) => {
          const on = o.id === value
          return (
            <Tooltip key={o.id} label={o.label} shortcut={o.shortcut}>
              <button ref={(el) => { refs.current[o.id] = el }} type="button" role="radio" aria-checked={on} aria-label={o.label} tabIndex={on || (none && i === 0) ? 0 : -1} disabled={disabled}
                data-segment={o.id} onPointerDown={press.down} onClick={() => { const touch = press.byTouch(); if (on) { onReselect?.(o.id); return } if (touch) selectionHaptic(); onChange(o.id) }}
                className={`touch-target relative flex min-h-6 items-center justify-center gap-1.5 rounded-chip py-0.5 text-meta font-medium outline-none
                  transition-[background-color,color,box-shadow] duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed
                  ${!fits.shown ? 'min-w-0 flex-1 basis-0 px-0' : on ? 'min-w-0 grow px-2.5' : 'min-w-11 shrink-0 grow-0 px-0'}
                  ${on ? 'bg-surface text-strong shadow-1 forced-colors:border forced-colors:border-[Highlight]' : 'text-muted pointer-fine:hover:text-default'}`}>
                {o.icon && <Icon name={o.icon} />}
                {on && fits.shown && <span className="min-w-0 truncate" aria-hidden data-segment-label>{o.label}</span>}
                {o.hint && <Kbd k={o.hint} only hint className="pointer-events-none absolute -bottom-2 end-0 px-1! py-0! leading-3.5" data-segment-hint />}
                {on && <span ref={fits.measure} className="invisible absolute whitespace-nowrap" aria-hidden>{o.label}</span>}
              </button>
            </Tooltip>
          )
        })}
      </div>
    )
  }
  return (
    <div {...hooks} role="radiogroup" aria-label={label} aria-disabled={disabled || undefined} onKeyDown={disabled ? undefined : move}
      className={`${fill ? 'grid w-full auto-cols-auto' : 'inline-grid max-w-full auto-cols-[minmax(0,1fr)]'} grid-flow-col rounded-control border border-default bg-sunken p-0.5 ${className}`}>
      {options.map((o, i) => {
        const on = o.id === value
        return (
          <button key={o.id} ref={(el) => { refs.current[o.id] = el }} type="button" role="radio" aria-checked={on} aria-label={o.name} tabIndex={on || (none && i === 0) ? 0 : -1} disabled={disabled}
            data-segment={o.id} onPointerDown={press.down} onClick={() => { const touch = press.byTouch(); if (on) { onReselect?.(o.id); return } if (touch) selectionHaptic(); onChange(o.id) }}
            className={`touch-target min-h-6 min-w-0 ${wrap ? 'whitespace-normal leading-tight text-balance' : 'truncate'} rounded-chip ${fill ? 'px-2' : 'px-2.5'} py-0.5 text-meta font-medium outline-none transition duration-(--duration-ui)
              focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed
              ${on ? 'bg-surface text-strong shadow-1 forced-colors:border forced-colors:border-[Highlight]' : 'text-muted pointer-fine:hover:text-default'}`}>
            {o.label}
            {o.count != null && <span className="ms-1.5 tabular-nums text-faint" aria-hidden={o.name ? true : undefined}>{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Room for the selected option's name: the row's width less the other options, its icon and padding. */
const SELECTED_CHROME = 16 + 6 + 20
/** An unselected option's width while the selected one shows its name (`min-w-11`). */
const OTHER_WIDTH = 44

/**
 * Whether the selected option's name fits beside its icon without being cut
 * (space-switch-keys D2): measured against a hidden copy of the name, again as the row
 * resizes. Until there is a layout (tests, the first paint) the name is shown.
 */
function useSelectedLabelFits(active: boolean, value: string) {
  const group = useRef<HTMLDivElement | null>(null)
  const measure = useRef<HTMLSpanElement | null>(null)
  const [shown, setShown] = useState(true)
  useLayoutEffect(() => {
    const row = group.current
    if (!active || !row) return
    const check = () => {
      const name = measure.current?.offsetWidth ?? 0
      const style = getComputedStyle(row)
      const inner = row.clientWidth - parseFloat(style.paddingLeft || '0') - parseFloat(style.paddingRight || '0')
      if (!name || !inner) { setShown(true); return }
      // The others at their own width (44 px), not as drawn: without a name every option is as wide as the rest.
      const others = row.querySelectorAll('[role="radio"][aria-checked="false"]').length * OTHER_WIDTH
      setShown(inner - others >= name + SELECTED_CHROME)
    }
    check()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(check)
    ro.observe(row)
    return () => ro.disconnect()
  }, [active, value])
  return { group, measure, shown }
}
