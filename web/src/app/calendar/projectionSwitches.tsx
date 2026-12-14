// "Show repeating occurrences" in a page menu (OpenSpec change series-occurrences,
// design D4); the switches themselves live in lib/projectionSwitches.
import { calendarProjections, upcomingProjections } from '../../lib/projectionSwitches'
import { t } from '../../lib/i18n'
import { MenuItem } from '../../ui'


export const useCalendarProjectionsOn = (): boolean => calendarProjections.use()
export const useUpcomingProjectionsOn = (): boolean => upcomingProjections.use()
export const setCalendarProjections = (on: boolean): void => calendarProjections.set(on)
export const setUpcomingProjections = (on: boolean): void => upcomingProjections.set(on)

/** "Show repeating occurrences" in a page menu: the calendar's (Day, Week, Month) or Upcoming's. */
export function ProjectionsMenuItem({ surface }: { surface: 'calendar' | 'upcoming' }) {
  const calendar = useCalendarProjectionsOn()
  const upcoming = useUpcomingProjectionsOn()
  const on = surface === 'calendar' ? calendar : upcoming
  return (
    <MenuItem label={t('Show repeating occurrences')} icon="repeat" checked={on} data-projections-toggle={surface}
      description={t('Future dates of repeating tasks, read-only')}
      onSelect={() => (surface === 'calendar' ? setCalendarProjections(!on) : setUpcomingProjections(!on))} />
  )
}
