// How All people is shown (OpenSpec change people-in-touch, design D4): kept while the app
// is open, so going to somebody's page and back stays where it was.
import { useSyncExternalStore } from 'react'
import { resettable } from '../../lib/moduleState'

export type PeopleView = 'all' | 'circles' | 'orbit' | 'places'

let view: PeopleView = 'all'
const listeners = new Set<() => void>()
resettable('people view', () => { view = 'all' })

export function setPeopleView(next: PeopleView): void {
  view = next
  for (const l of listeners) l()
}

export function usePeopleView(): PeopleView {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => view, () => 'all')
}
