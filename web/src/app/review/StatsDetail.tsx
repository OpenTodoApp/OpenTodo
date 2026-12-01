// The tasks behind a selected mark or tile (OpenSpec change statistics-inspect, design D4,
// D7): a labelled region in place, under its chart or below the tiles, ten rows first and
// "Show more", each opening its task. Its heading is announced politely; focus stays on the
// mark that opened it, and the close button returns it there.
import { useEffect, useRef, useState } from 'react'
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

export interface DetailData {
  /** The mark's name and value ("Tue 13 Oct · 5 completed"). */
  title: string
  /** One group, or several with their own heading ("Completed", "Created"). */
  groups: { name?: string; items: DetailItem[] }[]
  onClose: () => void
  /** The id the opening tile's `aria-controls` names. */
  id?: string
}

/** Rows a detail list shows first, and how many more each "Show more" adds. */
export const DETAIL_FIRST = 10
export const DETAIL_STEP = 50

/** The details, or nothing; the polite announcement of the heading is always in place so it is read when it changes. */
export function Details({ data, returnFocus, className = 'mt-3' }: { data: DetailData | null; returnFocus: () => HTMLElement | null; className?: string }) {
  return (
    <>
      <p className="sr-only" aria-live="polite" data-detail-announce>{data?.title ?? ''}</p>
      {data && <DetailBody key={data.title} data={data} returnFocus={returnFocus} className={className} />}
    </>
  )
}

function DetailBody({ data, returnFocus, className }: { data: DetailData; returnFocus: () => HTMLElement | null; className: string }) {
  const [shown, setShown] = useState(DETAIL_FIRST)
  const list = useRef<HTMLDivElement>(null)
  const firstNew = useRef<number | null>(null)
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
  const total = data.groups.reduce((n, g) => n + g.items.length, 0)
  // "Show more" counts across the groups, in their order.
  let budget = shown
  const headingId = `${data.id ?? 'detail'}-h`
  return (
    <section id={data.id} className={`${className} rounded-card bg-sunken p-2`} aria-labelledby={headingId} data-detail>
      <div className="flex items-center gap-2 ps-2">
        <h3 id={headingId} className="min-w-0 flex-1 truncate text-meta font-semibold text-default" data-detail-title>{data.title}</h3>
        <IconButton icon="x" label={t('Close')} size="sm" onClick={close} data-detail-close />
      </div>
      <div ref={list}>
        {data.groups.map((g, gi) => {
          const items = g.items.slice(0, Math.max(0, budget))
          budget -= items.length
          if (items.length === 0) return null
          return (
            <div key={gi}>
              {g.name && <h4 className="px-2 pt-2 text-hint text-muted">{g.name}</h4>}
              <ul className="divide-y divide-(--ot-border)" aria-label={g.name ?? data.title}>
                {items.map((it) => (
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
