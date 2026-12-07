// Anytime's First task per project (OpenSpec change fewer-destinations, design D1):
// the list once called Next is a display choice of Anytime. The choice is the
// address (/anytime/first) and is remembered on this device, never synced, so
// no preference field is added to the op schema.
import { writeString } from '../lib/deviceStorage'
import { t } from '../lib/i18n'
import { MenuItem } from '../ui'
import { ANYTIME_FIRST_KEY, navigate } from './router'

/** Shows Anytime in full or each project's next action, and remembers the choice on this device. */
export function showAnytimeFirst(first: boolean): void {
  writeString(ANYTIME_FIRST_KEY, first ? 'first' : null) // private mode: the address still carries it
  navigate({ view: 'anytime', first }, { replace: true })
}

/** The menu item of Anytime's page, checked while each project's next action is shown. */
export function AnytimeFirstItem({ on }: { on: boolean }) {
  return <MenuItem icon="arrow-right" label={t('First task per project')} checked={on} data-anytime-first onSelect={() => showAnytimeFirst(!on)} />
}
