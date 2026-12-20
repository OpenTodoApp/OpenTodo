// The Address field of the location form (OpenSpec change address-search-key): a
// text field that, with maps on and a connection, looks the address up as it is
// typed and lists what it finds under it. Picking one hands its address and
// coordinates to the form; typing on keeps the text as it is. The list is a
// combobox popup like the time field's: focus stays in the field, arrows move
// through it, Enter picks and Escape closes it.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { isNetworkError, type MapAttribution, type MapResult } from '../../lib/api'
import { composing } from '../../lib/composeKey'
import { searchAddresses } from '../../lib/addressSearch'
import type { Geo } from '../../lib/types'
import { Field, Icon, Input, Popover } from '../../ui'
import { t } from '../../lib/i18n'
import { SearchCredit } from './LocationEditor'

/** Typed characters before a search, and the pause after the last key. */
const MIN_CHARS = 3
const PAUSE_MS = 250

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false

export function AddressField({ value, onChange, onPick, search, near }: {
  value: string
  onChange: (text: string) => void
  /** A found address: its address line, name and coordinates. */
  onPick: (result: MapResult) => void
  /** Whether to look addresses up (maps on for this user and server). */
  search: boolean
  /** Where results should rank first. */
  near: () => Promise<Geo | null>
}) {
  const [results, setResults] = useState<MapResult[]>([])
  const [credit, setCredit] = useState<MapAttribution | null>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [note, setNote] = useState('')
  // The text the user typed last; a pick or a prop change is not a query.
  const [query, setQuery] = useState<string | null>(null)
  const anchor = useRef<HTMLDivElement>(null)
  const listId = useId()

  useEffect(() => {
    const q = query?.trim() ?? ''
    if (!search || q.length < MIN_CHARS) { setOpen(false); setNote(''); return }
    if (!online()) { setOpen(false); setNote(t('Address search needs a connection.')); return }
    let stale = false
    const timer = setTimeout(async () => {
      try {
        const res = await searchAddresses(q, await near())
        if (stale) return
        setResults(res.results)
        setCredit(res.attribution)
        setActive(0)
        setOpen(res.results.length > 0)
        setNote('')
      } catch (err) {
        if (stale) return
        setOpen(false)
        setNote(isNetworkError(err) ? t('Address search needs a connection.') : t('Address search is not available right now.'))
      }
    }, PAUSE_MS)
    return () => { stale = true; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the typed text only
  }, [query, search])

  const pick = (r: MapResult) => {
    setOpen(false)
    setQuery(null)
    onPick(r)
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (composing(e) || !open) return
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        e.preventDefault()
        setActive((i) => Math.max(0, Math.min(results.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))))
        return
      case 'Enter':
        e.preventDefault()
        pick(results[active])
        return
    }
  }

  return (
    <>
      <Field label={t('Address')} description={note || undefined}>
        <div ref={anchor}>
          <Input value={value} maxLength={500} autoComplete="off" spellCheck={false} data-address-field
            role={search ? 'combobox' : undefined} aria-expanded={search ? open : undefined} aria-controls={open ? listId : undefined}
            aria-autocomplete={search ? 'list' : undefined} aria-activedescendant={open ? `${listId}-${active}` : undefined}
            onChange={(e) => { onChange(e.target.value); setQuery(e.target.value) }} onKeyDown={onKey} />
        </div>
      </Field>
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label={t('Addresses')} modal={false} role={undefined} align="start" width="sm:w-96" className="p-1">
        <ul id={listId} role="listbox" aria-label={t('Addresses')} className="max-h-72 overflow-y-auto" data-address-results>
          {results.map((r, i) => (
            <li key={`${i}:${r.lat},${r.lon}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()} onClick={() => pick(r)} onMouseEnter={() => setActive(i)}
              className={`flex cursor-default items-start gap-2 rounded-control px-2.5 py-1.5 ${i === active ? 'bg-selected' : 'hover:bg-hover'}`}>
              <Icon name="map-pin" size="sm" className="mt-0.5 shrink-0 text-faint" />
              <span className="min-w-0">
                <span className="block truncate text-body text-strong">{r.name || r.address}</span>
                {r.name && r.address && <span className="block truncate text-meta text-muted">{r.address}</span>}
              </span>
            </li>
          ))}
        </ul>
        {credit && <p className="px-2.5 pb-1 pt-0.5 text-meta"><SearchCredit credit={credit} /></p>}
      </Popover>
    </>
  )
}
