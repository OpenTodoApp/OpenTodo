// Today's overflow item for the closed list (OpenSpec change today-closed-list, design
// D5): "Limit Today…" opens the Today limit in Settings. Offered in the method modes, or
// once a limit is set. Done today is shown or hidden from Today's display options
// (today-show-completed D1).
import { t } from '../../lib/i18n'
import { MenuItem } from '../../ui'
import { navigate } from '../router'

export function ClosedListMenuItems() {
  return (
    <MenuItem icon="list-checks" label={t('Limit Today…')} data-today-limit-item
      onSelect={() => navigate({ view: 'settings', section: 'general', page: 'start', anchor: 'today-limit' })} />
  )
}
