// Filter… of the Calendar (OpenSpec change calendar-clarity, design D4): the query
// filter's editor in a dialog. Lists show the same editor in their Filter menu's
// Custom… step (quick-filters D3). Loaded lazily.
import type { FilterContext } from '../../lib/filter'
import { t } from '../../lib/i18n'
import { Button, Dialog, DialogFooter } from '../../ui'
import QueryFilterForm from './QueryFilterForm'

export default function QueryFilterDialog({ title, query, ctx, onApply, onClose }: {
  title: string
  query: string
  ctx: FilterContext
  onApply: (query: string) => void
  onClose: () => void
}) {
  return (
    <Dialog title={title} onClose={onClose} size="md" testId="query-filter">
      <QueryFilterForm query={query} ctx={ctx} onApply={onApply} onDone={onClose} footer={(valid, discard) => (
        <DialogFooter className="items-center">
          {query && <Button variant="ghost" onClick={() => { discard(); onApply(''); onClose() }} data-query-filter-remove>{t('Clear filter')}</Button>}
          <Button type="submit" variant="primary" disabled={!valid}>{t('Done')}</Button>
        </DialogFooter>
      )} />
    </Dialog>
  )
}
