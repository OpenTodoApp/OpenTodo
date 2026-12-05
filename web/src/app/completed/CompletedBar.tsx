// The Completed view's own controls (OpenSpec change completed-view-review, D1): the
// header's search button (rows-one-system D5) and its display button for the projects
// it is narrowed to and its grouping. The panel's content
// loads with the first open of the button; everything applies at once, on this device.
import { Suspense, useEffect, useRef, useState } from 'react'
import { lazy } from '../../lib/lazy'
import type { CompletedDisplay } from '../../lib/completedDisplay'
import { t } from '../../lib/i18n'
import { IconButton, Input, Popover } from '../../ui'
import { composing } from '../../lib/composeKey'

const loadBody = () => import('./CompletedOptionsBody')
const CompletedOptionsBody = lazy(loadBody)

/**
 * Search inside the completed tasks shown, title and notes, every word: a header
 * button beside the display options (rows-one-system D5), its field in a popover. The
 * button stays marked while a search narrows the list; Escape in the field clears it.
 */
export function CompletedSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  return (
    <>
      <IconButton ref={anchor} icon="search" size="sm" label={t('Search completed tasks')} aria-haspopup="dialog" aria-expanded={open}
        data-completed-search data-narrowed={value ? '' : undefined}
        className={open || value ? 'bg-selected text-default' : ''} onClick={() => setOpen(!open)} />
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label={t('Search completed tasks')} width="sm:w-80" className="p-2">
        <Input type="search" autoFocus value={value} onChange={(e) => onChange(e.target.value)} aria-label={t('Search completed tasks')}
          placeholder={t('Search')} onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Escape' && value) { e.stopPropagation(); onChange('') } }} />
      </Popover>
    </>
  )
}

/** The header's display button: Group by and the projects shown. */
export function CompletedOptions({ value }: { value: CompletedDisplay }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  useEffect(() => { void loadBody() }, [])
  const narrowed = value.projects.length > 0 || value.groupBy !== 'day'
  return (
    <>
      <IconButton ref={anchor} icon="sliders-horizontal" size="sm" label={t('Display options')} aria-haspopup="dialog" aria-expanded={open}
        data-display-trigger data-narrowed={narrowed ? '' : undefined}
        className={open || narrowed ? 'bg-selected text-default' : ''} onClick={() => setOpen(!open)} />
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label={t('Display options')} width="sm:w-[22rem]" className="p-0">
        <Suspense fallback={null}><CompletedOptionsBody value={value} /></Suspense>
      </Popover>
    </>
  )
}
