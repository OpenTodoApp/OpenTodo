// The query filter's editor (calendar-clarity D4, quick-filters D3): a query in the
// filter language and label checkboxes that write its `@label` clause. Every valid edit
// applies at once (the view behind follows); an invalid one shows the parser's error and
// keeps the last valid filter active. The Calendar's dialog wraps it; the Filter menu's
// Custom… step shows it `compact`, without the helper lines. Loaded lazily.
//
// Typing stays immediate while applying waits (quick-filters D3): a query is applied
// APPLY_MS after the last keystroke, as a transition, so a long list re-filters once per
// pause and never blocks the field; a label tick, Enter and leaving apply at once. The
// parser's error shows after ERROR_MS without typing, on Enter or on blur, never for the
// half-typed `p` or `search:` on the way to a valid query, on a line whose height is kept.
import { startTransition, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import type { FilterContext } from '../../lib/filter'
import { splitLabels, withLabels } from '../../lib/filter/labelTerms'
import { literalName } from '../../lib/filter/names'
import { composing } from '../../lib/composeKey'
import { t } from '../../lib/i18n'
import { activeLabels } from '../../lib/labels'
import { Field, hueFor, Input } from '../../ui'
import { queryError } from './queryFilter'

export interface QueryFilterFormProps {
  query: string
  ctx: FilterContext
  onApply: (query: string) => void
  /** Enter on a valid query. */
  onDone: () => void
  compact?: boolean
  /** After the fields (the dialog's footer); told whether the draft is valid. */
  footer?: (valid: boolean) => ReactNode
}

/** The pause after a keystroke before the query is applied. */
export const APPLY_MS = 150
/** The pause after a keystroke before an invalid query's error shows. */
export const ERROR_MS = 500

export default function QueryFilterForm({ query, ctx, onApply, onDone, compact = false, footer }: QueryFilterFormProps) {
  const [draft, setDraft] = useState(query)
  const error = useMemo(() => queryError(draft, ctx), [draft, ctx])
  const [errorShown, setErrorShown] = useState(false)
  const shownError = errorShown ? error : null
  // The query waiting to be applied, and its timers.
  const pending = useRef<string | null>(null)
  const applyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const errorTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef({ onApply, ctx })
  latest.current = { onApply, ctx }
  const flush = () => {
    clearTimeout(applyTimer.current)
    const next = pending.current
    pending.current = null
    if (next !== null && queryError(next, latest.current.ctx) === null) {
      const apply = latest.current.onApply
      startTransition(() => apply(next))
    }
  }
  // Leaving the step (Escape, Back, a tap outside) applies what was typed.
  useEffect(() => () => { clearTimeout(errorTimer.current); flush() }, [])
  const labels = useMemo(() => activeLabels([...ctx.labels]), [ctx.labels])
  const split = useMemo(() => splitLabels(draft), [draft])
  // The clause holds names as a query writes them: a label's own `*` is escaped (filter-wildcards).
  const checked = new Set((split?.names ?? []).map((n) => n.toLocaleLowerCase()))
  const key = (name: string) => literalName(name).toLocaleLowerCase()
  const groupId = useId()

  const edit = (next: string, now = false) => {
    setDraft(next)
    pending.current = next
    clearTimeout(applyTimer.current)
    if (now) flush()
    else applyTimer.current = setTimeout(flush, APPLY_MS)
    setErrorShown(false)
    clearTimeout(errorTimer.current)
    errorTimer.current = setTimeout(() => setErrorShown(true), ERROR_MS)
  }
  const done = () => {
    setErrorShown(true)
    if (error) return
    flush()
    onDone()
  }
  const toggle = (name: string, on: boolean) => {
    const names = (split?.names ?? []).filter((n) => n.toLocaleLowerCase() !== key(name))
    const next = withLabels(draft, on ? [...names, literalName(name)] : names)
    if (next !== null) edit(next, true)
  }

  return (
    <form className={compact ? 'space-y-2 px-1.5 pb-1.5' : 'space-y-4'} onSubmit={(e) => { e.preventDefault(); done() }} data-query-filter-form>
      <Field label={t('Query')} hideLabel={compact} description={shownError || compact ? undefined : t('The filter language of saved views, for example search: milk & p1 or @errand.')} error={compact ? undefined : shownError ?? undefined}>
        <Input autoFocus value={draft} onChange={(e) => edit(e.target.value)} spellCheck={false}
          // Enter closes, also where the form has no submit button (the compact step).
          onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter') { e.preventDefault(); done() } }}
          onBlur={() => setErrorShown(true)} aria-invalid={shownError ? true : undefined} autoComplete="off" data-query-filter-input
          placeholder="search: milk & p1" />
      </Field>
      {/* The compact step's error line keeps its height, so the panel does not jump as it comes and goes. */}
      {compact && <p className="min-h-5 px-1 text-meta text-danger" aria-live="polite" data-query-filter-error>{shownError}</p>}
      {labels.length > 0 && (
        <fieldset aria-labelledby={groupId} disabled={!split} className="space-y-1">
          <legend id={groupId} className={compact ? 'px-1 text-meta font-medium text-muted' : 'text-body font-medium text-default'}>{t('Labels')}</legend>
          {!compact && <p className="text-meta text-muted">{t('Tasks with any of the ticked labels.')}</p>}
          <ul className={compact ? 'max-h-48 overflow-y-auto' : 'grid max-h-56 grid-cols-1 gap-x-3 overflow-y-auto sm:grid-cols-2'}>
            {labels.map((l) => (
              <li key={l.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-control px-1 text-body sm:min-h-8 hover:bg-hover">
                  <input type="checkbox" className="h-4 w-4 shrink-0 accent-(--ot-accent)" checked={checked.has(key(l.name))} onChange={(e) => toggle(l.name, e.target.checked)} data-query-filter-label={l.name} />
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-hue-solid" data-hue={hueFor(l.color)} aria-hidden />
                  <span className="min-w-0 truncate">{l.name}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      {footer?.(!error)}
    </form>
  )
}
