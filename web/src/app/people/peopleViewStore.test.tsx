// @vitest-environment happy-dom
// People opens on the view last chosen on this device (#3935).
import { expect, it } from 'vitest'
import { readString } from '../../lib/deviceStorage'
import { resetModuleState } from '../../lib/moduleState'
import { render } from '../../ui/test-utils'
import { PEOPLE_VIEW_KEY, setPeopleView, usePeopleView } from './peopleViewStore'

function Shown() {
  return <p>{usePeopleView()}</p>
}

it('keeps the chosen view on the device and starts from it', async () => {
  setPeopleView('circles')
  expect(readString(PEOPLE_VIEW_KEY)).toBe('circles')
  resetModuleState()
  const { container } = await render(<Shown />)
  expect(container.textContent).toBe('circles')
  setPeopleView('all')
})
