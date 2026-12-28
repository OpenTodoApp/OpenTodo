// Where Today shows people (OpenSpec change people-in-touch): on the first load only this gate;
// the pills load while People is on.
import { Suspense } from 'react'
import { lazy } from '../../lib/lazy'
import { usePeopleEnabled } from '../../lib/peoplePrefs'

const TodayPeople = lazy(() => import('./TodayPeople'))

export function TodayPeopleSlot({ today }: { today: string }) {
  return usePeopleEnabled() && <Suspense fallback={null}><TodayPeople today={today} /></Suspense>
}
