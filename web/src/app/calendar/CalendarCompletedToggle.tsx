import { t } from '../../lib/i18n'
import { setCalendarShowCompleted } from '../../lib/localData'
import { MenuItem } from '../../ui'
import { act } from '../actionError'

/** One device-local visibility control shared by every Calendar mode: an item of the page's menu at every width (header-diet). */
export function CalendarCompletedToggle({ shown }: { shown: boolean }) {
  return <MenuItem label={t('Show completed tasks')} icon="circle-check-big" checked={shown} data-calendar-completed-toggle onSelect={() => act(setCalendarShowCompleted(!shown))} />
}
