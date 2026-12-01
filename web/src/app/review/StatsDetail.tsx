// The tasks behind a selected mark or tile (OpenSpec change statistics-inspect, design D4,
// D7): a labelled region in place, under its chart or below the tiles, ten rows first and
// "Show more", each opening its task. Only the rows on screen are worded, so a year of
// completions costs nothing until it is shown. The heading is announced politely when the
// user selects, never when a sync changes a count; focus stays on the mark that opened it,
// and Escape or the close button returns it there.
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { Button, IconButton } from '../../ui'
import { openTaskPanel } from '../panel'
import { t } from '../../lib/i18n'

export interface DetailItem {
  key: string
  taskId: string
  title: string
  /** Its project and the time of completion, or the tracked time. */
  meta: string
}

/** A group of rows: how many, and the first `n` of them worded on demand. */
export interface DetailGroup {
  name?: string
  count: number
  items: (n: number) => DetailItem[]
}

export interface DetailData {
  /** What is selected ("day:2026-10-13"): a new key is a new selection, announced; the same key with a new count is not. */
  key: string
  /** The mark's name and value ("Tue 13 Oct · 5 completed"). */
  title: string
  groups: DetailGroup[]
  onClose: () => void
  /** The id the opening tile's `aria-controls` names. */
  id?: string
}

/** Rows a detail list shows first, and how many more each "Show more" adds. */
export const DETAIL_FIRST = 10
export const DETAIL_STEP = 50

/** One group from rows already in order, worded only as far as shown. */
export function group<R>(rows: readonly R[], word: (row: R) => DetailItem, name?: string): DetailGroup {
  return { name, count: rows.length, items: (n) => rows.slice(0, n).map(word) }
}

/**
 * The details, or nothing. The live region is always in place, and it takes the heading only
 * when the selection's key changes, so a count that a sync changes is not read out.
 */
export function Details({ data, returnFocus, className = 'mt-3 rounded-card bg-sunken p-2' }: { data: DetailData | null; returnFocus: () => HTMLElement | null; className?: string }) {
  const [said, setSaid] = useState('')
  const [lastKey, setLastKey] = useState<string | null>(null)
  const key = data?.key ?? null
  // Adjusted while rendering (React's "storing information from previous renders"): the
  // title is read with the key it belongs to; a later title alone is not news.
  if (key !== lastKey) {
    setLastKey(key)
    setSaid(key === null ? '' : data?.title ?? '')
  }
  return (
    <>
      <p className="sr-only" aria-live="polite" data-detail-announce>{said}</p>
      {data && <DetailBody key={data.key} data={data} returnFocus={returnFocus} className={className} />}
    </>
  )
}

function DetailBody({ data, returnFocus, className }: { data: DetailData; returnFocus: () => HTMLElement | null; className: string }) {
  const [shown, setShown] = useState(DETAIL_FIRST)
  const list = useRef<HTMLDivElement>(null)
  const firstNew = useRef<number | null>(null)
  // Unique per list: two lists open at once never share a heading id.
  const headingId = `${useId()}-h`
  useEffect(() => {
    if (firstNew.current === null) return
    list.current?.querySelectorAll<HTMLElement>('[data-detail-task]')[firstNew.current]?.focus()
    firstNew.current = null
  }, [shown])
  const close = () => {
    const back = returnFocus()
    data.onClose()
    back?.focus()
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return
    e.preventDefault()
    close()
  }
  const total = data.groups.reduce((n, g) => n + g.count, 0)
  // "Show more" counts across the groups, in their order.
  let budget = shown
  return (
    <section id={data.id} className={className} aria-labelledby={headingId} onKeyDown={onKeyDown} data-detail>
      <div className="flex items-center gap-2 ps-2">
        <h3 id={headingId} className="min-w-0 flex-1 truncate text-meta font-semibold text-default" data-detail-title>{data.title}</h3>
        <IconButton icon="x" label={t('Close')} size="sm" onClick={close} data-detail-close />
      </div>
      <div ref={list}>
        {data.groups.map((g, gi) => {
          const n = Math.min(g.count, Math.max(0, budget))
          budget -= n
          if (n === 0) return null
          return (
            <div key={gi}>
              {g.name && <h4 className="px-2 pt-2 text-hint text-muted">{g.name}</h4>}
              <ul className="divide-y divide-(--ot-border)" aria-label={g.name ?? data.title}>
                {g.items(n).map((it) => (
                  <li key={it.key}>
                    <button type="button" className="touch-target flex w-full items-baseline justify-between gap-x-3 rounded-control px-2 py-1.5 text-start text-body hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus"
                      onClick={() => openTaskPanel(it.taskId)} data-detail-task={it.taskId}>
                      <span className="min-w-0 truncate text-default">{it.title || t('Untitled')}</span>
                      <span className="sr-only">, </span>
                      <span className="shrink-0 text-meta tabular-nums text-muted">{it.meta}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
      {total > shown && (
        <Button variant="ghost" size="sm" className="mt-1" onClick={() => { firstNew.current = shown; setShown((n) => n + DETAIL_STEP) }} data-detail-more>
          {t('{n, plural, one {Show # more} other {Show # more}}', { n: Math.min(total - shown, DETAIL_STEP) })}
        </Button>
      )}
    </section>
  )
}
