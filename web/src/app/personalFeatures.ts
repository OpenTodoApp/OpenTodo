// The person's own off-by-default features as the discovery surfaces show them (the
// sidebar's features sheet and Settings' Try something new): icon, short line, setter.
import type { IconName } from '../ui'
import { setBilling } from '../lib/billing'
import { setEnergyLevels } from '../lib/energy'
import { PERSONAL_FEATURES, type AnyFeature, type PersonalFeature } from '../lib/featureDiscovery'
import { setGoalsOn } from '../lib/goalPrefs'
import { msg } from '../lib/i18n'
import { setObjectivesOn } from '../lib/objectivePrefs'
import { setPeopleOn } from '../lib/peoplePrefs'
import { setTimeSectors } from '../lib/sectorPrefs'

export const PERSONAL: Record<PersonalFeature, { icon: IconName; line: string; set: (on: boolean) => Promise<void> }> = {
  people: { icon: 'users', line: msg('Who you know, and what is open with them'), set: setPeopleOn },
  goals: { icon: 'flag', line: msg('Targets with a date and progress'), set: setGoalsOn },
  objectives: { icon: 'compass', line: msg('A few aims for the quarter and the week'), set: setObjectivesOn },
  sectors: { icon: 'calendar-range', line: msg('This week or next, without a date'), set: setTimeSectors },
  energy: { icon: 'flame', line: msg('Tasks by the energy they need'), set: setEnergyLevels },
  billing: { icon: 'wallet', line: msg('Billable work and the text for the invoice'), set: setBilling },
}

export const isPersonal = (id: AnyFeature): id is PersonalFeature => (PERSONAL_FEATURES as readonly string[]).includes(id)
