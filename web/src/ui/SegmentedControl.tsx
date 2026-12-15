// A segmented control (OpenSpec change series-exceptions, design D5): two to five
// mutually exclusive options in one row, as a WAI-ARIA radio group with roving focus
// (arrow keys, Home and End select). Each option is at least 24 px tall (WCAG 2.5.8)
// and the row reaches 44 px on touch screens with `touch-target`. The options are
// equal columns as wide as the longest label (a grid, not flex-1 items, which split
// the room evenly and cut the longer label even with room to spare); they truncate
// only when the row itself has no more room. With `labels="selected"` (habits-space D1)
// every option has an icon: the unselected ones are squares named in their tooltip,
// the selected one takes the rest of the row with its icon and name. With
// `layout="stacked"` each option shows its icon over its word (a view's layout, the
// timeline's zoom). Every segmented choice in the app is this component
// (design-system-consolidation D5): one selected look, the same keys everywhere.
import { useRef, type KeyboardEvent } from 'react'
import { selectionHaptic, useTouchPress } from './touchPress'
import { inlineKey } from '../lib/direction'
import { Icon, type IconName } from './Icon'
import { Tooltip } from './Tooltip'

export interface SegmentOption<T extends string> {
  value: T
  label: string
  /** Shown before the label; required with `labels="selected"`. */
  icon?: IconName
  /** A quiet count after the label (the timeline filter's comments, task-panel-timeline D3). */
  count?: number
  /** The accessible name when it says more than the label ("Comments, 4 comments"). */
  name?: string
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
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
  /** `stacked`: each option's icon over its word, in equal columns (the display panel's choices). */
  layout?: 'inline' | 'stacked'
  /** Also marks each option with `data-<optionAttr>="<value>"`, for a screen's own hooks (`data-layout="board"`). */
  optionAttr?: string
  className?: string
  /** Test and script hooks. */
  [hook: `data-${string}`]: string | boolean | undefined
}

export function SegmentedControl<T extends string>({ options, value, onChange, label, disabled = false, wrap = false, fill = false, labels = 'all', layout = 'inline', optionAttr, className = '', ...hooks }: SegmentedControlProps<T>) {
  const press = useTouchPress()
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  // With no option chosen (a value outside the options), the first one takes Tab.
  const none = !options.some((o) => o.value === value)
  const move = (e: KeyboardEvent) => {
    const i = options.findIndex((o) => o.value === value)
    const next = inlineKey(e) === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % options.length
      : inlineKey(e) === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + options.length) % options.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    onChange(options[next].value)
    refs.current[options[next].value]?.focus()
  }
  const stacked = layout === 'stacked'
  const attr = (id: string) => (optionAttr ? { [`data-${optionAttr}`]: id } : {})
  if (labels === 'selected') {
    return (
      <div {...hooks} role="radiogroup" aria-label={label} aria-disabled={disabled || undefined} onKeyDown={disabled ? undefined : move} data-labels="selected"
        className={`flex max-w-full rounded-control border border-default bg-sunken p-0.5 ${className}`}>
        {options.map((o, i) => {
          const on = o.value === value
          return (
            <Tooltip key={o.value} label={o.label}>
              <button ref={(el) => { refs.current[o.value] = el }} type="button" role="radio" aria-checked={on} aria-label={o.label} tabIndex={on || (none && i === 0) ? 0 : -1} disabled={disabled}
                data-segment={o.value} {...attr(o.value)} onPointerDown={press.down} onClick={() => { const touch = press.byTouch(); if (on) return; if (touch) selectionHaptic(); onChange(o.value) }}
                className={`touch-target flex min-h-6 min-w-7 items-center justify-center gap-1.5 rounded-chip py-0.5 text-meta font-medium outline-none
                  transition-[flex-grow,background-color,color,box-shadow] duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed
                  ${on ? 'min-w-0 grow px-2.5 bg-surface text-strong forced-colors:border forced-colors:border-[Highlight]' : 'shrink-0 grow-0 px-0 text-muted pointer-fine:hover:text-default'}`}>
                {o.icon && <Icon name={o.icon} />}
                {on && <span className="min-w-0 truncate" aria-hidden data-segment-label>{o.label}</span>}
              </button>
            </Tooltip>
          )
        })}
      </div>
    )
  }
  return (
    <div {...hooks} role="radiogroup" aria-label={label} aria-disabled={disabled || undefined} onKeyDown={disabled ? undefined : move}
      className={`${stacked ? 'grid w-full auto-cols-[minmax(0,1fr)]' : fill ? 'grid w-full auto-cols-auto' : 'inline-grid max-w-full auto-cols-[minmax(0,1fr)]'} grid-flow-col rounded-control border border-default bg-sunken p-0.5 ${className}`}>
      {options.map((o, i) => {
        const on = o.value === value
        return (
          <button key={o.value} ref={(el) => { refs.current[o.value] = el }} type="button" role="radio" aria-checked={on} aria-label={o.name} tabIndex={on || (none && i === 0) ? 0 : -1} disabled={disabled}
            data-segment={o.value} {...attr(o.value)} onPointerDown={press.down} onClick={() => { const touch = press.byTouch(); if (on) return; if (touch) selectionHaptic(); onChange(o.value) }}
            className={`touch-target min-h-6 min-w-0 ${stacked ? 'flex flex-col items-center justify-center gap-0.5 px-1 py-1.5' : `${o.icon ? 'inline-flex items-center justify-center gap-1.5' : ''} ${wrap ? 'whitespace-normal leading-tight text-balance' : 'truncate'} ${fill ? 'px-2' : 'px-2.5'} py-0.5`} rounded-chip text-meta font-medium outline-none transition duration-(--duration-ui)
              focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed
              ${on ? 'bg-surface text-strong forced-colors:border forced-colors:border-[Highlight]' : 'text-muted pointer-fine:hover:text-default'}`}>
            {o.icon && <Icon name={o.icon} />}
            {o.icon ? <span className="min-w-0 max-w-full truncate">{o.label}</span> : o.label}
            {o.count != null && <span className="ms-1.5 tabular-nums text-faint" aria-hidden={o.name ? true : undefined}>{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
