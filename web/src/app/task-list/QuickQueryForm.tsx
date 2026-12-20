// A named query of the Filter menu (OpenSpec change quick-filter-queries): a name and a
// query in the filter language, checked with the parser before it is saved. Add filter…
// shows it as a step of the menu; Edit quick filters… shows it in place of a query's
// row. Loaded lazily.
import { useState } from 'react'
import type { FilterContext } from '../../lib/filter'
import { composing } from '../../lib/composeKey'
import { t } from '../../lib/i18n'
import type { QuickQuery } from '../../lib/quickFilters'
import { Button, Field, Input } from '../../ui'
import { queryError } from '../calendar/queryFilter'

export default function QuickQueryForm({ initial, ctx, onSave, onCancel }: {
  initial?: QuickQuery
  ctx: FilterContext
  onSave: (q: { name: string; query: string }) => void
  /** In Edit quick filters…: back to the row without saving. */
  onCancel?: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [query, setQuery] = useState(initial?.query ?? '')
  const [tried, setTried] = useState(false)
  const nameMissing = tried && !name.trim()
  const parseError = query.trim() ? queryError(query, ctx) : t('Invalid query')
  const shownError = tried ? parseError : null
  const save = () => {
    setTried(true)
    if (!name.trim() || parseError) return
    onSave({ name: name.trim(), query: query.trim() })
  }
  return (
    <form className="space-y-2 px-1.5 pb-1.5" data-quick-query-form
      onSubmit={(e) => { e.preventDefault(); save() }}
      onKeyDown={(e) => { if (composing(e)) return; if (onCancel && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel() } }}>
      <Field label={t('Name')}>
        <Input autoFocus required value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" maxLength={80} data-quick-query-name
          aria-invalid={nameMissing ? true : undefined}
          onKeyDown={(e) => { if (!composing(e) && e.key === 'Enter') { e.preventDefault(); save() } }} />
      </Field>
      <Field label={t('Query')} error={shownError ?? undefined}>
        <Input value={query} onChange={(e) => setQuery(e.target.value)} spellCheck={false} autoComplete="off" data-quick-query-query
          aria-invalid={shownError ? true : undefined}
          onKeyDown={(e) => { if (!composing(e) && e.key === 'Enter') { e.preventDefault(); save() } }} />
      </Field>
      <div className="flex justify-end gap-2">
        {onCancel && <Button size="sm" variant="ghost" onClick={onCancel}>{t('Cancel')}</Button>}
        <Button size="sm" variant="primary" type="submit" data-quick-query-save>{t('Save')}</Button>
      </div>
    </form>
  )
}
