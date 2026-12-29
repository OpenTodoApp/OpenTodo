// How All people is shown (OpenSpec change people-in-touch, design D4): kept while the app
// is open, so going to somebody's page and back stays where it was, and on the device, so
// People opens on the view last chosen (#3935).
import { useSyncExternalStore } from 'react'
import { readString, writeString } from '../../lib/deviceStorage'
import { resettable } from '../../lib/moduleState'

export type PeopleView = 'all' | 'circles' | 'orbit' | 'places'

/** The view last chosen on this device. */
export const PEOPLE_VIEW_KEY = 'opentodo.people.view'
const VIEWS: readonly PeopleView[] = ['all', 'circles', 'orbit', 'places']
const stored = (): PeopleView => {
  const v = readString(PEOPLE_VIEW_KEY)
  return VIEWS.includes(v as PeopleView) ? (v as PeopleView) : 'all'
}

let view: PeopleView = stored()
const listeners = new Set<() => void>()
resettable('people view', () => { view = stored() })

export function setPeopleView(next: PeopleView): void {
  view = next
  writeString(PEOPLE_VIEW_KEY, next)
  for (const l of listeners) l()
}

export function usePeopleView(): PeopleView {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => view, () => 'all')
}

/** The view now shown, outside React. */
export const currentPeopleView = (): PeopleView => view
