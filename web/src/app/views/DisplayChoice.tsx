// One choice of the display panel as a segmented radio group (views-and-display D2): a
// view's layout and rows, a project's layout and the timeline's scale (header-diet).
// Outside the panel's lazy body, so a project page draws its layout choice at once.
import { Icon, type IconName } from '../../ui'
import { inlineKey } from '../../lib/direction'

/** A segmented radio group; the arrow keys move the choice and the focus. More than two parts stack each icon over its word. */
export function DisplayChoice<T extends string>({ label, items, value, labels, icons, attr, onChange }: {
  label: string; items: readonly T[]; value: T; labels: Record<T, string>; icons: Record<T, IconName>; attr: string; onChange: (v: T) => void
}) {
  const stacked = items.length > 2
  return (
    <div role="radiogroup" aria-label={label} className={`grid gap-0.5 rounded-control bg-sunken p-0.5 ${stacked ? 'grid-cols-4' : 'grid-cols-2'}`} {...{ [`data-display-${attr}`]: '' }}>
      {items.map((l) => (
        <button key={l} type="button" role="radio" aria-checked={value === l}
          className={`touch-target flex min-w-0 items-center justify-center rounded-control ${stacked ? 'flex-col gap-0.5 px-1 py-1.5' : 'gap-1.5 px-3 py-1.5'} ${value === l ? 'bg-raised text-strong shadow-1' : 'text-muted hover:text-default'}`}
          onClick={() => onChange(l)}
          onKeyDown={(e) => {
            if (inlineKey(e) !== 'ArrowLeft' && inlineKey(e) !== 'ArrowRight') return
            e.preventDefault()
            const next = items[(items.indexOf(value) + (inlineKey(e) === 'ArrowRight' ? 1 : items.length - 1)) % items.length]
            onChange(next)
            ;(e.currentTarget.parentElement?.querySelector(`[data-${attr}="${next}"]`) as HTMLElement | null)?.focus()
          }}
          {...{ [`data-${attr}`]: l }} tabIndex={value === l ? 0 : -1}>
          <Icon name={icons[l]} /><span className="max-w-full truncate">{labels[l]}</span>
        </button>
      ))}
    </div>
  )
}
