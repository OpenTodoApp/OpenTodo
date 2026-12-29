// @vitest-environment happy-dom
// People opens on the view last chosen on this device (#3935).
import { expect, it } from 'vitest'
import { readString } from '../../lib/deviceStorage'
import { resetModuleState } from '../../lib/moduleState'
import { currentPeopleView, PEOPLE_VIEW_KEY, setPeopleView } from './peopleViewStore'

it('keeps the chosen view on the device and starts from it', () => {
  setPeopleView('circles')
  expect(readString(PEOPLE_VIEW_KEY)).toBe('circles')
  resetModuleState()
  expect(currentPeopleView()).toBe('circles')
  setPeopleView('all')
})
